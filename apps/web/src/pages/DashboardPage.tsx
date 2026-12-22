import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  CloudRain,
  Droplets,
  MapPin,
  Plus,
  RefreshCw,
  Scale,
  Sun,
  Thermometer,
} from 'lucide-react';
import {
  formatRainfallMm,
  formatTempC,
  formatWeight,
} from '@trelliser/shared';
import { BedBlueprint } from '../components/BedBlueprint';
import { QuickLogPanel, type QuickLogMode } from '../components/QuickLogPanel';
import { useAppContext } from '../context/LocationContext';
import { api } from '../lib/api';

export function DashboardPage() {
  const qc = useQueryClient();
  const {
    locations,
    locationsLoading,
    activeLocation,
    activeLocationId,
    setActiveLocationId,
    unitSystem,
  } = useAppContext();

  const [selectedBedIndex, setSelectedBedIndex] = useState(0);
  const [quickMode, setQuickMode] = useState<QuickLogMode | null>(null);
  const [quickTarget, setQuickTarget] = useState<string>(''); // "tree:<id>" or "bed:<id>"

  // First-run location creation form
  const [newName, setNewName] = useState('');
  const [newLat, setNewLat] = useState('-37.8136');
  const [newLng, setNewLng] = useState('144.9631');
  const [newZone, setNewZone] = useState('');

  const createFirstLoc = useMutation({
    mutationFn: () =>
      api.createLocation({
        name: newName.trim(),
        latitude: newLat ? Number(newLat) : null,
        longitude: newLng ? Number(newLng) : null,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        hardinessZone: newZone || null,
        weatherAutoSync: Boolean(newLat && newLng),
      }),
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['locations'] });
      if (res.location?.id) setActiveLocationId(res.location.id);
    },
  });

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ['summary', activeLocationId],
    queryFn: () => api.getLocationSummary(activeLocationId!),
    enabled: Boolean(activeLocationId),
  });

  const { data: bedsData } = useQuery({
    queryKey: ['beds', activeLocationId],
    queryFn: () => api.listBeds(activeLocationId!),
    enabled: Boolean(activeLocationId),
  });

  const { data: treesData } = useQuery({
    queryKey: ['trees', activeLocationId],
    queryFn: () => api.listTrees(activeLocationId!),
    enabled: Boolean(activeLocationId),
  });

  const syncWeatherMutation = useMutation({
    mutationFn: () => api.syncWeather(activeLocationId!),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['summary', activeLocationId] }),
        qc.invalidateQueries({ queryKey: ['weather', activeLocationId] }),
      ]);
    },
  });

  if (locationsLoading) {
    return (
      <div className="p-6 lg:p-8">
        <div className="h-10 w-64 animate-pulse rounded bg-[#e3eae5]" />
        <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-[1.25fr_0.75fr]">
          <div className="h-96 animate-pulse rounded-lg bg-[#e3eae5]" />
          <div className="h-96 animate-pulse rounded-lg bg-[#e3eae5]" />
        </div>
      </div>
    );
  }

  if (locations.length === 0 || !activeLocation) {
    const handleFirstLoc = (e: FormEvent) => {
      e.preventDefault();
      if (!newName.trim()) return;
      createFirstLoc.mutate();
    };

    return (
      <div className="mx-auto max-w-xl px-5 py-12">
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
          <div className="flex items-center gap-2 text-[var(--growth)]">
            <MapPin className="h-5 w-5" />
            <h1 className="text-xl font-bold text-[var(--ink)]">Add your first garden location</h1>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
            Locations group your fruit trees, plant beds, and daily weather history. Adding
            coordinates automatically backfills 90 days of rainfall, temperature, and sunshine from
            Open-Meteo.
          </p>
          <form onSubmit={handleFirstLoc} className="mt-6 flex flex-col gap-4">
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--ink-secondary)]">
              Location Name
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Backyard Orchard"
                className="rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--ink-secondary)]">
                Latitude (optional)
                <input
                  type="number"
                  step="any"
                  value={newLat}
                  onChange={(e) => setNewLat(e.target.value)}
                  className="font-data rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--ink-secondary)]">
                Longitude (optional)
                <input
                  type="number"
                  step="any"
                  value={newLng}
                  onChange={(e) => setNewLng(e.target.value)}
                  className="font-data rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
                />
              </label>
            </div>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--ink-secondary)]">
              Climate / Hardiness Zone (optional)
              <input
                type="text"
                value={newZone}
                onChange={(e) => setNewZone(e.target.value)}
                placeholder="e.g. Zone 10a / Temperate"
                className="rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
              />
            </label>
            {createFirstLoc.isError && (
              <p className="text-xs text-[var(--danger)]">
                {createFirstLoc.error instanceof Error
                  ? createFirstLoc.error.message
                  : 'Failed to create location'}
              </p>
            )}
            <button
              type="submit"
              disabled={createFirstLoc.isPending}
              className="mt-1 inline-flex items-center justify-center gap-2 rounded bg-[var(--growth)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--growth-hover)] disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              {createFirstLoc.isPending ? 'Creating Location...' : 'Create Location'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const beds = bedsData?.beds ?? [];
  const trees = treesData?.trees ?? [];
  const activeBed = beds[Math.min(selectedBedIndex, Math.max(beds.length - 1, 0))] ?? null;

  const targetOptions = [
    ...trees.map((t) => ({ value: `tree:${t.id}`, label: `Tree: ${t.name}`, type: 'tree' as const, id: t.id, name: t.name })),
    ...beds.map((b) => ({ value: `bed:${b.id}`, label: `Bed: ${b.name}`, type: 'bed' as const, id: b.id, name: b.name, plants: b.plants })),
  ];
  const resolvedTarget =
    targetOptions.find((t) => t.value === quickTarget) ?? targetOptions[0] ?? null;

  const latestWeather = summary?.weather.latestDay;

  return (
    <div className="flex flex-col">
      {/* 68px Limestone Workspace Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--canvas)] px-5 py-3.5 lg:min-h-[68px] lg:px-7">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="text-xl font-bold tracking-tight text-[var(--ink)]">
            {activeLocation.name}
          </h1>
          <div className="font-data flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--ink-secondary)]">
            <span className="inline-flex items-center gap-1">
              <CloudRain className="h-3.5 w-3.5 text-[var(--water)]" />
              Rain 7d: {formatRainfallMm(summary?.weather.rain7dMm ?? 0, unitSystem)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Sun className="h-3.5 w-3.5 text-[var(--warn)]" />
              Sun 7d: {(summary?.weather.sun7dHours ?? 0).toFixed(1)}h
            </span>
            {latestWeather && (
              <span className="inline-flex items-center gap-1">
                <Thermometer className="h-3.5 w-3.5 text-[var(--harvest)]" />
                {formatTempC(latestWeather.tempMinC, unitSystem)} –{' '}
                {formatTempC(latestWeather.tempMaxC, unitSystem)}
              </span>
            )}
            {activeLocation.latitude != null && (
              <button
                type="button"
                onClick={() => syncWeatherMutation.mutate()}
                disabled={syncWeatherMutation.isPending}
                className="inline-flex items-center gap-1 text-[var(--water)] hover:underline disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${syncWeatherMutation.isPending ? 'animate-spin' : ''}`}
                />
                Sync Weather
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!resolvedTarget}
            onClick={() => setQuickMode(quickMode === 'harvest' ? null : 'harvest')}
            className="inline-flex items-center gap-1.5 rounded bg-[var(--harvest)] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--harvest-hover)] disabled:opacity-45"
          >
            <Scale className="h-3.5 w-3.5" />
            Harvest
          </button>
          <button
            type="button"
            disabled={!resolvedTarget}
            onClick={() => setQuickMode(quickMode === 'watering' ? null : 'watering')}
            className="inline-flex items-center gap-1.5 rounded bg-[var(--growth)] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--growth-hover)] disabled:opacity-45"
          >
            <Droplets className="h-3.5 w-3.5" />
            Care Log
          </button>
          <button
            type="button"
            disabled={!resolvedTarget}
            onClick={() => setQuickMode(quickMode === 'photo' ? null : 'photo')}
            className="inline-flex items-center gap-1.5 rounded border border-[var(--border)] bg-white px-3 py-2 text-xs font-semibold text-[var(--ink)] transition-colors hover:bg-[#eef2ef] disabled:opacity-45"
          >
            <Camera className="h-3.5 w-3.5" />
            Photo
          </button>
        </div>
      </header>

      <div className="flex flex-col gap-5 p-5 lg:p-7">
        {/* Inline Quick-Log Drawer */}
        {quickMode && resolvedTarget && (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="font-semibold text-[var(--ink-secondary)]">Target:</label>
              <select
                value={resolvedTarget.value}
                onChange={(e) => setQuickTarget(e.target.value)}
                className="rounded border border-[var(--border)] bg-white px-2.5 py-1.5 text-xs font-medium text-[var(--ink)]"
              >
                {targetOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {(quickMode === 'watering' ||
                quickMode === 'fertilising' ||
                quickMode === 'trimming') && (
                <div className="ml-2 flex gap-1">
                  {(['watering', 'fertilising', 'trimming'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setQuickMode(m)}
                      className={`rounded px-2.5 py-1 text-xs font-semibold capitalize ${
                        quickMode === m
                          ? 'bg-[var(--ink)] text-white'
                          : 'border border-[var(--border)] bg-white text-[var(--ink-secondary)]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <QuickLogPanel
              mode={quickMode}
              targetType={resolvedTarget.type}
              targetId={resolvedTarget.id}
              targetName={resolvedTarget.name}
              locationId={activeLocation.id}
              bedPlants={resolvedTarget.type === 'bed' ? resolvedTarget.plants : []}
              onClose={() => setQuickMode(null)}
            />
          </div>
        )}

        {/* Primary 2-Column Split (Glasshouse Spec Signature Composition) */}
        <section className="grid grid-cols-1 gap-5 xl:grid-cols-[1.25fr_0.75fr]">
          {/* Left: Live Scaled 2D Plant-Bed Blueprint */}
          <div className="flex flex-col gap-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--divider)] pb-3">
              <div className="flex items-center gap-3">
                <h2 className="text-base font-bold text-[var(--ink)]">Scaled Bed Blueprint</h2>
                {beds.length > 1 && (
                  <select
                    aria-label="Select plant bed"
                    value={selectedBedIndex}
                    onChange={(e) => setSelectedBedIndex(Number(e.target.value))}
                    className="rounded border border-[var(--border)] bg-[var(--canvas)] px-2 py-1 text-xs font-medium text-[var(--ink)]"
                  >
                    {beds.map((b, i) => (
                      <option key={b.id} value={i}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="flex items-center gap-2">
                {activeBed?.stats?.latestCanopyCoveragePct != null && (
                  <span className="font-data rounded-full bg-[var(--growth-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--growth)]">
                    Vision AI: {Math.round(activeBed.stats.latestCanopyCoveragePct)}% Canopy
                  </span>
                )}
                <Link
                  to={activeBed ? `/beds/${activeBed.id}` : '/beds'}
                  className="text-xs font-semibold text-[var(--growth)] hover:underline"
                >
                  {activeBed ? 'Open Bed & Growth' : 'Manage Beds'} &rarr;
                </Link>
              </div>
            </div>

            {activeBed ? (
              <>
                <BedBlueprint
                  bedName={activeBed.name}
                  lengthCm={activeBed.lengthCm}
                  widthCm={activeBed.widthCm}
                  plants={activeBed.plants ?? []}
                  unitSystem={unitSystem}
                />
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-secondary)]">
                  <span>
                    {activeBed.stats?.totalPlantCount ?? 0} individual plants across{' '}
                    {activeBed.stats?.plantEntries ?? 0} varieties ·{' '}
                    {activeBed.sunExposure.replace('_', ' ')}
                  </span>
                  <span className="font-data">
                    Harvested: {formatWeight(activeBed.stats?.totalWeightGrams ?? 0, unitSystem)}
                  </span>
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center rounded border border-dashed border-[var(--border)] bg-[var(--surface-subtle)] p-10 text-center">
                <h3 className="text-sm font-semibold text-[var(--ink)]">
                  No plant beds mapped at {activeLocation.name}
                </h3>
                <p className="mt-1 max-w-sm text-xs text-[var(--ink-secondary)]">
                  Create a raised or in-ground bed with its length and width to unlock the scaled 2D
                  bed map and Vision AI photo growth calibration.
                </p>
                <Link
                  to="/beds"
                  className="mt-4 inline-flex items-center gap-1.5 rounded bg-[var(--growth)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--growth-hover)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Plant Bed
                </Link>
              </div>
            )}
          </div>

          {/* Right: Season Yield + 30d Rainfall + Orchard Tree Ledger */}
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  {summary?.seasonHarvest.year ?? new Date().getFullYear()} Season Yield
                </div>
                <div className="font-data mt-1.5 text-2xl font-bold text-[var(--harvest)]">
                  {summaryLoading
                    ? '...'
                    : formatWeight(summary?.seasonHarvest.weightGrams ?? 0, unitSystem)}
                </div>
                <div className="font-data mt-1 text-xs text-[var(--ink-secondary)]">
                  {Math.round(summary?.seasonHarvest.quantity ?? 0)} items ·{' '}
                  {summary?.seasonHarvest.entries ?? 0} logs
                </div>
              </div>

              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  30-Day Rainfall
                </div>
                <div className="font-data mt-1.5 text-2xl font-bold text-[var(--water)]">
                  {summaryLoading
                    ? '...'
                    : formatRainfallMm(summary?.weather.rain30dMm ?? 0, unitSystem)}
                </div>
                <div className="font-data mt-1 text-xs text-[var(--ink-secondary)]">
                  Sun: {(summary?.weather.sun30dHours ?? 0).toFixed(0)}h · Avg{' '}
                  {formatTempC(summary?.weather.avgTemp30dC, unitSystem)}
                </div>
              </div>
            </div>

            <div className="flex flex-1 flex-col rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
              <div className="flex items-center justify-between border-b border-[var(--divider)] pb-3">
                <h2 className="text-base font-bold text-[var(--ink)]">Orchard Trees</h2>
                <Link
                  to="/trees"
                  className="text-xs font-semibold text-[var(--growth)] hover:underline"
                >
                  All {trees.length} trees &rarr;
                </Link>
              </div>

              {trees.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
                  <p className="text-sm font-medium text-[var(--ink)]">No trees logged yet</p>
                  <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                    Track fruit varieties, pruning dates, harvests, and seasonal photos.
                  </p>
                  <Link
                    to="/trees"
                    className="mt-3 inline-flex items-center gap-1 rounded bg-[var(--growth)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--growth-hover)]"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Fruit Tree
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-[var(--divider)]">
                  {trees.slice(0, 6).map((tree) => (
                    <Link
                      key={tree.id}
                      to={`/trees/${tree.id}`}
                      className="flex items-center justify-between py-2.5 transition-colors hover:bg-[var(--surface-subtle)]"
                    >
                      <div className="min-w-0 pr-3">
                        <div className="truncate text-sm font-semibold text-[var(--ink)]">
                          {tree.name}
                        </div>
                        <div className="truncate text-xs text-[var(--ink-secondary)]">
                          {tree.variety || tree.species || tree.treeType}
                          {tree.stats?.lastCare?.trimming
                            ? ` · Pruned ${new Date(tree.stats.lastCare.trimming).toLocaleDateString()}`
                            : ''}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-data text-sm font-semibold text-[var(--ink)]">
                          {formatWeight(tree.stats?.totalWeightGrams ?? 0, unitSystem)}
                        </div>
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${
                            tree.status === 'active'
                              ? 'bg-[var(--growth-soft)] text-[var(--growth)]'
                              : tree.status === 'diseased'
                                ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                                : 'bg-[var(--canvas)] text-[var(--ink-secondary)]'
                          }`}
                        >
                          {tree.status}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Below the Fold: Recent Care & Harvest Activity */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex items-center justify-between border-b border-[var(--divider)] pb-3">
              <h2 className="text-sm font-bold text-[var(--ink)]">Recent Harvests</h2>
              <Link to="/harvests" className="text-xs font-semibold text-[var(--growth)] hover:underline">
                Full ledger &rarr;
              </Link>
            </div>
            {(summary?.recentHarvests?.length ?? 0) === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--ink-secondary)]">
                No harvests recorded yet for this location.
              </p>
            ) : (
              <div className="divide-y divide-[var(--divider)]">
                {summary?.recentHarvests.slice(0, 5).map((h) => (
                  <div key={h.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <span className="font-data font-semibold text-[var(--harvest)]">
                        {formatWeight(h.weightGrams, unitSystem)}
                      </span>
                      {h.quantity != null && (
                        <span className="font-data ml-2 text-xs text-[var(--ink-secondary)]">
                          ({h.quantity} {h.quantityUnit})
                        </span>
                      )}
                      {h.notes && (
                        <div className="text-xs text-[var(--ink-secondary)]">{h.notes}</div>
                      )}
                    </div>
                    <span className="font-data text-xs text-[var(--ink-muted)]">
                      {new Date(h.harvestedAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex items-center justify-between border-b border-[var(--divider)] pb-3">
              <h2 className="text-sm font-bold text-[var(--ink)]">Recent Care &amp; Trimming</h2>
              <span className="font-data text-xs text-[var(--ink-muted)]">
                {summary?.recentCare.length ?? 0} recent
              </span>
            </div>
            {(summary?.recentCare?.length ?? 0) === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--ink-secondary)]">
                Log watering, fertilising, or tree trimming to build your care timeline.
              </p>
            ) : (
              <div className="divide-y divide-[var(--divider)]">
                {summary?.recentCare.slice(0, 5).map((c) => (
                  <div key={c.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div className="min-w-0 pr-2">
                      <span className="rounded bg-[var(--canvas)] px-2 py-0.5 text-[11px] font-semibold capitalize text-[var(--ink)]">
                        {c.careType}
                      </span>
                      <span className="ml-2 text-xs text-[var(--ink-secondary)]">
                        {c.volumeLiters != null ? `${c.volumeLiters}L ` : ''}
                        {c.productName ? `${c.productName} ` : ''}
                        {c.pruneType ? `${c.pruneType} prune ` : ''}
                        {c.notes || ''}
                      </span>
                    </div>
                    <span className="font-data shrink-0 text-xs text-[var(--ink-muted)]">
                      {new Date(c.performedAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
