import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CloudRain, Plus, RefreshCw, Sun, Thermometer, X } from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatRainfallMm, formatTempC } from '@trelliser/shared';
import { useAppContext } from '../context/LocationContext';
import { api } from '../lib/api';

const RANGE_OPTIONS = [
  { label: '7d', days: 7 },
  { label: '30d', days: 30 },
  { label: '90d', days: 90 },
  { label: '365d', days: 365 },
];

export function WeatherPage() {
  const qc = useQueryClient();
  const { activeLocation, activeLocationId, unitSystem } = useAppContext();
  const [rangeDays, setRangeDays] = useState(30);
  const [showManual, setShowManual] = useState(false);

  const [mDate, setMDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [mRain, setMRain] = useState('');
  const [mMin, setMMin] = useState('');
  const [mMax, setMMax] = useState('');
  const [mSun, setMSun] = useState('');
  const [mNotes, setMNotes] = useState('');

  const to = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - rangeDays * 86_400_000).toISOString().slice(0, 10);

  const { data, isLoading } = useQuery({
    queryKey: ['weather', activeLocationId, from, to],
    queryFn: () => api.getWeather(activeLocationId!, from, to),
    enabled: Boolean(activeLocationId),
  });

  const syncMutation = useMutation({
    mutationFn: () => api.syncWeather(activeLocationId!, { startDate: from, endDate: to }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['weather', activeLocationId] }),
  });

  const manualMutation = useMutation({
    mutationFn: () =>
      api.pushWeatherDay(activeLocationId!, {
        date: mDate,
        rainfallMm: mRain ? Number(mRain) : null,
        tempMinC: mMin ? Number(mMin) : null,
        tempMaxC: mMax ? Number(mMax) : null,
        sunshineHours: mSun ? Number(mSun) : null,
        source: 'manual',
        notes: mNotes.trim() || null,
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['weather', activeLocationId] });
      setShowManual(false);
    },
  });

  if (!activeLocation) {
    return (
      <div className="p-7 text-sm text-[var(--ink-secondary)]">
        Create or select a location first to view historical weather.
      </div>
    );
  }

  const days = data?.days ?? [];
  const summary = data?.summary;

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    manualMutation.mutate();
  };

  return (
    <div className="flex flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--canvas)] px-5 py-3.5 lg:min-h-[68px] lg:px-7">
        <div className="flex items-baseline gap-3">
          <h1 className="text-xl font-bold text-[var(--ink)]">Weather History</h1>
          <span className="font-data text-xs text-[var(--ink-secondary)]">
            {activeLocation.name}
            {activeLocation.latitude != null
              ? ` (${activeLocation.latitude.toFixed(3)}, ${activeLocation.longitude?.toFixed(3)})`
              : ''}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex overflow-hidden rounded border border-[var(--border)] bg-white">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.days}
                type="button"
                onClick={() => setRangeDays(opt.days)}
                className={`font-data px-2.5 py-1.5 text-xs font-semibold ${
                  rangeDays === opt.days
                    ? 'bg-[var(--ink)] text-white'
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--canvas)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {activeLocation.latitude != null && (
            <button
              type="button"
              onClick={() => syncMutation.mutate()}
              disabled={syncMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded bg-[var(--water)] px-3 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncMutation.isPending ? 'animate-spin' : ''}`} />
              Sync Open-Meteo
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowManual((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded border border-[var(--border)] bg-white px-3 py-2 text-xs font-semibold text-[var(--ink)]"
          >
            {showManual ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            Log Day
          </button>
        </div>
      </header>

      <div className="flex flex-col gap-5 p-5 lg:p-7">
        {showManual && (
          <form
            onSubmit={handleManualSubmit}
            className="panel-reveal rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5"
          >
            <h2 className="mb-3 text-sm font-bold text-[var(--ink)]">
              Record / Override Daily Weather
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
                Date
                <input
                  type="date"
                  required
                  value={mDate}
                  onChange={(e) => setMDate(e.target.value)}
                  className="font-data rounded border border-[var(--border)] px-3 py-2 text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
                Rainfall (mm)
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={mRain}
                  onChange={(e) => setMRain(e.target.value)}
                  className="font-data rounded border border-[var(--border)] px-3 py-2 text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
                Min Temp (°C)
                <input
                  type="number"
                  step="any"
                  value={mMin}
                  onChange={(e) => setMMin(e.target.value)}
                  className="font-data rounded border border-[var(--border)] px-3 py-2 text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
                Max Temp (°C)
                <input
                  type="number"
                  step="any"
                  value={mMax}
                  onChange={(e) => setMMax(e.target.value)}
                  className="font-data rounded border border-[var(--border)] px-3 py-2 text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
                Sunshine (hours)
                <input
                  type="number"
                  step="any"
                  min="0"
                  max="24"
                  value={mSun}
                  onChange={(e) => setMSun(e.target.value)}
                  className="font-data rounded border border-[var(--border)] px-3 py-2 text-sm"
                />
              </label>
            </div>
            <div className="mt-3 flex items-center justify-between gap-3">
              <input
                type="text"
                value={mNotes}
                onChange={(e) => setMNotes(e.target.value)}
                placeholder="Optional note (e.g. local rain gauge reading)"
                className="flex-1 rounded border border-[var(--border)] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={manualMutation.isPending}
                className="rounded bg-[var(--growth)] px-4 py-2 text-xs font-semibold text-white"
              >
                Save Day
              </button>
            </div>
          </form>
        )}

        {/* Summary Strip */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              <CloudRain className="h-3.5 w-3.5 text-[var(--water)]" /> Total Rainfall ({rangeDays}d)
            </div>
            <div className="font-data mt-1 text-2xl font-bold text-[var(--water)]">
              {formatRainfallMm(summary?.totalRainfallMm ?? 0, unitSystem)}
            </div>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              <Thermometer className="h-3.5 w-3.5 text-[var(--harvest)]" /> Mean Temperature
            </div>
            <div className="font-data mt-1 text-2xl font-bold text-[var(--ink)]">
              {formatTempC(summary?.avgTempC, unitSystem)}
            </div>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              <Sun className="h-3.5 w-3.5 text-[var(--warn)]" /> Total Sunshine
            </div>
            <div className="font-data mt-1 text-2xl font-bold text-[var(--warn)]">
              {(summary?.totalSunshineHours ?? 0).toFixed(1)} hrs
            </div>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Evapotranspiration (ET0)
            </div>
            <div className="font-data mt-1 text-2xl font-bold text-[var(--growth)]">
              {formatRainfallMm(summary?.totalEt0Mm ?? 0, unitSystem)}
            </div>
          </div>
        </section>

        {/* Chart */}
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="mb-3 text-sm font-bold text-[var(--ink)]">
            Daily Rainfall (mm) &amp; Temperature Range (°C)
          </h2>
          {isLoading ? (
            <div className="h-72 animate-pulse rounded bg-[#e3eae5]" />
          ) : days.length === 0 ? (
            <p className="py-12 text-center text-xs text-[var(--ink-secondary)]">
              No weather data for this range yet. Click Sync Open-Meteo or push readings from Home
              Assistant via <code className="font-data">POST /api/v1/locations/{activeLocation.id}/weather</code>.
            </p>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={days}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7ECE8" />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: '#4A5E56' }}
                    tickFormatter={(v: string) => v.slice(5)}
                  />
                  <YAxis yAxisId="rain" tick={{ fontSize: 11, fill: '#3A6EA5' }} unit="mm" />
                  <YAxis
                    yAxisId="temp"
                    orientation="right"
                    tick={{ fontSize: 11, fill: '#C2522B' }}
                    unit="°C"
                  />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar
                    yAxisId="rain"
                    dataKey="rainfallMm"
                    name="Rainfall (mm)"
                    fill="#3A6EA5"
                    radius={[2, 2, 0, 0]}
                  />
                  <Line
                    yAxisId="temp"
                    type="monotone"
                    dataKey="tempMaxC"
                    name="Max Temp (°C)"
                    stroke="#C2522B"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    yAxisId="temp"
                    type="monotone"
                    dataKey="tempMinC"
                    name="Min Temp (°C)"
                    stroke="#1D6F42"
                    strokeWidth={2}
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Daily Table */}
        {days.length > 0 && (
          <div className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)]">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] uppercase text-[var(--ink-muted)]">
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5 text-right">Rain</th>
                    <th className="px-4 py-2.5 text-right">Min / Max</th>
                    <th className="px-4 py-2.5 text-right">Sunshine</th>
                    <th className="px-4 py-2.5 text-right">ET0</th>
                    <th className="px-4 py-2.5">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--divider)]">
                  {days
                    .slice()
                    .reverse()
                    .slice(0, 60)
                    .map((d) => (
                      <tr key={d.id}>
                        <td className="font-data px-4 py-2 font-medium">{d.date}</td>
                        <td className="font-data px-4 py-2 text-right font-semibold text-[var(--water)]">
                          {formatRainfallMm(d.rainfallMm, unitSystem)}
                        </td>
                        <td className="font-data px-4 py-2 text-right">
                          {formatTempC(d.tempMinC, unitSystem)} /{' '}
                          {formatTempC(d.tempMaxC, unitSystem)}
                        </td>
                        <td className="font-data px-4 py-2 text-right">
                          {d.sunshineHours != null ? `${d.sunshineHours.toFixed(1)} h` : '—'}
                        </td>
                        <td className="font-data px-4 py-2 text-right">
                          {formatRainfallMm(d.et0Mm, unitSystem)}
                        </td>
                        <td className="px-4 py-2">
                          <span
                            className={`font-data rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                              d.source === 'api-push'
                                ? 'bg-[var(--growth-soft)] text-[var(--growth)]'
                                : d.source === 'manual'
                                  ? 'bg-[var(--warn-soft)] text-[var(--warn)]'
                                  : 'bg-[var(--water-soft)] text-[var(--water)]'
                            }`}
                          >
                            {d.source}
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
