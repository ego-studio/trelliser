import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Grid2x2, Plus, Sparkles, X } from 'lucide-react';
import { formatDimensionsCm, formatWeight } from '@trelliser/shared';
import { BedFormPanel, type BedFormPayload } from '../components/BedFormPanel';
import { useAppContext } from '../context/LocationContext';
import { api } from '../lib/api';

export function BedsPage() {
  const qc = useQueryClient();
  const { activeLocation, activeLocationId, unitSystem } = useAppContext();
  const [showAdd, setShowAdd] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['beds', activeLocationId],
    queryFn: () => api.listBeds(activeLocationId!),
    enabled: Boolean(activeLocationId),
  });

  const createMutation = useMutation({
    mutationFn: (payload: BedFormPayload) => {
      setFormError(null);
      return api.createBed(activeLocationId!, { ...payload });
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['beds', activeLocationId] }),
        qc.invalidateQueries({ queryKey: ['locations'] }),
      ]);
      setShowAdd(false);
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Failed to create plant bed');
    },
  });

  if (!activeLocation) {
    return (
      <div className="p-7 text-sm text-[var(--ink-secondary)]">
        Create or select a location first to manage plant beds.
      </div>
    );
  }

  const beds = data?.beds ?? [];

  return (
    <div className="flex flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--canvas)] px-5 py-3.5 lg:min-h-[68px] lg:px-7">
        <div className="flex items-baseline gap-3">
          <h1 className="text-xl font-bold text-[var(--ink)]">Plant Beds</h1>
          <span className="font-data text-xs text-[var(--ink-secondary)]">
            {activeLocation.name} · {beds.length} beds
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setShowAdd((v) => !v);
          }}
          className="inline-flex items-center gap-1.5 rounded bg-[var(--growth)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--growth-hover)]"
        >
          {showAdd ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {showAdd ? 'Close' : 'Add Plant Bed'}
        </button>
      </header>

      <div className="flex flex-col gap-5 p-5 lg:p-7">
        {showAdd && (
          <BedFormPanel
            key="create"
            isSubmitting={createMutation.isPending}
            error={formError}
            onSubmit={(payload) => createMutation.mutate(payload)}
            onCancel={() => {
              setShowAdd(false);
              setFormError(null);
            }}
          />
        )}

        {isLoading ? (
          <div className="h-64 animate-pulse rounded-lg bg-[#e3eae5]" />
        ) : beds.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface)] p-10 text-center">
            <Grid2x2 className="mx-auto h-7 w-7 text-[var(--ink-muted)]" />
            <h2 className="mt-3 text-base font-semibold text-[var(--ink)]">
              No plant beds at {activeLocation.name}
            </h2>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              Add your raised beds or vegetable plots with physical dimensions to map individual
              plants and estimate growth automatically from overhead photos.
            </p>
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setShowAdd(true);
              }}
              className="mt-4 inline-flex items-center gap-1.5 rounded bg-[var(--growth)] px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Add First Plant Bed
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {beds.map((bed) => (
              <Link
                key={bed.id}
                to={`/beds/${bed.id}`}
                className="flex flex-col gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 transition-colors hover:border-[var(--growth)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-[var(--ink)]">{bed.name}</h2>
                    <div className="font-data mt-0.5 text-xs text-[var(--ink-secondary)]">
                      {formatDimensionsCm(bed.lengthCm, bed.widthCm, unitSystem)} ·{' '}
                      {bed.bedType.replace('_', ' ')} · {bed.sunExposure.replace('_', ' ')}
                    </div>
                  </div>
                  {bed.stats?.latestCanopyCoveragePct != null && (
                    <span className="font-data inline-flex items-center gap-1 rounded-full bg-[var(--growth-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--growth)]">
                      <Sparkles className="h-3 w-3" />
                      {Math.round(bed.stats.latestCanopyCoveragePct)}%
                    </span>
                  )}
                </div>

                {/* Plant summary tags */}
                <div className="flex flex-wrap gap-1.5">
                  {(bed.plants ?? []).length === 0 ? (
                    <span className="text-xs text-[var(--ink-muted)]">No plants assigned yet</span>
                  ) : (
                    (bed.plants ?? []).slice(0, 6).map((p) => (
                      <span
                        key={p.id}
                        className="rounded bg-[var(--canvas)] px-2 py-0.5 text-xs text-[var(--ink)]"
                      >
                        {p.name}
                        <span className="font-data ml-1 text-[var(--ink-muted)]">×{p.count}</span>
                      </span>
                    ))
                  )}
                </div>

                <div className="mt-auto flex items-center justify-between border-t border-[var(--divider)] pt-3 text-xs text-[var(--ink-secondary)]">
                  <span className="font-data">
                    {bed.stats?.totalPlantCount ?? 0} plants ·{' '}
                    {formatWeight(bed.stats?.totalWeightGrams ?? 0, unitSystem)} harvested
                  </span>
                  <span className="font-data inline-flex items-center gap-1">
                    <Camera className="h-3 w-3" />
                    {bed.stats?.photoCount ?? 0} photos
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
