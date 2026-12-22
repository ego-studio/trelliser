import { Cron } from 'croner';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import type { WeatherDayInput, WeatherSource } from '@trelliser/shared';
import { config } from '../config.js';
import { db } from '../db/index.js';
import { locations, weatherDaily } from '../db/schema.js';

interface OpenMeteoDailyPayload {
  daily?: {
    time?: string[];
    temperature_2m_max?: Array<number | null>;
    temperature_2m_min?: Array<number | null>;
    temperature_2m_mean?: Array<number | null>;
    precipitation_sum?: Array<number | null>;
    sunshine_duration?: Array<number | null>;
    shortwave_radiation_sum?: Array<number | null>;
    et0_fao_evapotranspiration?: Array<number | null>;
    wind_speed_10m_max?: Array<number | null>;
    weather_code?: Array<number | null>;
  };
}

const DAILY_FIELDS = [
  'temperature_2m_max',
  'temperature_2m_min',
  'temperature_2m_mean',
  'precipitation_sum',
  'sunshine_duration',
  'shortwave_radiation_sum',
  'et0_fao_evapotranspiration',
  'wind_speed_10m_max',
  'weather_code',
].join(',');

export function mapOpenMeteoPayload(payload: OpenMeteoDailyPayload): WeatherDayInput[] {
  const daily = payload.daily;
  if (!daily?.time?.length) return [];

  return daily.time.map((date, idx) => {
    const sunshineSeconds = daily.sunshine_duration?.[idx] ?? null;
    const tempMin = daily.temperature_2m_min?.[idx] ?? null;
    const tempMax = daily.temperature_2m_max?.[idx] ?? null;
    const tempMean =
      daily.temperature_2m_mean?.[idx] ??
      (tempMin != null && tempMax != null ? Number(((tempMin + tempMax) / 2).toFixed(2)) : null);

    return {
      date,
      tempMinC: tempMin,
      tempMaxC: tempMax,
      tempMeanC: tempMean,
      rainfallMm: daily.precipitation_sum?.[idx] ?? null,
      sunshineHours: sunshineSeconds != null ? Number((sunshineSeconds / 3600).toFixed(2)) : null,
      solarRadiationMj: daily.shortwave_radiation_sum?.[idx] ?? null,
      et0Mm: daily.et0_fao_evapotranspiration?.[idx] ?? null,
      windMaxKmh: daily.wind_speed_10m_max?.[idx] ?? null,
      weatherCode: daily.weather_code?.[idx] ?? null,
      source: 'open-meteo',
    };
  });
}

function formatIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export async function fetchOpenMeteoRange(params: {
  latitude: number;
  longitude: number;
  timezone: string;
  startDate: string;
  endDate: string;
}): Promise<WeatherDayInput[]> {
  const todayStr = formatIsoDate(new Date());
  const fiveDaysAgo = formatIsoDate(new Date(Date.now() - 5 * 86_400_000));

  const results = new Map<string, WeatherDayInput>();

  // Historical archive covers up to ~5 days ago reliably
  if (params.startDate <= fiveDaysAgo) {
    const archiveEnd = params.endDate < fiveDaysAgo ? params.endDate : fiveDaysAgo;
    const archiveUrl = new URL('https://archive-api.open-meteo.com/v1/archive');
    archiveUrl.searchParams.set('latitude', String(params.latitude));
    archiveUrl.searchParams.set('longitude', String(params.longitude));
    archiveUrl.searchParams.set('start_date', params.startDate);
    archiveUrl.searchParams.set('end_date', archiveEnd);
    archiveUrl.searchParams.set('timezone', params.timezone || 'UTC');
    archiveUrl.searchParams.set('daily', DAILY_FIELDS);

    const res = await fetch(archiveUrl);
    if (res.ok) {
      const json = (await res.json()) as OpenMeteoDailyPayload;
      for (const day of mapOpenMeteoPayload(json)) {
        results.set(day.date, day);
      }
    }
  }

  // Forecast API with past_days fills recent days + today
  if (params.endDate >= fiveDaysAgo) {
    const forecastUrl = new URL('https://api.open-meteo.com/v1/forecast');
    forecastUrl.searchParams.set('latitude', String(params.latitude));
    forecastUrl.searchParams.set('longitude', String(params.longitude));
    forecastUrl.searchParams.set('timezone', params.timezone || 'UTC');
    forecastUrl.searchParams.set('past_days', '14');
    forecastUrl.searchParams.set('forecast_days', '2');
    forecastUrl.searchParams.set('daily', DAILY_FIELDS);

    const res = await fetch(forecastUrl);
    if (res.ok) {
      const json = (await res.json()) as OpenMeteoDailyPayload;
      for (const day of mapOpenMeteoPayload(json)) {
        if (day.date >= params.startDate && day.date <= (params.endDate || todayStr)) {
          results.set(day.date, day);
        }
      }
    }
  }

  return Array.from(results.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export async function upsertWeatherDays(params: {
  locationId: string;
  days: WeatherDayInput[];
  defaultSource: WeatherSource;
  preserveLocalOverrides?: boolean;
}): Promise<{ upserted: number; skippedOverrides: number }> {
  if (params.days.length === 0) return { upserted: 0, skippedOverrides: 0 };

  const dates = params.days.map((d) => d.date);
  const existingMap = new Map<string, string>();

  if (params.preserveLocalOverrides) {
    const existing = await db
      .select({ date: weatherDaily.date, source: weatherDaily.source })
      .from(weatherDaily)
      .where(
        and(eq(weatherDaily.locationId, params.locationId), inArray(weatherDaily.date, dates)),
      );
    for (const row of existing) {
      existingMap.set(row.date, row.source);
    }
  }

  let upserted = 0;
  let skippedOverrides = 0;

  for (const day of params.days) {
    const existingSource = existingMap.get(day.date);
    if (
      params.preserveLocalOverrides &&
      existingSource &&
      (existingSource === 'api-push' || existingSource === 'manual')
    ) {
      skippedOverrides += 1;
      continue;
    }

    const source = day.source ?? params.defaultSource;
    await db
      .insert(weatherDaily)
      .values({
        locationId: params.locationId,
        date: day.date,
        tempMinC: day.tempMinC ?? null,
        tempMaxC: day.tempMaxC ?? null,
        tempMeanC: day.tempMeanC ?? null,
        rainfallMm: day.rainfallMm ?? null,
        sunshineHours: day.sunshineHours ?? null,
        solarRadiationMj: day.solarRadiationMj ?? null,
        humidityMeanPct: day.humidityMeanPct ?? null,
        windMaxKmh: day.windMaxKmh ?? null,
        et0Mm: day.et0Mm ?? null,
        weatherCode: day.weatherCode ?? null,
        source,
        notes: day.notes ?? null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [weatherDaily.locationId, weatherDaily.date],
        set: {
          tempMinC: day.tempMinC ?? null,
          tempMaxC: day.tempMaxC ?? null,
          tempMeanC: day.tempMeanC ?? null,
          rainfallMm: day.rainfallMm ?? null,
          sunshineHours: day.sunshineHours ?? null,
          solarRadiationMj: day.solarRadiationMj ?? null,
          humidityMeanPct: day.humidityMeanPct ?? null,
          windMaxKmh: day.windMaxKmh ?? null,
          et0Mm: day.et0Mm ?? null,
          weatherCode: day.weatherCode ?? null,
          source,
          notes: day.notes ?? null,
          updatedAt: new Date(),
        },
      });
    upserted += 1;
  }

  return { upserted, skippedOverrides };
}

export async function syncLocationWeather(
  locationId: string,
  options?: { startDate?: string; endDate?: string; forceOverwrite?: boolean },
) {
  const loc = await db.query.locations.findFirst({ where: eq(locations.id, locationId) });
  if (!loc) throw new Error('Location not found');
  if (loc.latitude == null || loc.longitude == null) {
    throw new Error('Location has no latitude/longitude configured for Open-Meteo sync');
  }

  const endDate = options?.endDate || formatIsoDate(new Date());
  const startDate = options?.startDate || formatIsoDate(new Date(Date.now() - 90 * 86_400_000));

  const days = await fetchOpenMeteoRange({
    latitude: loc.latitude,
    longitude: loc.longitude,
    timezone: loc.timezone || 'UTC',
    startDate,
    endDate,
  });

  const stats = await upsertWeatherDays({
    locationId: loc.id,
    days,
    defaultSource: 'open-meteo',
    preserveLocalOverrides: !options?.forceOverwrite,
  });

  return {
    locationId: loc.id,
    startDate,
    endDate,
    fetched: days.length,
    ...stats,
  };
}

let schedulerJob: Cron | null = null;

export function startWeatherScheduler(): void {
  if (schedulerJob) return;
  schedulerJob = new Cron(config.weatherSyncCron, async () => {
    try {
      const locs = await db
        .select()
        .from(locations)
        .where(
          and(
            eq(locations.weatherAutoSync, true),
            isNotNull(locations.latitude),
            isNotNull(locations.longitude),
          ),
        );

      const endDate = formatIsoDate(new Date());
      const startDate = formatIsoDate(new Date(Date.now() - 7 * 86_400_000));

      for (const loc of locs) {
        try {
          await syncLocationWeather(loc.id, { startDate, endDate });
        } catch (err) {
          console.error(`Weather sync failed for location ${loc.id}:`, err);
        }
      }
    } catch (err) {
      console.error('Weather scheduler loop failed:', err);
    }
  });
}

export function stopWeatherScheduler(): void {
  schedulerJob?.stop();
  schedulerJob = null;
}
