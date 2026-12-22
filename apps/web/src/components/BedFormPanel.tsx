import { useState, type FormEvent } from 'react';
import type { BedType, SunExposure } from '@trelliser/shared';
import type { PlantBedItem } from '../lib/types';

export interface BedFormPayload {
  name: string;
  bedType: BedType;
  lengthCm: number;
  widthCm: number;
  heightCm: number | null;
  soilType: string | null;
  sunExposure: SunExposure;
  notes: string | null;
}

interface BedFormPanelProps {
  initialBed?: PlantBedItem | null;
  isSubmitting: boolean;
  error?: string | null;
  onSubmit: (payload: BedFormPayload) => void;
  onCancel: () => void;
}

export function BedFormPanel({
  initialBed,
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

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const parsedLength = Number(lengthCm);
    const parsedWidth = Number(widthCm);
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
        Exact physical dimensions power the scaled 2D bed blueprint and serve as the real-world scale
        ruler for Vision AI photo growth tracking.
      </p>

      {error && (
        <div className="mb-3 rounded border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
          {error}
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
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
          Soil / Mix
          <input
            type="text"
            value={soilType}
            onChange={(e) => setSoilType(e.target.value)}
            placeholder="e.g. Loam + Compost"
            className="rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
          Notes
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Drip timer 06:00 daily"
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
