import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Scale, Trash2 } from 'lucide-react';
import { formatWeight } from '@trelliser/shared';
import { useAppContext } from '../context/LocationContext';
import { api } from '../lib/api';

export function HarvestsPage() {
  const qc = useQueryClient();
  const { activeLocation, activeLocationId, unitSystem } = useAppContext();
  const [sourceFilter, setSourceFilter] = useState<'all' | 'trees' | 'beds'>('all');

  const { data, isLoading } = useQuery({
    queryKey: ['harvests', activeLocationId],
    queryFn: () => api.listLocationHarvests(activeLocationId!),
    enabled: Boolean(activeLocationId),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteHarvest(id),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['harvests', activeLocationId] }),
        qc.invalidateQueries({ queryKey: ['summary', activeLocationId] }),
      ]);
    },
  });

  if (!activeLocation) {
    return (
      <div className="p-7 text-sm text-[var(--ink-secondary)]">
        Create or select a location first to view harvests.
      </div>
    );
  }

  const allHarvests = data?.harvests ?? [];
  const filtered = allHarvests.filter((h) => {
    if (sourceFilter === 'trees') return Boolean(h.treeId);
    if (sourceFilter === 'beds') return Boolean(h.bedId);
    return true;
  });

  const totalWeight = filtered.reduce((s, h) => s + (h.weightGrams ?? 0), 0);
  const totalQuantity = filtered.reduce((s, h) => s + (h.quantity ?? 0), 0);

  return (
    <div className="flex flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--canvas)] px-5 py-3.5 lg:min-h-[68px] lg:px-7">
        <div className="flex items-baseline gap-3">
          <h1 className="text-xl font-bold text-[var(--ink)]">Harvest Ledger</h1>
          <span className="font-data text-xs text-[var(--ink-secondary)]">
            {activeLocation.name} · {formatWeight(totalWeight, unitSystem)} ·{' '}
            {Math.round(totalQuantity)} items
          </span>
        </div>

        <div className="flex overflow-hidden rounded border border-[var(--border)] bg-white">
          {(
            [
              ['all', 'All'],
              ['trees', 'Trees'],
              ['beds', 'Plant Beds'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setSourceFilter(val)}
              className={`px-3 py-1.5 text-xs font-semibold ${
                sourceFilter === val
                  ? 'bg-[var(--ink)] text-white'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--canvas)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <div className="p-5 lg:p-7">
        {isLoading ? (
          <div className="h-64 animate-pulse rounded-lg bg-[#e3eae5]" />
        ) : filtered.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface)] p-10 text-center">
            <Scale className="mx-auto h-7 w-7 text-[var(--ink-muted)]" />
            <h2 className="mt-3 text-base font-semibold text-[var(--ink)]">
              No harvests recorded yet
            </h2>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              Log harvests by weight and quantity from the Dashboard, any Fruit Tree, or any Plant
              Bed.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)]">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3 text-right">Weight</th>
                    <th className="px-4 py-3 text-right">Quantity</th>
                    <th className="px-4 py-3">Quality</th>
                    <th className="px-4 py-3">Notes</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--divider)]">
                  {filtered.map((h) => (
                    <tr key={h.id} className="hover:bg-[var(--surface-subtle)]">
                      <td className="font-data px-4 py-2.5 text-xs">
                        {new Date(h.harvestedAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-2.5">
                        {h.treeId ? (
                          <Link
                            to={`/trees/${h.treeId}`}
                            className="font-semibold text-[var(--ink)] hover:text-[var(--growth)]"
                          >
                            {h.treeName || 'Tree'}
                          </Link>
                        ) : h.bedId ? (
                          <Link
                            to={`/beds/${h.bedId}`}
                            className="font-semibold text-[var(--ink)] hover:text-[var(--growth)]"
                          >
                            {h.bedName || 'Bed'}
                            {h.plantName ? ` · ${h.plantName}` : ''}
                          </Link>
                        ) : (
                          'Location'
                        )}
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
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => deleteMutation.mutate(h.id)}
                          className="rounded p-1 text-[var(--ink-muted)] hover:text-[var(--danger)]"
                          aria-label="Delete harvest"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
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
