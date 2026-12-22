import { useState, type FormEvent } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { BedType, SunExposure } from '@trelliser/shared';
import type { BedPlantItem, PlantBedItem } from '../lib/types';

export type BedFormPayload = {
  name: string;
  bedType: BedType;
  lengthCm: number;
  widthCm: number;
  heightCm: number | null;
  soilType: string | null;
  sunExposure: SunExposure;
  notes: string | null;
};

interface BedFormPanelProps {
  initialBed?: PlantBedItem | null;
  existingPlants?: BedPlantItem[];
  isSubmitting: boolean;
  error?: string | null;
  onSubmit: (payload: BedFormPayload) => void;
  onCancel: () => void;
}

export function BedFormPanel({
  initialBed,
  existingPlants = [],
  isSubmitting,
  error,
  onSubmit,
  onCancel,
}: BedFormPanelProps) {
  const isEdit = Boolean(initialBed);
  const [name, setName] = useState(initialBed?.name ?? '');
  const [bedType, setBedType] = useState<BedType>(initialBed?.bedType ?? 'raised');
  const [lengthCm, setLengthCm] = useState(
    initialBed ? String(initialBed.lengthCm) : '240',
  );
  const [widthCm, setWidthCm] = useState(
    initialBed ? String(initialBed.widthCm) : '120',
  );
  const [heightCm, setHeightCm] = useState(
    initialBed ? (initialBed.heightCm != null ? String(initialBed.heightCm) : '') : '45',
  );
  const [soilType, setSoilType] = useState(
    initialBed ? (initialBed.soilType ?? '') : 'Loam + Compost',
  );
  const [sunExposure, setSunExposure] = useState<SunExposure>(
    initialBed?.sunExposure ?? 'full_sun',
  );
  const [notes, setNotes] = useState(initialBed?.notes ?? '');

  const parsedLength = Number(lengthCm);
  const parsedWidth = Number(widthCm);
  const outOfBoundsPlants = isEdit
    ? existingPlants.filter(
        (p) =>
          (p.posXCm != null &&
            Number.isFinite(parsedLength) &&
            parsedLength > 0 &&
            p.posXCm > parsedLength) ||
          (p.posYCm != null &&
            Number.isFinite(parsedWidth) &&
            parsedWidth > 0 &&
            p.posYCm > parsedWidth),
      )
    : [];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedHeight = heightCm.trim();
    if (!trimmedName || !Number.isFinite(parsedLength) || !Number.isFinite(parsedWidth)) return;

    onSubmit({
      name: trimmedName,
      bedType,
      lengthCm: parsedLength,
      widthCm: parsedWidth,
      heightCm: trimmedHeight !== '' ? Number(trimmedHeight) : null,
      soilType: soilType.trim() || null,
      sunExposure,
      notes: notes.trim() || null,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="panel-reveal rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5"
    >
      <h2 className="mb-1 text-sm font-bold text-[var(--ink)]">
        {isEdit ? `Edit ${initialBed?.name}` : 'New Plant Bed'}
      </h2>
      <p className="mb-4 text-xs text-[var(--ink-secondary)]">
        {isEdit
          ? 'Changing bed dimensions updates the 2D blueprint layout and changes the physical scale baseline for future Vision AI photo analyses.'
          : 'Exact physical dimensions power the scaled 2D bed blueprint and serve as the real-world scale ruler for Vision AI photo growth tracking.'}
      </p>

      {error && (
        <div className="mb-3 rounded border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}

      {outOfBoundsPlants.length > 0 && (
        <div className="mb-3 flex items-start gap-2 rounded border border-[var(--warn)]/30 bg-[#fef6ec] px-3 py-2 text-xs text-[var(--warn)]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            {outOfBoundsPlants.length === 1
              ? `${outOfBoundsPlants[0]!.name} has coordinates outside the new bed dimensions`
              : `${outOfBoundsPlants.length} plants (${outOfBoundsPlants.map((p) => p.name).join(', ')}) have coordinates outside the new bed dimensions`}
            — they will clamp to the blueprint edge until repositioned.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
          Bed Name *
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Raised Bed A"
            className="rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
          Bed Type
          <select
            value={bedType}
            onChange={(e) => setBedType(e.target.value as BedType)}
            className="rounded border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--ink)]"
          >
            <option value="raised">Raised Bed</option>
            <option value="in_ground">In-Ground Plot</option>
            <option value="container">Container / Planter</option>
            <option value="greenhouse">Greenhouse Bed</option>
            <option value="trellis">Trellis Row</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
          Length (cm) *
          <input
            type="number"
            required
            min="1"
            max="10000"
            step="any"
            value={lengthCm}
            onChange={(e) => setLengthCm(e.target.value)}
            className="font-data rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
          Width (cm) *
          <input
            type="number"
            required
            min="1"
            max="10000"
            step="any"
            value={widthCm}
            onChange={(e) => setWidthCm(e.target.value)}
            className="font-data rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
          Height / Depth (cm)
          <input
            type="number"
            min="1"
            max="500"
            step="any"
            value={heightCm}
            onChange={(e) => setHeightCm(e.target.value)}
            placeholder="Optional"
            className="font-data rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
          Sun Exposure
          <select
            value={sunExposure}
            onChange={(e) => setSunExposure(e.target.value as SunExposure)}
            className="rounded border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--ink)]"
          >
            <option value="full_sun">Full Sun (6h+)</option>
            <option value="partial_shade">Partial Shade</option>
            <option value="shade">Shade</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)] sm:col-span-2">
          Soil / Mix
          <input
            type="text"
            value={soilType}
            onChange={(e) => setSoilType(e.target.value)}
            placeholder="e.g. Loam + Compost"
            className="rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)] sm:col-span-2 lg:col-span-4">
          Notes
          <textarea
            rows={2}
            maxLength={4000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Drip timer 06:00 daily, companion planting plan, shade cloth schedule..."
            className="rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
          />
        </label>
      </div>

      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded border border-[var(--border)] px-3.5 py-2 text-xs font-semibold"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded bg-[var(--growth)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--growth-hover)] disabled:opacity-50"
        >
          {isSubmitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Plant Bed'}
        </button>
      </div>
    </form>
  );
}
