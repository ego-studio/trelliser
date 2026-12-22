import type { MouseEvent } from 'react';
import { formatDimensionsCm, formatLengthCm, type UnitSystem } from '@trelliser/shared';
import type { BedPlantItem, PlantGrowthMeasurement } from '../lib/types';

interface BedBlueprintProps {
  bedName: string;
  lengthCm: number;
  widthCm: number;
  plants: BedPlantItem[];
  latestMeasurements?: Map<string, PlantGrowthMeasurement>;
  selectedPlantId?: string | null;
  onSelectPlant?: (plant: BedPlantItem) => void;
  onClickCoordinates?: (posXCm: number, posYCm: number) => void;
  placementMode?: boolean;
  unitSystem?: UnitSystem;
  compact?: boolean;
}

export function BedBlueprint({
  bedName,
  lengthCm,
  widthCm,
  plants,
  latestMeasurements,
  selectedPlantId,
  onSelectPlant,
  onClickCoordinates,
  placementMode = false,
  unitSystem = 'metric',
  compact = false,
}: BedBlueprintProps) {
  const safeL = Math.max(lengthCm, 20);
  const safeW = Math.max(widthCm, 20);
  const aspectRatio = Math.min(Math.max(safeL / safeW, 1.15), 2.8);

  const handleSurfaceClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!onClickCoordinates) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0.04), 0.96);
    const yPct = Math.min(Math.max((e.clientY - rect.top) / rect.height, 0.06), 0.94);
    onClickCoordinates(Math.round(xPct * safeL), Math.round(yPct * safeW));
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-secondary)]">
        <span className="font-medium text-[var(--ink)]">{bedName}</span>
        <span className="font-data">
          {formatDimensionsCm(safeL, safeW, unitSystem)} ·{' '}
          {((safeL * safeW) / 10000).toFixed(2)} m²
        </span>
      </div>

      <div className="relative pl-6 pb-5">
        {/* Y-axis dimension label */}
        <span
          aria-hidden="true"
          className="font-data pointer-events-none absolute top-1/2 left-0 -translate-y-1/2 -rotate-90 text-[10px] text-[var(--ink-muted)]"
        >
          {Math.round(safeW)}cm
        </span>

        {/* Scaled Bed Surface */}
        <div
          role={placementMode ? 'button' : undefined}
          tabIndex={placementMode ? 0 : undefined}
          onClick={handleSurfaceClick}
          style={{ aspectRatio: `${aspectRatio} / 1` }}
          className={`blueprint-grid relative w-full overflow-hidden rounded border-[1.5px] border-[var(--ink)] transition-colors ${
            compact ? 'min-h-[210px] max-h-[300px]' : 'min-h-[240px] max-h-[420px]'
          } ${placementMode ? 'cursor-crosshair ring-2 ring-[var(--growth)]/30' : ''}`}
        >
          {plants.length === 0 ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
              <p className="text-sm font-medium text-[var(--ink)]">
                No individual plants placed yet
              </p>
              <p className="mt-1 max-w-xs text-xs text-[var(--ink-secondary)]">
                Add plants with coordinates to map canopy spread against the{' '}
                <span className="font-data">{Math.round(safeL)}×{Math.round(safeW)}cm</span> bed
                frame.
              </p>
            </div>
          ) : (
            plants.map((plant, idx) => {
              const measurement = latestMeasurements?.get(plant.id);
              // Default evenly spaced coordinates if not explicitly placed
              const cols = Math.max(Math.ceil(Math.sqrt(plants.length * aspectRatio)), 1);
              const rows = Math.max(Math.ceil(plants.length / cols), 1);
              const fallbackX = (((idx % cols) + 0.5) / cols) * safeL;
              const fallbackY = ((Math.floor(idx / cols) + 0.5) / rows) * safeW;

              const xCm = plant.posXCm ?? fallbackX;
              const yCm = plant.posYCm ?? fallbackY;
              const leftPct = Math.min(Math.max((xCm / safeL) * 100, 8), 92);
              const topPct = Math.min(Math.max((yCm / safeW) * 100, 12), 88);

              const spreadCm = measurement?.estimatedSpreadCm ?? plant.footprintCm ?? 36;
              const widthPct = Math.min(Math.max((spreadCm / safeL) * 100, 14), 38);

              const isFruiting =
                plant.status === 'fruiting' || plant.status === 'harvesting';
              const isSelected = selectedPlantId === plant.id;

              return (
                <button
                  key={plant.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectPlant?.(plant);
                  }}
                  style={{
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                    width: `${widthPct}%`,
                    minWidth: compact ? '84px' : '96px',
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 px-2.5 py-2 text-center transition-all ${
                    isFruiting
                      ? 'border-[var(--harvest)] bg-[#c2522b]/12 text-[var(--ink)] hover:bg-[#c2522b]/20'
                      : 'border-[var(--growth)] bg-[#1d6f42]/12 text-[var(--ink)] hover:bg-[#1d6f42]/20'
                  } ${isSelected ? 'z-20 ring-2 ring-[var(--ink)] ring-offset-2' : 'z-10'}`}
                >
                  <div className="truncate text-xs font-semibold leading-tight">
                    {plant.name}
                    {plant.count > 1 ? ` ×${plant.count}` : ''}
                  </div>
                  <div className="font-data mt-0.5 truncate text-[10px] text-[var(--ink-secondary)]">
                    {measurement?.estimatedHeightCm != null
                      ? `H ${formatLengthCm(measurement.estimatedHeightCm, unitSystem)}`
                      : plant.status}
                    {measurement?.estimatedSpreadCm != null
                      ? ` · Ø ${Math.round(measurement.estimatedSpreadCm)}cm`
                      : ''}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* X-axis dimension label */}
        <div className="font-data mt-1 flex justify-between text-[10px] text-[var(--ink-muted)]">
          <span>0 cm</span>
          <span>{placementMode ? 'Click anywhere on grid to set coordinates' : `${Math.round(safeL / 2)} cm`}</span>
          <span>{Math.round(safeL)} cm</span>
        </div>
      </div>
    </div>
  );
}
