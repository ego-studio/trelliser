import { and, asc, eq, gte, lte } from 'drizzle-orm';
import { Hono } from 'hono';
import {
  weatherBatchPushSchema,
  weatherDayInputSchema,
  weatherSyncRequestSchema,
} from '@trelliser/shared';
import { db } from '../db/index.js';
import { weatherDaily } from '../db/schema.js';
import {
  assertLocationAccess,
  requireScope,
  requireWebOrApiAuth,
} from '../auth/middleware.js';
import type { AppVariables } from '../auth/types.js';
import { syncLocationWeather, upsertWeatherDays } from '../services/weather.js';

export const weatherRoutes = new Hono<{ Variables: AppVariables }>();

weatherRoutes.use('*', requireWebOrApiAuth);

weatherRoutes.get('/locations/:locationId/weather', requireScope('read'), async (c) => {
  const auth = c.get('auth');
  const locationId = c.req.param('locationId');
  await assertLocationAccess(auth, locationId, 'viewer');

  const to = c.req.query('to') || new Date().toISOString().slice(0, 10);
  const from =
    c.req.query('from') || new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);

  const days = await db
    .select()
    .from(weatherDaily)
    .where(
      and(
        eq(weatherDaily.locationId, locationId),
        gte(weatherDaily.date, from),
        lte(weatherDaily.date, to),
      ),
    )
    .orderBy(asc(weatherDaily.date));

  const totalRainfallMm = days.reduce((s, d) => s + (d.rainfallMm ?? 0), 0);
  const totalSunshineHours = days.reduce((s, d) => s + (d.sunshineHours ?? 0), 0);
  const totalEt0Mm = days.reduce((s, d) => s + (d.et0Mm ?? 0), 0);
  const temps = days.map((d) => d.tempMeanC).filter((v): v is number => v != null);
  const avgTempC = temps.length ? temps.reduce((a, b) => a + b, 0) / temps.length : null;

  return c.json({
    locationId,
    from,
    to,
    summary: {
      daysCount: days.length,
      totalRainfallMm: Number(totalRainfallMm.toFixed(2)),
      totalSunshineHours: Number(totalSunshineHours.toFixed(2)),
      totalEt0Mm: Number(totalEt0Mm.toFixed(2)),
      avgTempC: avgTempC != null ? Number(avgTempC.toFixed(1)) : null,
    },
    days,
  });
});

// Accepts either a single day object OR { days: [...], source } for HA/n8n/manual ergonomics
weatherRoutes.post('/locations/:locationId/weather', requireScope('weather:write'), async (c) => {
  const auth = c.get('auth');
  const locationId = c.req.param('locationId');
  await assertLocationAccess(auth, locationId, 'editor');

  const raw = await c.req.json();
  let days;
  let defaultSource: 'api-push' | 'manual' | 'open-meteo' = 'api-push';

  if (raw && typeof raw === 'object' && 'days' in raw && Array.isArray((raw as { days: unknown }).days)) {
    const parsed = weatherBatchPushSchema.parse(raw);
    days = parsed.days;
    defaultSource = parsed.source;
  } else {
    const single = weatherDayInputSchema.parse(raw);
    days = [single];
    defaultSource = single.source ?? (auth.authMethod === 'session' ? 'manual' : 'api-push');
  }

  const result = await upsertWeatherDays({
    locationId,
    days,
    defaultSource,
    preserveLocalOverrides: false,
  });

  return c.json({ ok: true, ...result }, 201);
});

weatherRoutes.post('/locations/:locationId/weather/sync', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const locationId = c.req.param('locationId');
  await assertLocationAccess(auth, locationId, 'editor');

  const raw = await c.req.json().catch(() => ({}));
  const parsed = weatherSyncRequestSchema.parse(raw);

  const result = await syncLocationWeather(locationId, parsed);
  return c.json({ ok: true, ...result });
});
