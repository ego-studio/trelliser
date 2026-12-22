import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Camera,
  Droplets,
  Scale,
  Scissors,
  Sprout,
  Trash2,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatVolumeLiters, formatWeight } from '@trelliser/shared';
import { QuickLogPanel, type QuickLogMode } from '../components/QuickLogPanel';
import { useAppContext } from '../context/LocationContext';
import { api, photoUrl } from '../lib/api';

export function TreeDetailPage() {
  const { treeId } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { unitSystem } = useAppContext();
  const [logMode, setLogMode] = useState<QuickLogMode | null>(null);
  const [activeTab, setActiveTab] = useState<'harvests' | 'care' | 'photos'>('harvests');

  const { data, isLoading, isError } = useQuery({
    queryKey: ['tree', treeId],
    queryFn: () => api.getTree(treeId!),
    enabled: Boolean(treeId),
  });

  const deleteTreeMutation = useMutation({
    mutationFn: () => api.deleteTree(treeId!),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['trees'] });
      navigate('/trees');
    },
  });

  const deletePhotoMutation = useMutation({
    mutationFn: (photoId: string) => api.deletePhoto(photoId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tree', treeId] }),
  });

  if (isLoading) {
    return <div className="p-7 text-sm text-[var(--ink-secondary)]">Loading tree profile...</div>;
  }

  if (isError || !data) {
    return (
      <div className="p-7">
        <p className="text-sm text-[var(--danger)]">Could not load this tree.</p>
        <Link to="/trees" className="mt-2 inline-block text-xs font-semibold text-[var(--growth)]">
          Back to Trees
        </Link>
      </div>
    );
  }

  const { tree, stats, harvests, careLogs, photos } = data;

  const chartData = harvests
    .slice()
    .reverse()
    .map((h) => ({
      date: new Date(h.harvestedAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      }),
      weightKg: Number(((h.weightGrams ?? 0) / 1000).toFixed(2)),
      quantity: h.quantity ?? 0,
    }));

  return (
    <div className="flex flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--canvas)] px-5 py-3.5 lg:min-h-[68px] lg:px-7">
        <div className="flex items-center gap-3">
          <Link
            to="/trees"
            className="rounded border border-[var(--border)] bg-white p-1.5 text-[var(--ink-secondary)] hover:text-[var(--ink)]"
            aria-label="Back to trees"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-[var(--ink)]">{tree.name}</h1>
            <p className="text-xs text-[var(--ink-secondary)]">
              {[tree.species, tree.variety, tree.rootstock && `Rootstock: ${tree.rootstock}`]
                .filter(Boolean)
                .join(' · ') || tree.treeType}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLogMode(logMode === 'harvest' ? null : 'harvest')}
            className="inline-flex items-center gap-1.5 rounded bg-[var(--harvest)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--harvest-hover)]"
          >
            <Scale className="h-3.5 w-3.5" /> Harvest
          </button>
          <button
            type="button"
            onClick={() => setLogMode(logMode === 'watering' ? null : 'watering')}
            className="inline-flex items-center gap-1.5 rounded bg-[var(--growth)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--growth-hover)]"
          >
            <Droplets className="h-3.5 w-3.5" /> Water
          </button>
          <button
            type="button"
            onClick={() => setLogMode(logMode === 'fertilising' ? null : 'fertilising')}
            className="inline-flex items-center gap-1.5 rounded border border-[var(--border)] bg-white px-3 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[#eef2ef]"
          >
            <Sprout className="h-3.5 w-3.5" /> Fertilise
          </button>
          <button
            type="button"
            onClick={() => setLogMode(logMode === 'trimming' ? null : 'trimming')}
            className="inline-flex items-center gap-1.5 rounded border border-[var(--border)] bg-white px-3 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[#eef2ef]"
          >
            <Scissors className="h-3.5 w-3.5" /> Trim
          </button>
          <button
            type="button"
            onClick={() => setLogMode(logMode === 'photo' ? null : 'photo')}
            className="inline-flex items-center gap-1.5 rounded border border-[var(--border)] bg-white px-3 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[#eef2ef]"
          >
            <Camera className="h-3.5 w-3.5" /> Photo
          </button>
        </div>
      </header>

      <div className="flex flex-col gap-5 p-5 lg:p-7">
        {logMode && (
          <QuickLogPanel
            mode={logMode}
            targetType="tree"
            targetId={tree.id}
            targetName={tree.name}
            locationId={tree.locationId}
            onClose={() => setLogMode(null)}
          />
        )}

        {/* Tree Specs & Totals */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Total Harvest Weight
            </div>
            <div className="font-data mt-1 text-2xl font-bold text-[var(--harvest)]">
              {formatWeight(stats.totalWeightGrams, unitSystem)}
            </div>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Total Quantity
            </div>
            <div className="font-data mt-1 text-2xl font-bold text-[var(--ink)]">
              {Math.round(stats.totalQuantity)}
            </div>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Planted
            </div>
            <div className="font-data mt-1 text-lg font-bold text-[var(--ink)]">
              {tree.plantedDate || 'Not set'}
            </div>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Care &amp; Photos
            </div>
            <div className="font-data mt-1 text-lg font-bold text-[var(--growth)]">
              {stats.careCount} care · {stats.photoCount} photos
            </div>
          </div>
        </section>

        {tree.notes && (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm text-[var(--ink-secondary)]">
            {tree.notes}
          </div>
        )}

        {/* Tabs */}
        <div className="flex items-center justify-between border-b border-[var(--border)]">
          <div className="flex gap-1">
            {(
              [
                ['harvests', `Harvests (${harvests.length})`],
                ['care', `Water / Fertilise / Trim (${careLogs.length})`],
                ['photos', `Periodical Photos (${photos.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
                  activeTab === key
                    ? 'border-[var(--growth)] text-[var(--ink)]'
                    : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              if (window.confirm(`Delete tree "${tree.name}" and all its records?`)) {
                deleteTreeMutation.mutate();
              }
            }}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[var(--danger)] hover:underline"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete Tree
          </button>
        </div>

        {activeTab === 'harvests' && (
          <div className="flex flex-col gap-5">
            {chartData.length > 1 && (
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
                <h2 className="mb-3 text-sm font-bold text-[var(--ink)]">Harvest Weight Over Time (kg)</h2>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E7ECE8" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#4A5E56' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#4A5E56' }} />
                      <Tooltip />
                      <Bar dataKey="weightKg" name="Weight (kg)" fill="#C2522B" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            <div className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)]">
              {harvests.length === 0 ? (
                <p className="p-8 text-center text-xs text-[var(--ink-secondary)]">
                  No harvests recorded for {tree.name} yet.
                </p>
              ) : (
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5 text-right">Weight</th>
                      <th className="px-4 py-2.5 text-right">Quantity</th>
                      <th className="px-4 py-2.5">Quality</th>
                      <th className="px-4 py-2.5">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--divider)]">
                    {harvests.map((h) => (
                      <tr key={h.id}>
                        <td className="font-data px-4 py-2.5 text-xs">
                          {new Date(h.harvestedAt).toLocaleDateString()}
                        </td>
                        <td className="font-data px-4 py-2.5 text-right font-semibold text-[var(--harvest)]">
                          {formatWeight(h.weightGrams, unitSystem)}
                        </td>
                        <td className="font-data px-4 py-2.5 text-right">
                          {h.quantity != null ? `${h.quantity} ${h.quantityUnit}` : '—'}
                        </td>
                        <td className="font-data px-4 py-2.5 text-xs">
                          {h.qualityRating ? `${h.qualityRating}/5` : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-[var(--ink-secondary)]">
                          {h.notes || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {activeTab === 'care' && (
          <div className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)]">
            {careLogs.length === 0 ? (
              <p className="p-8 text-center text-xs text-[var(--ink-secondary)]">
                No watering, fertilising, or trimming logged yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--divider)]">
                {careLogs.map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                          c.careType === 'watering'
                            ? 'bg-[var(--water-soft)] text-[var(--water)]'
                            : c.careType === 'trimming'
                              ? 'bg-[var(--warn-soft)] text-[var(--warn)]'
                              : 'bg-[var(--growth-soft)] text-[var(--growth)]'
                        }`}
                      >
                        {c.careType}
                      </span>
                      <span className="font-data text-xs text-[var(--ink)]">
                        {c.careType === 'watering' &&
                          [
                            c.volumeLiters != null && formatVolumeLiters(c.volumeLiters, unitSystem),
                            c.durationMinutes != null && `${c.durationMinutes} min`,
                            c.method,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        {c.careType === 'fertilising' &&
                          [
                            c.productName,
                            c.npkRatio && `NPK ${c.npkRatio}`,
                            c.amountGrams != null && `${c.amountGrams}g`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        {c.careType === 'trimming' &&
                          [
                            c.pruneType && `${c.pruneType} prune`,
                            c.canopyRemovedPct != null && `${c.canopyRemovedPct}% canopy removed`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                      </span>
                      {c.notes && (
                        <span className="text-xs text-[var(--ink-secondary)]">{c.notes}</span>
                      )}
                    </div>
                    <span className="font-data text-xs text-[var(--ink-muted)]">
                      {new Date(c.performedAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'photos' && (
          <div>
            {photos.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center">
                <p className="text-xs text-[var(--ink-secondary)]">
                  Upload periodical photos to track canopy vigor, flowering, and seasonal fruit set.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {photos.map((p) => (
                  <div
                    key={p.id}
                    className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)]"
                  >
                    <a href={photoUrl(p.id, 'full')} target="_blank" rel="noreferrer">
                      <img
                        src={photoUrl(p.id, 'thumb')}
                        alt={p.caption || tree.name}
                        className="h-52 w-full object-cover"
                      />
                    </a>
                    <div className="flex items-center justify-between gap-2 p-3">
                      <div className="min-w-0">
                        <div className="font-data text-xs font-medium text-[var(--ink)]">
                          {new Date(p.takenAt).toLocaleDateString()}
                        </div>
                        {p.caption && (
                          <div className="truncate text-xs text-[var(--ink-secondary)]">
                            {p.caption}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => deletePhotoMutation.mutate(p.id)}
                        className="rounded p-1 text-[var(--ink-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                        aria-label="Delete photo"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
