import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Camera, Droplets, Scale, Scissors, Sprout, X } from 'lucide-react';
import { api } from '../lib/api';
import type { BedPlantItem } from '../lib/types';

export type QuickLogMode = 'harvest' | 'watering' | 'fertilising' | 'trimming' | 'photo';

interface QuickLogPanelProps {
  mode: QuickLogMode;
  targetType: 'tree' | 'bed';
  targetId: string;
  targetName: string;
  locationId: string;
  bedPlants?: BedPlantItem[];
  onClose: () => void;
  onSuccess?: () => void;
}

export function QuickLogPanel({
  mode,
  targetType,
  targetId,
  targetName,
  locationId,
  bedPlants = [],
  onClose,
  onSuccess,
}: QuickLogPanelProps) {
  const qc = useQueryClient();

  // Shared optional plant selection for beds
  const [bedPlantId, setBedPlantId] = useState<string>('');
  const [notes, setNotes] = useState('');

  // Harvest state
  const [quantity, setQuantity] = useState('');
  const [quantityUnit, setQuantityUnit] = useState('count');
  const [weightValue, setWeightValue] = useState('');
  const [weightUnit, setWeightUnit] = useState<'g' | 'kg'>('g');
  const [qualityRating, setQualityRating] = useState('4');

  // Watering state
  const [volumeLiters, setVolumeLiters] = useState('10');
  const [durationMinutes, setDurationMinutes] = useState('');
  const [method, setMethod] = useState('hand');

  // Fertilising state
  const [productName, setProductName] = useState('');
  const [npkRatio, setNpkRatio] = useState('');
  const [amountGrams, setAmountGrams] = useState('');

  // Trimming state
  const [pruneType, setPruneType] = useState('maintenance');
  const [canopyRemovedPct, setCanopyRemovedPct] = useState('15');

  // Photo state
  const [file, setFile] = useState<File | null>(null);
  const [cameraAngle, setCameraAngle] = useState<'overhead' | 'angled' | 'closeup'>(
    targetType === 'bed' ? 'overhead' : 'angled',
  );
  const [caption, setCaption] = useState('');
  const [runVisionAfter, setRunVisionAfter] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async () => {
      setErrorMsg(null);
      if (mode === 'harvest') {
        const wNum = weightValue ? Number(weightValue) : null;
        const weightGrams = wNum != null ? (weightUnit === 'kg' ? wNum * 1000 : wNum) : null;
        const payload = {
          bedPlantId: bedPlantId || null,
          quantity: quantity ? Number(quantity) : null,
          quantityUnit,
          weightGrams,
          qualityRating: qualityRating ? Number(qualityRating) : null,
          notes: notes || null,
        };
        return targetType === 'tree'
          ? api.logTreeHarvest(targetId, payload)
          : api.logBedHarvest(targetId, payload);
      }

      if (mode === 'watering' || mode === 'fertilising' || mode === 'trimming') {
        const payload: Record<string, unknown> = {
          bedPlantId: bedPlantId || null,
          careType: mode,
          notes: notes || null,
        };
        if (mode === 'watering') {
          payload.volumeLiters = volumeLiters ? Number(volumeLiters) : null;
          payload.durationMinutes = durationMinutes ? Number(durationMinutes) : null;
          payload.method = method || null;
        } else if (mode === 'fertilising') {
          payload.productName = productName || null;
          payload.npkRatio = npkRatio || null;
          payload.amountGrams = amountGrams ? Number(amountGrams) : null;
        } else if (mode === 'trimming') {
          payload.pruneType = pruneType;
          payload.canopyRemovedPct = canopyRemovedPct ? Number(canopyRemovedPct) : null;
        }
        return targetType === 'tree'
          ? api.logTreeCare(targetId, payload)
          : api.logBedCare(targetId, payload);
      }

      if (mode === 'photo') {
        if (!file) throw new Error('Select or capture a photo first.');
        const fd = new FormData();
        fd.append('file', file);
        fd.append('locationId', locationId);
        if (targetType === 'tree') fd.append('treeId', targetId);
        else fd.append('bedId', targetId);
        if (bedPlantId) fd.append('bedPlantId', bedPlantId);
        fd.append('cameraAngle', cameraAngle);
        if (caption) fd.append('caption', caption);
        const uploaded = await api.uploadPhoto(fd);
        if (targetType === 'bed' && runVisionAfter && uploaded.photo?.id) {
          await api.analyzeBedPhoto(targetId, uploaded.photo.id);
        }
        return uploaded;
      }
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['tree', targetId] }),
        qc.invalidateQueries({ queryKey: ['bed', targetId] }),
        qc.invalidateQueries({ queryKey: ['trees', locationId] }),
        qc.invalidateQueries({ queryKey: ['beds', locationId] }),
        qc.invalidateQueries({ queryKey: ['summary', locationId] }),
        qc.invalidateQueries({ queryKey: ['harvests', locationId] }),
      ]);
      onSuccess?.();
      onClose();
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save entry');
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    mutation.mutate();
  };

  const titleMap: Record<QuickLogMode, { label: string; icon: typeof Scale }> = {
    harvest: { label: 'Log Harvest', icon: Scale },
    watering: { label: 'Log Watering', icon: Droplets },
    fertilising: { label: 'Log Fertilising', icon: Sprout },
    trimming: { label: 'Log Trimming / Pruning', icon: Scissors },
    photo: { label: 'Upload Periodical Photo', icon: Camera },
  };
  const Icon = titleMap[mode].icon;

  return (
    <form
      onSubmit={handleSubmit}
      className="panel-reveal rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
    >
      <div className="mb-4 flex items-center justify-between border-b border-[var(--divider)] pb-3">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-[var(--growth)]" strokeWidth={1.8} />
          <h3 className="text-sm font-semibold text-[var(--ink)]">
            {titleMap[mode].label} — {targetName}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-[var(--ink-secondary)] hover:bg-[var(--canvas)] hover:text-[var(--ink)]"
          aria-label="Close quick log"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {errorMsg && (
        <div className="mb-3 rounded border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {targetType === 'bed' && bedPlants.length > 0 && (
          <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
            Specific Plant (optional)
            <select
              value={bedPlantId}
              onChange={(e) => setBedPlantId(e.target.value)}
              className="rounded border border-[var(--border)] bg-white px-2.5 py-2 text-sm text-[var(--ink)]"
            >
              <option value="">Whole bed</option>
              {bedPlants.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.variety ? ` (${p.variety})` : ''}
                </option>
              ))}
            </select>
          </label>
        )}

        {mode === 'harvest' && (
          <>
            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
              Quantity
              <div className="flex gap-1.5">
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder="e.g. 12"
                  className="font-data w-full rounded border border-[var(--border)] px-2.5 py-2 text-sm text-[var(--ink)]"
                />
                <input
                  type="text"
                  value={quantityUnit}
                  onChange={(e) => setQuantityUnit(e.target.value)}
                  className="w-20 rounded border border-[var(--border)] px-2 py-2 text-xs text-[var(--ink)]"
                />
              </div>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
              Weight
              <div className="flex gap-1.5">
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={weightValue}
                  onChange={(e) => setWeightValue(e.target.value)}
                  placeholder="e.g. 850"
                  className="font-data w-full rounded border border-[var(--border)] px-2.5 py-2 text-sm text-[var(--ink)]"
                />
                <select
                  value={weightUnit}
                  onChange={(e) => setWeightUnit(e.target.value as 'g' | 'kg')}
                  className="rounded border border-[var(--border)] bg-white px-2 py-2 text-xs font-medium text-[var(--ink)]"
                >
                  <option value="g">g</option>
                  <option value="kg">kg</option>
                </select>
              </div>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
              Quality (1–5)
              <select
                value={qualityRating}
                onChange={(e) => setQualityRating(e.target.value)}
                className="rounded border border-[var(--border)] bg-white px-2.5 py-2 text-sm text-[var(--ink)]"
              >
                <option value="5">5 — Peak</option>
                <option value="4">4 — Good</option>
                <option value="3">3 — Fair</option>
                <option value="2">2 — Blemished</option>
                <option value="1">1 — Poor</option>
              </select>
            </label>
          </>
        )}

        {mode === 'watering' && (
          <>
            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
              Volume (Liters)
              <input
                type="number"
                step="any"
                min="0"
                value={volumeLiters}
                onChange={(e) => setVolumeLiters(e.target.value)}
                className="font-data rounded border border-[var(--border)] px-2.5 py-2 text-sm text-[var(--ink)]"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
              Duration (mins)
              <input
                type="number"
                min="0"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                placeholder="15"
                className="font-data rounded border border-[var(--border)] px-2.5 py-2 text-sm text-[var(--ink)]"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
              Method
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="rounded border border-[var(--border)] bg-white px-2.5 py-2 text-sm text-[var(--ink)]"
              >
                <option value="hand">Hand / Can</option>
                <option value="drip">Drip Line</option>
                <option value="sprinkler">Sprinkler</option>
                <option value="soaker">Soaker Hose</option>
              </select>
            </label>
          </>
        )}

        {mode === 'fertilising' && (
          <>
            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
              Fertiliser / Amendment
              <input
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="e.g. Citrus organic pellets"
                className="rounded border border-[var(--border)] px-2.5 py-2 text-sm text-[var(--ink)]"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
              NPK Ratio
              <input
                type="text"
                value={npkRatio}
                onChange={(e) => setNpkRatio(e.target.value)}
                placeholder="e.g. 6-4-8"
                className="font-data rounded border border-[var(--border)] px-2.5 py-2 text-sm text-[var(--ink)]"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
              Amount (g)
              <input
                type="number"
                step="any"
                min="0"
                value={amountGrams}
                onChange={(e) => setAmountGrams(e.target.value)}
                placeholder="120"
                className="font-data rounded border border-[var(--border)] px-2.5 py-2 text-sm text-[var(--ink)]"
              />
            </label>
          </>
        )}

        {mode === 'trimming' && (
          <>
            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
              Prune Type
              <select
                value={pruneType}
                onChange={(e) => setPruneType(e.target.value)}
                className="rounded border border-[var(--border)] bg-white px-2.5 py-2 text-sm text-[var(--ink)]"
              >
                <option value="maintenance">Maintenance</option>
                <option value="structural">Structural</option>
                <option value="thinning">Fruit / Canopy Thinning</option>
                <option value="winter">Winter Dormant</option>
                <option value="summer">Summer Control</option>
                <option value="deadwood">Deadwood Removal</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
              Canopy Removed (%)
              <input
                type="number"
                min="0"
                max="100"
                value={canopyRemovedPct}
                onChange={(e) => setCanopyRemovedPct(e.target.value)}
                className="font-data rounded border border-[var(--border)] px-2.5 py-2 text-sm text-[var(--ink)]"
              />
            </label>
          </>
        )}

        {mode === 'photo' && (
          <>
            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)] sm:col-span-2">
              Photo (Camera or File)
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="rounded border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-sm text-[var(--ink)]"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
              Camera Angle
              <select
                value={cameraAngle}
                onChange={(e) =>
                  setCameraAngle(e.target.value as 'overhead' | 'angled' | 'closeup')
                }
                className="rounded border border-[var(--border)] bg-white px-2.5 py-2 text-sm text-[var(--ink)]"
              >
                <option value="overhead">Overhead (best for AI bed scale)</option>
                <option value="angled">Angled</option>
                <option value="closeup">Close-up</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
              Caption
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Week 6 overhead check"
                className="rounded border border-[var(--border)] px-2.5 py-2 text-sm text-[var(--ink)]"
              />
            </label>
            {targetType === 'bed' && (
              <label className="flex items-center gap-2 text-xs font-medium text-[var(--ink)] sm:col-span-2">
                <input
                  type="checkbox"
                  checked={runVisionAfter}
                  onChange={(e) => setRunVisionAfter(e.target.checked)}
                  className="h-4 w-4 accent-[var(--growth)]"
                />
                Run Vision AI growth estimation immediately after upload
              </label>
            )}
          </>
        )}

        {mode !== 'photo' && (
          <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)] sm:col-span-2">
            Notes
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional observation..."
              className="rounded border border-[var(--border)] px-2.5 py-2 text-sm text-[var(--ink)]"
            />
          </label>
        )}
      </div>

      <div className="mt-4 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded border border-[var(--border)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[var(--canvas)]"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={mutation.isPending}
          className={`rounded px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-60 ${
            mode === 'harvest'
              ? 'bg-[var(--harvest)] hover:bg-[var(--harvest-hover)]'
              : 'bg-[var(--growth)] hover:bg-[var(--growth-hover)]'
          }`}
        >
          {mutation.isPending ? 'Saving...' : `Save ${titleMap[mode].label}`}
        </button>
      </div>
    </form>
  );
}
