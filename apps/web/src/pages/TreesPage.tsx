import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Plus, Scissors, Trees as TreesIcon, X } from 'lucide-react';
import { formatWeight } from '@trelliser/shared';
import { useAppContext } from '../context/LocationContext';
import { api, photoUrl } from '../lib/api';

export function TreesPage() {
  const qc = useQueryClient();
  const { activeLocation, activeLocationId, unitSystem } = useAppContext();
  const [showAdd, setShowAdd] = useState(false);
  const [filterType, setFilterType] = useState<string>('all');

  const [name, setName] = useState('');
  const [species, setSpecies] = useState('');
  const [variety, setVariety] = useState('');
  const [treeType, setTreeType] = useState('fruit');
  const [rootstock, setRootstock] = useState('');
  const [plantedDate, setPlantedDate] = useState('');
  const [notes, setNotes] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['trees', activeLocationId],
    queryFn: () => api.listTrees(activeLocationId!),
    enabled: Boolean(activeLocationId),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api.createTree(activeLocationId!, {
        name: name.trim(),
        species: species.trim() || null,
        variety: variety.trim() || null,
        treeType,
        rootstock: rootstock.trim() || null,
        plantedDate: plantedDate || null,
        notes: notes.trim() || null,
      }),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['trees', activeLocationId] }),
        qc.invalidateQueries({ queryKey: ['locations'] }),
      ]);
      setName('');
      setSpecies('');
      setVariety('');
      setRootstock('');
      setPlantedDate('');
      setNotes('');
      setShowAdd(false);
    },
  });

  if (!activeLocation) {
    return (
      <div className="p-7 text-sm text-[var(--ink-secondary)]">
        Create or select a location first to manage fruit trees.
      </div>
    );
  }

  const allTrees = data?.trees ?? [];
  const filtered =
    filterType === 'all' ? allTrees : allTrees.filter((t) => t.treeType === filterType);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    createMutation.mutate();
  };

  return (
    <div className="flex flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--canvas)] px-5 py-3.5 lg:min-h-[68px] lg:px-7">
        <div className="flex items-baseline gap-3">
          <h1 className="text-xl font-bold text-[var(--ink)]">Fruit &amp; Garden Trees</h1>
          <span className="font-data text-xs text-[var(--ink-secondary)]">
            {activeLocation.name} · {allTrees.length} trees
          </span>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Filter tree type"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="rounded border border-[var(--border)] bg-white px-2.5 py-2 text-xs font-medium text-[var(--ink)]"
          >
            <option value="all">All types</option>
            <option value="fruit">Fruit</option>
            <option value="citrus">Citrus</option>
            <option value="nut">Nut</option>
            <option value="ornamental">Ornamental</option>
            <option value="other">Other</option>
          </select>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded bg-[var(--growth)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--growth-hover)]"
          >
            {showAdd ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {showAdd ? 'Close' : 'Add Tree'}
          </button>
        </div>
      </header>

      <div className="flex flex-col gap-5 p-5 lg:p-7">
        {showAdd && (
          <form
            onSubmit={handleSubmit}
            className="panel-reveal rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5"
          >
            <h2 className="mb-4 text-sm font-bold text-[var(--ink)]">Register Tree</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
                Tree Name *
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Backyard Meyer Lemon"
                  className="rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
                Tree Type
                <select
                  value={treeType}
                  onChange={(e) => setTreeType(e.target.value)}
                  className="rounded border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--ink)]"
                >
                  <option value="fruit">Fruit</option>
                  <option value="citrus">Citrus</option>
                  <option value="nut">Nut</option>
                  <option value="ornamental">Ornamental</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
                Species
                <input
                  type="text"
                  value={species}
                  onChange={(e) => setSpecies(e.target.value)}
                  placeholder="e.g. Citrus × meyeri"
                  className="rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
                Variety / Cultivar
                <input
                  type="text"
                  value={variety}
                  onChange={(e) => setVariety(e.target.value)}
                  placeholder="e.g. Improved Meyer"
                  className="rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
                Rootstock
                <input
                  type="text"
                  value={rootstock}
                  onChange={(e) => setRootstock(e.target.value)}
                  placeholder="e.g. Dwarf Flying Dragon"
                  className="rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
                Planted Date
                <input
                  type="date"
                  value={plantedDate}
                  onChange={(e) => setPlantedDate(e.target.value)}
                  className="font-data rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)] sm:col-span-2">
                Notes
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="North fence line, drip emitter zone 2"
                  className="rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
                />
              </label>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded border border-[var(--border)] px-3.5 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="rounded bg-[var(--growth)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--growth-hover)]"
              >
                {createMutation.isPending ? 'Saving...' : 'Save Tree'}
              </button>
            </div>
          </form>
        )}

        {isLoading ? (
          <div className="h-64 animate-pulse rounded-lg bg-[#e3eae5]" />
        ) : filtered.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface)] p-10 text-center">
            <TreesIcon className="mx-auto h-7 w-7 text-[var(--ink-muted)]" />
            <h2 className="mt-3 text-base font-semibold text-[var(--ink)]">
              No trees in {activeLocation.name}
            </h2>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              Add your fruit, citrus, or nut trees to log harvests by weight and quantity, track
              watering, fertilising, pruning dates, and periodical photos.
            </p>
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded bg-[var(--growth)] px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Add First Tree
            </button>
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)]">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    <th className="px-4 py-3">Tree</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3 text-right">Total Weight</th>
                    <th className="px-4 py-3 text-right">Quantity</th>
                    <th className="px-4 py-3">Last Trimmed</th>
                    <th className="px-4 py-3 text-right">Photos</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--divider)]">
                  {filtered.map((tree) => (
                    <tr key={tree.id} className="hover:bg-[var(--surface-subtle)]">
                      <td className="px-4 py-3">
                        <Link to={`/trees/${tree.id}`} className="flex items-center gap-3">
                          {tree.coverPhotoId ? (
                            <img
                              src={photoUrl(tree.coverPhotoId, 'thumb')}
                              alt={tree.name}
                              className="h-10 w-10 rounded object-cover"
                            />
                          ) : (
                            <div className="flex h-10 w-10 items-center justify-center rounded bg-[var(--canvas)] text-[var(--growth)]">
                              <TreesIcon className="h-4 w-4" />
                            </div>
                          )}
                          <div>
                            <div className="font-semibold text-[var(--ink)] hover:text-[var(--growth)]">
                              {tree.name}
                            </div>
                            <div className="text-xs text-[var(--ink-secondary)]">
                              {[tree.variety, tree.species, tree.rootstock]
                                .filter(Boolean)
                                .join(' · ') || 'No variety info'}
                            </div>
                          </div>
                        </Link>
                      </td>
                      <td className="px-4 py-3 capitalize text-[var(--ink-secondary)]">
                        {tree.treeType}
                      </td>
                      <td className="font-data px-4 py-3 text-right font-semibold text-[var(--harvest)]">
                        {formatWeight(tree.stats?.totalWeightGrams ?? 0, unitSystem)}
                      </td>
                      <td className="font-data px-4 py-3 text-right text-[var(--ink)]">
                        {Math.round(tree.stats?.totalQuantity ?? 0)}
                      </td>
                      <td className="font-data px-4 py-3 text-xs text-[var(--ink-secondary)]">
                        {tree.stats?.lastCare?.trimming ? (
                          <span className="inline-flex items-center gap-1">
                            <Scissors className="h-3 w-3 text-[var(--ink-muted)]" />
                            {new Date(tree.stats.lastCare.trimming).toLocaleDateString()}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="font-data px-4 py-3 text-right text-xs text-[var(--ink-secondary)]">
                        <span className="inline-flex items-center gap-1">
                          <Camera className="h-3 w-3" />
                          {tree.stats?.photoCount ?? 0}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                            tree.status === 'active'
                              ? 'bg-[var(--growth-soft)] text-[var(--growth)]'
                              : tree.status === 'diseased'
                                ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                                : 'bg-[var(--canvas)] text-[var(--ink-secondary)]'
                          }`}
                        >
                          {tree.status}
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
