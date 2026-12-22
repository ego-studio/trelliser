import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Camera,
  Crosshair,
  Droplets,
  Pencil,
  Plus,
  Scale,
  Sparkles,
  Sprout,
  Trash2,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDimensionsCm, formatLengthCm, formatWeight } from '@trelliser/shared';
import { BedBlueprint } from '../components/BedBlueprint';
import { BedFormPanel, type BedFormPayload } from '../components/BedFormPanel';
import { QuickLogPanel, type QuickLogMode } from '../components/QuickLogPanel';
import { useAppContext } from '../context/LocationContext';
import { api, photoUrl } from '../lib/api';
import type { BedPlantItem, PlantGrowthMeasurement } from '../lib/types';

export function BedDetailPage() {
  const { bedId } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { unitSystem } = useAppContext();

  const [logMode, setLogMode] = useState<QuickLogMode | null>(null);
  const [showEditBed, setShowEditBed] = useState(false);
  const [bedFormError, setBedFormError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'plants' | 'growth' | 'harvests' | 'care'>('plants');
  const [growthMetric, setGrowthMetric] = useState<'both' | 'height' | 'spread'>('both');
  const [selectedPlantId, setSelectedPlantId] = useState<string | null>(null);
  const [plantFormMode, setPlantFormMode] = useState<
    { type: 'add' } | { type: 'edit'; plantId: string } | null
  >(null);
  const [placementTarget, setPlacementTarget] = useState<
    { kind: 'form' } | { kind: 'move'; plantId: string } | null
  >(null);

  // Add / Edit plant form state
  const [pName, setPName] = useState('');
  const [pType, setPType] = useState('vegetable');
  const [pVariety, setPVariety] = useState('');
  const [pCount, setPCount] = useState('4');
  const [pStatus, setPStatus] = useState('growing');
  const [pPlantedDate, setPPlantedDate] = useState('');
  const [pExpectedHarvestDate, setPExpectedHarvestDate] = useState('');
  const [pPosX, setPPosX] = useState('');
  const [pPosY, setPPosY] = useState('');
  const [pFootprint, setPFootprint] = useState('35');
  const [pNotes, setPNotes] = useState('');
  const [plantFormError, setPlantFormError] = useState<string | null>(null);

  // Manual growth override form
  const [mPlantId, setMPlantId] = useState('');
  const [mHeight, setMHeight] = useState('');
  const [mSpread, setMSpread] = useState('');
  const [mHealth, setMHealth] = useState('8');
  const [mObs, setMObs] = useState('');

  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['bed', bedId],
    queryFn: () => api.getBed(bedId!),
    enabled: Boolean(bedId),
  });

  const buildPlantPayload = () => ({
    name: pName.trim(),
    plantType: pType,
    variety: pVariety.trim() || null,
    count: Math.max(1, Number(pCount) || 1),
    status: pStatus,
    plantedDate: pPlantedDate || null,
    expectedHarvestDate: pExpectedHarvestDate || null,
    posXCm: pPosX.trim() !== '' ? Number(pPosX) : null,
    posYCm: pPosY.trim() !== '' ? Number(pPosY) : null,
    footprintCm: pFootprint.trim() !== '' ? Number(pFootprint) : null,
    notes: pNotes.trim() || null,
  });

  const resetPlantForm = () => {
    setPName('');
    setPType('vegetable');
    setPVariety('');
    setPCount('4');
    setPStatus('growing');
    setPPlantedDate('');
    setPExpectedHarvestDate('');
    setPPosX('');
    setPPosY('');
    setPFootprint('35');
    setPNotes('');
    setPlantFormError(null);
  };

  const openAddPlantForm = () => {
    if (plantFormMode?.type === 'add') {
      setPlantFormMode(null);
      setPlacementTarget(null);
      return;
    }
    resetPlantForm();
    setPlantFormMode({ type: 'add' });
    setPlacementTarget(null);
    setActiveTab('plants');
  };

  const openEditPlantForm = (plant: BedPlantItem) => {
    setPName(plant.name);
    setPType(plant.plantType);
    setPVariety(plant.variety ?? '');
    setPCount(String(plant.count));
    setPStatus(plant.status);
    setPPlantedDate(plant.plantedDate ?? '');
    setPExpectedHarvestDate(plant.expectedHarvestDate ?? '');
    setPPosX(plant.posXCm != null ? String(plant.posXCm) : '');
    setPPosY(plant.posYCm != null ? String(plant.posYCm) : '');
    setPFootprint(plant.footprintCm != null ? String(plant.footprintCm) : '');
    setPNotes(plant.notes ?? '');
    setPlantFormError(null);
    setSelectedPlantId(plant.id);
    setPlantFormMode({ type: 'edit', plantId: plant.id });
    setPlacementTarget(null);
    setActiveTab('plants');
  };

  const addPlantMutation = useMutation({
    mutationFn: () => {
      setPlantFormError(null);
      return api.addBedPlant(bedId!, buildPlantPayload());
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['bed', bedId] }),
        qc.invalidateQueries({ queryKey: ['beds'] }),
      ]);
      resetPlantForm();
      setPlantFormMode(null);
      setPlacementTarget(null);
    },
    onError: (err) => {
      setPlantFormError(err instanceof Error ? err.message : 'Failed to add plant');
    },
  });

  const updatePlantMutation = useMutation({
    mutationFn: (plantId: string) => {
      setPlantFormError(null);
      return api.updateBedPlant(bedId!, plantId, buildPlantPayload());
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['bed', bedId] }),
        qc.invalidateQueries({ queryKey: ['beds'] }),
      ]);
      setPlantFormMode(null);
      setPlacementTarget(null);
    },
    onError: (err) => {
      setPlantFormError(err instanceof Error ? err.message : 'Failed to update plant');
    },
  });

  const movePlantMutation = useMutation({
    mutationFn: ({ plantId, x, y }: { plantId: string; x: number; y: number }) =>
      api.updateBedPlant(bedId!, plantId, { posXCm: x, posYCm: y }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bed', bedId] }),
  });

  const deletePlantMutation = useMutation({
    mutationFn: (plantId: string) => api.deleteBedPlant(bedId!, plantId),
    onSuccess: async (_res, plantId) => {
      if (selectedPlantId === plantId) setSelectedPlantId(null);
      if (placementTarget?.kind === 'move' && placementTarget.plantId === plantId) {
        setPlacementTarget(null);
      }
      if (plantFormMode?.type === 'edit' && plantFormMode.plantId === plantId) {
        setPlantFormMode(null);
        setPlacementTarget(null);
      }
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['bed', bedId] }),
        qc.invalidateQueries({ queryKey: ['beds'] }),
      ]);
    },
  });

  const analyzePhotoMutation = useMutation({
    mutationFn: (photoId: string) => {
      setAnalyzeError(null);
      return api.analyzeBedPhoto(bedId!, photoId);
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['bed', bedId] });
      setActiveTab('growth');
    },
    onError: (err) => {
      setAnalyzeError(err instanceof Error ? err.message : 'Vision LLM analysis failed');
    },
  });

  const manualMeasureMutation = useMutation({
    mutationFn: () =>
      api.addManualGrowthMeasurement(bedId!, {
        bedPlantId: mPlantId,
        estimatedHeightCm: mHeight ? Number(mHeight) : null,
        estimatedSpreadCm: mSpread ? Number(mSpread) : null,
        healthScore: mHealth ? Number(mHealth) : null,
        observations: mObs.trim() || null,
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['bed', bedId] });
      setMHeight('');
      setMSpread('');
      setMObs('');
    },
  });

  const updateBedMutation = useMutation({
    mutationFn: (payload: BedFormPayload) => api.updateBed(bedId!, payload),
    onMutate: () => {
      setBedFormError(null);
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['bed', bedId] }),
        qc.invalidateQueries({ queryKey: ['beds'] }),
      ]);
      setShowEditBed(false);
    },
    onError: (err) => {
      setBedFormError(err instanceof Error ? err.message : 'Failed to update plant bed');
    },
  });

  const deleteBedMutation = useMutation({
    mutationFn: () => api.deleteBed(bedId!),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['beds'] });
      navigate('/beds');
    },
  });

  const plantById = useMemo(() => {
    return new Map((data?.plants ?? []).map((p) => [p.id, p]));
  }, [data?.plants]);

  const latestMeasurementByPlant = useMemo(() => {
    const map = new Map<string, PlantGrowthMeasurement>();
    for (const m of data?.measurements ?? []) {
      if (m.bedPlantId) {
        map.set(m.bedPlantId, m);
      }
    }
    return map;
  }, [data?.measurements]);

  const lengthUnit = unitSystem === 'imperial' ? 'in' : 'cm';

  // Build time-series growth chart keyed by stable plant ID and bucketed by ISO date (YYYY-MM-DD)
  const { growthChartData, measuredPlantSeries } = useMemo(() => {
    const byIsoDate = new Map<string, { measuredDate: Date; row: Record<string, string | number> }>();
    const seriesMap = new Map<
      string,
      { label: string; hasHeight: boolean; hasSpread: boolean }
    >();
    const years = new Set<number>();
    const convertLength = (cm: number) =>
      unitSystem === 'imperial' ? Number((cm / 2.54).toFixed(1)) : Number(cm.toFixed(1));

    for (const m of data?.measurements ?? []) {
      if (m.estimatedHeightCm == null && m.estimatedSpreadCm == null) continue;
      const seriesKey = m.bedPlantId ?? `unlinked:${m.plantName}`;
      const label = (m.bedPlantId && plantById.get(m.bedPlantId)?.name) || m.plantName;
      const existing = seriesMap.get(seriesKey) ?? {
        label,
        hasHeight: false,
        hasSpread: false,
      };
      existing.label = label;

      const measuredDate = new Date(m.measuredAt);
      const yyyy = measuredDate.getFullYear();
      const mm = String(measuredDate.getMonth() + 1).padStart(2, '0');
      const dd = String(measuredDate.getDate()).padStart(2, '0');
      const isoDay = `${yyyy}-${mm}-${dd}`;
      years.add(yyyy);

      const entry = byIsoDate.get(isoDay) ?? { measuredDate, row: { isoDate: isoDay } };
      if (m.estimatedHeightCm != null) {
        entry.row[`${seriesKey}::height`] = convertLength(m.estimatedHeightCm);
        existing.hasHeight = true;
      }
      if (m.estimatedSpreadCm != null) {
        entry.row[`${seriesKey}::spread`] = convertLength(m.estimatedSpreadCm);
        existing.hasSpread = true;
      }
      seriesMap.set(seriesKey, existing);
      byIsoDate.set(isoDay, entry);
    }

    const includeYear = years.size > 1;
    const rows = Array.from(byIsoDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, { measuredDate, row }]) => ({
        ...row,
        date: measuredDate.toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          ...(includeYear ? { year: 'numeric' } : {}),
        }),
      }));

    return {
      growthChartData: rows,
      measuredPlantSeries: Array.from(seriesMap.entries()).map(([key, info]) => ({
        key,
        ...info,
      })),
    };
  }, [data?.measurements, plantById, unitSystem]);

  if (isLoading) {
    return <div className="p-7 text-sm text-[var(--ink-secondary)]">Loading plant bed...</div>;
  }

  if (isError || !data) {
    return (
      <div className="p-7">
        <p className="text-sm text-[var(--danger)]">Could not load this plant bed.</p>
        <Link to="/beds" className="mt-2 inline-block text-xs font-semibold text-[var(--growth)]">
          Back to Plant Beds
        </Link>
      </div>
    );
  }

  const { bed, plants, harvests, careLogs, photos, analyses, measurements } = data;
  const latestAnalysis = analyses.find((a) => a.status === 'completed') ?? null;
  const selectedPlant = plants.find((p) => p.id === selectedPlantId) ?? null;
  const editingPlant =
    plantFormMode?.type === 'edit'
      ? (plants.find((p) => p.id === plantFormMode.plantId) ?? null)
      : null;

  const handleCoordinateClick = (x: number, y: number) => {
    if (!placementTarget) return;
    if (placementTarget.kind === 'form') {
      setPPosX(String(x));
      setPPosY(String(y));
      setPlacementTarget(null);
      return;
    }
    movePlantMutation.mutate({ plantId: placementTarget.plantId, x, y });
    if (plantFormMode?.type === 'edit' && plantFormMode.plantId === placementTarget.plantId) {
      setPPosX(String(x));
      setPPosY(String(y));
    }
    setPlacementTarget(null);
  };

  const handlePlantFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) return;
    if (plantFormMode?.type === 'edit') {
      updatePlantMutation.mutate(plantFormMode.plantId);
    } else {
      addPlantMutation.mutate();
    }
  };

  const CHART_COLORS = ['#1D6F42', '#C2522B', '#3A6EA5', '#B4690E', '#6B4E71', '#2B7A78'];

  return (
    <div className="flex flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--canvas)] px-5 py-3.5 lg:min-h-[68px] lg:px-7">
        <div className="flex items-center gap-3">
          <Link
            to="/beds"
            className="rounded border border-[var(--border)] bg-white p-1.5 text-[var(--ink-secondary)] hover:text-[var(--ink)]"
            aria-label="Back to plant beds"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-[var(--ink)]">{bed.name}</h1>
            <p className="font-data text-xs text-[var(--ink-secondary)]">
              {formatDimensionsCm(bed.lengthCm, bed.widthCm, unitSystem)}
              {bed.heightCm ? ` × ${bed.heightCm} cm` : ''} · {bed.bedType.replace('_', ' ')} ·{' '}
              {bed.sunExposure.replace('_', ' ')}
              {bed.soilType ? ` · ${bed.soilType}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = !showEditBed;
              setBedFormError(null);
              setShowEditBed(next);
              if (next) setLogMode(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-2 text-xs font-semibold ${
              showEditBed
                ? 'bg-[var(--ink)] text-white'
                : 'border border-[var(--border)] bg-white text-[var(--ink)] hover:bg-[#eef2ef]'
            }`}
          >
            <Pencil className="h-3.5 w-3.5" /> Edit Bed
          </button>
          <button
            type="button"
            onClick={() => {
              setShowEditBed(false);
              setLogMode(logMode === 'harvest' ? null : 'harvest');
            }}
            className="inline-flex items-center gap-1.5 rounded bg-[var(--harvest)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--harvest-hover)]"
          >
            <Scale className="h-3.5 w-3.5" /> Harvest
          </button>
          <button
            type="button"
            onClick={() => {
              setShowEditBed(false);
              setLogMode(logMode === 'watering' ? null : 'watering');
            }}
            className="inline-flex items-center gap-1.5 rounded bg-[var(--growth)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--growth-hover)]"
          >
            <Droplets className="h-3.5 w-3.5" /> Water
          </button>
          <button
            type="button"
            onClick={() => {
              setShowEditBed(false);
              setLogMode(logMode === 'fertilising' ? null : 'fertilising');
            }}
            className="inline-flex items-center gap-1.5 rounded border border-[var(--border)] bg-white px-3 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[#eef2ef]"
          >
            <Sprout className="h-3.5 w-3.5" /> Fertilise
          </button>
          <button
            type="button"
            onClick={() => {
              setShowEditBed(false);
              setLogMode(logMode === 'photo' ? null : 'photo');
            }}
            className="inline-flex items-center gap-1.5 rounded border border-[var(--border)] bg-white px-3 py-2 text-xs font-semibold text-[var(--ink)] hover:bg-[#eef2ef]"
          >
            <Camera className="h-3.5 w-3.5" /> Bed Photo
          </button>
        </div>
      </header>

      <div className="flex flex-col gap-5 p-5 lg:p-7">
        {showEditBed && (
          <BedFormPanel
            key={bed.id}
            initialBed={bed}
            existingPlants={plants}
            isSubmitting={updateBedMutation.isPending}
            error={bedFormError}
            onSubmit={(payload) => updateBedMutation.mutate(payload)}
            onCancel={() => {
              setShowEditBed(false);
              setBedFormError(null);
            }}
          />
        )}

        {logMode && (
          <QuickLogPanel
            mode={logMode}
            targetType="bed"
            targetId={bed.id}
            targetName={bed.name}
            locationId={bed.locationId}
            bedPlants={plants}
            onClose={() => setLogMode(null)}
          />
        )}

        {bed.notes && (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm text-[var(--ink-secondary)]">
            {bed.notes}
          </div>
        )}

        {/* Top Blueprint + Latest AI Calibration Panel */}
        <section className="grid grid-cols-1 gap-5 xl:grid-cols-[1.3fr_0.7fr]">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--divider)] pb-3">
              <h2 className="text-sm font-bold text-[var(--ink)]">
                Interactive 2D Bed Map (Scale Baseline)
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                {selectedPlant && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingPlant?.id === selectedPlant.id) {
                          setPlantFormMode(null);
                          setPlacementTarget(null);
                        } else {
                          openEditPlantForm(selectedPlant);
                        }
                      }}
                      className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold ${
                        editingPlant?.id === selectedPlant.id
                          ? 'bg-[var(--ink)] text-white'
                          : 'border border-[var(--border)] bg-white text-[var(--ink)] hover:bg-[#eef2ef]'
                      }`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit {selectedPlant.name}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPlacementTarget((curr) =>
                          curr?.kind === 'move' && curr.plantId === selectedPlant.id
                            ? null
                            : { kind: 'move', plantId: selectedPlant.id },
                        )
                      }
                      className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold ${
                        placementTarget?.kind === 'move' &&
                        placementTarget.plantId === selectedPlant.id
                          ? 'bg-[var(--growth)] text-white'
                          : 'border border-[var(--border)] bg-white text-[var(--ink)] hover:bg-[#eef2ef]'
                      }`}
                    >
                      <Crosshair className="h-3.5 w-3.5" />
                      {placementTarget?.kind === 'move' &&
                      placementTarget.plantId === selectedPlant.id
                        ? `Click grid to place ${selectedPlant.name}`
                        : `Move ${selectedPlant.name}`}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={openAddPlantForm}
                  className="inline-flex items-center gap-1 rounded bg-[var(--growth)] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[var(--growth-hover)]"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Plant
                </button>
              </div>
            </div>

            <BedBlueprint
              bedName={bed.name}
              lengthCm={bed.lengthCm}
              widthCm={bed.widthCm}
              plants={plants}
              latestMeasurements={latestMeasurementByPlant}
              selectedPlantId={selectedPlantId}
              onSelectPlant={(p: BedPlantItem) => {
                setSelectedPlantId((curr) => (curr === p.id ? null : p.id));
                setPlacementTarget((curr) =>
                  curr?.kind === 'move' && curr.plantId !== p.id ? null : curr,
                );
              }}
              onClickCoordinates={placementTarget ? handleCoordinateClick : undefined}
              placementMode={Boolean(placementTarget)}
              unitSystem={unitSystem}
            />
          </div>

          <div className="flex flex-col gap-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex items-center justify-between border-b border-[var(--divider)] pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--growth)]" />
                <h2 className="text-sm font-bold text-[var(--ink)]">Vision AI Growth Status</h2>
              </div>
              {latestAnalysis?.calibrationConfidence && (
                <span className="font-data rounded-full bg-[var(--growth-soft)] px-2.5 py-0.5 text-[11px] font-semibold uppercase text-[var(--growth)]">
                  {latestAnalysis.calibrationConfidence} confidence
                </span>
              )}
            </div>

            {latestAnalysis ? (
              <div className="flex flex-col gap-3 text-xs">
                <div className="flex items-baseline justify-between">
                  <span className="text-[var(--ink-secondary)]">Overall Canopy Coverage</span>
                  <span className="font-data text-2xl font-bold text-[var(--growth)]">
                    {latestAnalysis.overallCanopyCoveragePct != null
                      ? `${Math.round(latestAnalysis.overallCanopyCoveragePct)}%`
                      : '—'}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#e3eae5]">
                  <div
                    className="h-full bg-[var(--growth)]"
                    style={{
                      width: `${Math.min(latestAnalysis.overallCanopyCoveragePct ?? 0, 100)}%`,
                    }}
                  />
                </div>
                {latestAnalysis.calibrationNotes && (
                  <p className="leading-relaxed text-[var(--ink-secondary)]">
                    <strong className="text-[var(--ink)]">Scale calibration:</strong>{' '}
                    {latestAnalysis.calibrationNotes}
                  </p>
                )}
                {latestAnalysis.summaryNotes && (
                  <p className="leading-relaxed text-[var(--ink)]">{latestAnalysis.summaryNotes}</p>
                )}
                {latestAnalysis.recommendedActions.length > 0 && (
                  <div className="border-t border-[var(--divider)] pt-2">
                    <div className="mb-1 font-semibold text-[var(--ink)]">Recommended Actions</div>
                    <ul className="list-disc space-y-1 pl-4 text-[var(--ink-secondary)]">
                      {latestAnalysis.recommendedActions.map((act, i) => (
                        <li key={i}>{act}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="font-data mt-auto pt-2 text-[11px] text-[var(--ink-muted)]">
                  Model: {latestAnalysis.modelName} ·{' '}
                  {new Date(latestAnalysis.createdAt).toLocaleString()}
                </div>
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
                <p className="text-sm font-medium text-[var(--ink)]">No AI growth scan yet</p>
                <p className="mt-1 max-w-xs text-xs text-[var(--ink-secondary)]">
                  Upload an overhead photo of this{' '}
                  <span className="font-data">
                    {Math.round(bed.lengthCm)}×{Math.round(bed.widthCm)}cm
                  </span>{' '}
                  bed, then click Analyze Growth to measure height, spread, and canopy coverage via
                  your OpenAI-compatible Vision LLM.
                </p>
                <button
                  type="button"
                  onClick={() => setLogMode('photo')}
                  className="mt-4 inline-flex items-center gap-1.5 rounded bg-[var(--growth)] px-3.5 py-2 text-xs font-semibold text-white"
                >
                  <Camera className="h-3.5 w-3.5" /> Upload Bed Photo
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)]">
          <div className="flex flex-wrap gap-1">
            {(
              [
                ['plants', `Plants on Bed (${plants.length})`],
                ['growth', `Photos & AI Growth (${photos.length})`],
                ['harvests', `Harvests (${harvests.length})`],
                ['care', `Water & Fertilise (${careLogs.length})`],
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
              if (window.confirm(`Delete bed "${bed.name}" and all its plants and logs?`)) {
                deleteBedMutation.mutate();
              }
            }}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[var(--danger)] hover:underline"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete Bed
          </button>
        </div>

        {/* Plants Tab */}
        {activeTab === 'plants' && (
          <div className="flex flex-col gap-4">
            {plantFormMode && (
              <form
                onSubmit={handlePlantFormSubmit}
                className="panel-reveal rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[var(--ink)]">
                    {plantFormMode.type === 'edit'
                      ? `Edit ${editingPlant?.name ?? 'Plant'}`
                      : `Add Plant to ${bed.name}`}
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setPlacementTarget((curr) =>
                        curr?.kind === 'form' ? null : { kind: 'form' },
                      )
                    }
                    className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold ${
                      placementTarget?.kind === 'form'
                        ? 'bg-[var(--growth)] text-white'
                        : 'border border-[var(--border)] bg-[var(--canvas)] text-[var(--ink)]'
                    }`}
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                    {placementTarget?.kind === 'form'
                      ? 'Click blueprint above...'
                      : 'Pick X/Y on blueprint'}
                  </button>
                </div>
                {plantFormError && (
                  <div className="mb-3 rounded border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
                    {plantFormError}
                  </div>
                )}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
                    Plant Name *
                    <input
                      type="text"
                      required
                      value={pName}
                      onChange={(e) => setPName(e.target.value)}
                      placeholder="e.g. Roma Tomato"
                      className="rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
                    Type
                    <select
                      value={pType}
                      onChange={(e) => setPType(e.target.value)}
                      className="rounded border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--ink)]"
                    >
                      <option value="vegetable">Vegetable</option>
                      <option value="herb">Herb</option>
                      <option value="berry">Berry</option>
                      <option value="flower">Flower</option>
                      <option value="other">Other</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
                    Variety
                    <input
                      type="text"
                      value={pVariety}
                      onChange={(e) => setPVariety(e.target.value)}
                      placeholder="e.g. San Marzano"
                      className="rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
                    Count (number of plants)
                    <input
                      type="number"
                      min="1"
                      value={pCount}
                      onChange={(e) => setPCount(e.target.value)}
                      className="font-data rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
                    Stage / Status
                    <select
                      value={pStatus}
                      onChange={(e) => setPStatus(e.target.value)}
                      className="rounded border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--ink)]"
                    >
                      <option value="seedling">Seedling</option>
                      <option value="growing">Growing</option>
                      <option value="flowering">Flowering</option>
                      <option value="fruiting">Fruiting</option>
                      <option value="harvesting">Harvesting</option>
                      <option value="finished">Finished</option>
                      <option value="failed">Failed</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
                    Planted Date
                    <input
                      type="date"
                      value={pPlantedDate}
                      onChange={(e) => setPPlantedDate(e.target.value)}
                      className="font-data rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
                    Expected Harvest
                    <input
                      type="date"
                      value={pExpectedHarvestDate}
                      onChange={(e) => setPExpectedHarvestDate(e.target.value)}
                      className="font-data rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
                    Spread / Footprint (cm)
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={pFootprint}
                      onChange={(e) => setPFootprint(e.target.value)}
                      placeholder="35"
                      className="font-data rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
                    Bed X (cm from left)
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={pPosX}
                      onChange={(e) => setPPosX(e.target.value)}
                      placeholder="Auto"
                      className="font-data rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)]">
                    Bed Y (cm from top)
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={pPosY}
                      onChange={(e) => setPPosY(e.target.value)}
                      placeholder="Auto"
                      className="font-data rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-medium text-[var(--ink-secondary)] sm:col-span-2">
                    Notes
                    <input
                      type="text"
                      value={pNotes}
                      onChange={(e) => setPNotes(e.target.value)}
                      placeholder="Spacing, trellis support, companion plants..."
                      className="rounded border border-[var(--border)] px-3 py-2 text-sm text-[var(--ink)]"
                    />
                  </label>
                </div>
                <div className="mt-4 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPlantFormMode(null);
                      setPlacementTarget(null);
                      setPlantFormError(null);
                    }}
                    className="rounded border border-[var(--border)] px-3 py-1.5 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={addPlantMutation.isPending || updatePlantMutation.isPending}
                    className="rounded bg-[var(--growth)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--growth-hover)] disabled:opacity-50"
                  >
                    {plantFormMode.type === 'edit'
                      ? updatePlantMutation.isPending
                        ? 'Saving...'
                        : 'Save Changes'
                      : addPlantMutation.isPending
                        ? 'Adding...'
                        : 'Save Plant'}
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)]">
              {plants.length === 0 ? (
                <p className="p-8 text-center text-xs text-[var(--ink-secondary)]">
                  No plants registered in this bed yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                        <th className="px-4 py-2.5">Plant</th>
                        <th className="px-4 py-2.5 text-right">Count</th>
                        <th className="px-4 py-2.5">Coordinates</th>
                        <th className="px-4 py-2.5 text-right">Est. Height</th>
                        <th className="px-4 py-2.5 text-right">Est. Spread</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--divider)]">
                      {plants.map((p) => {
                        const m = latestMeasurementByPlant.get(p.id);
                        const isEditingRow =
                          plantFormMode?.type === 'edit' && plantFormMode.plantId === p.id;
                        return (
                          <tr
                            key={p.id}
                            className={
                              isEditingRow || selectedPlantId === p.id
                                ? 'bg-[var(--growth-soft)]/40'
                                : ''
                            }
                          >
                            <td className="px-4 py-2.5">
                              <button
                                type="button"
                                onClick={() => setSelectedPlantId(p.id)}
                                className="text-left font-semibold text-[var(--ink)] hover:text-[var(--growth)]"
                              >
                                {p.name}
                              </button>
                              <div className="text-xs text-[var(--ink-secondary)]">
                                {[
                                  p.plantType,
                                  p.variety,
                                  p.plantedDate && `Planted ${p.plantedDate}`,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                              {p.notes && (
                                <div className="mt-0.5 text-xs text-[var(--ink-muted)]">
                                  {p.notes}
                                </div>
                              )}
                            </td>
                            <td className="font-data px-4 py-2.5 text-right">{p.count}</td>
                            <td className="font-data px-4 py-2.5 text-xs text-[var(--ink-secondary)]">
                              {p.posXCm != null && p.posYCm != null
                                ? `${Math.round(p.posXCm)}, ${Math.round(p.posYCm)} cm`
                                : 'Auto'}
                            </td>
                            <td className="font-data px-4 py-2.5 text-right">
                              {m?.estimatedHeightCm != null
                                ? formatLengthCm(m.estimatedHeightCm, unitSystem)
                                : '—'}
                            </td>
                            <td className="font-data px-4 py-2.5 text-right">
                              {m?.estimatedSpreadCm != null
                                ? formatLengthCm(m.estimatedSpreadCm, unitSystem)
                                : '—'}
                            </td>
                            <td className="px-4 py-2.5">
                              <span className="rounded-full bg-[var(--canvas)] px-2 py-0.5 text-[11px] font-semibold capitalize text-[var(--ink)]">
                                {p.status}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <div className="inline-flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditPlantForm(p)}
                                  className={`rounded p-1 transition-colors ${
                                    isEditingRow
                                      ? 'bg-[var(--growth-soft)] text-[var(--growth)]'
                                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                                  }`}
                                  aria-label={`Edit ${p.name}`}
                                  title={`Edit ${p.name}`}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (window.confirm(`Remove "${p.name}" from ${bed.name}?`)) {
                                      deletePlantMutation.mutate(p.id);
                                    }
                                  }}
                                  className="rounded p-1 text-[var(--ink-muted)] hover:text-[var(--danger)]"
                                  aria-label={`Remove ${p.name}`}
                                  title={`Remove ${p.name}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Photos & Vision AI Growth Tab */}
        {activeTab === 'growth' && (
          <div className="flex flex-col gap-5">
            {analyzeError && (
              <div className="rounded border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-3 text-xs text-[var(--danger)]">
                {analyzeError} — Check your OpenAI-compatible Vision LLM endpoint under{' '}
                <Link to="/settings" className="font-semibold underline">
                  Integrations &amp; Settings
                </Link>
                .
              </div>
            )}

            {/* Growth Progression Curve */}
            {growthChartData.length > 0 && (
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--ink)]">
                      Estimated Plant Growth Progression ({lengthUnit})
                    </h3>
                    {growthMetric === 'both' && (
                      <p className="text-[11px] text-[var(--ink-muted)]">
                        Solid line: height · Dashed line: spread
                      </p>
                    )}
                  </div>
                  <div className="inline-flex rounded border border-[var(--border)] bg-[var(--canvas)] p-0.5 text-xs">
                    {(
                      [
                        ['both', 'Height & Spread'],
                        ['height', 'Height'],
                        ['spread', 'Spread'],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setGrowthMetric(mode)}
                        className={`rounded px-2.5 py-1 font-semibold transition-colors ${
                          growthMetric === mode
                            ? 'bg-white text-[var(--ink)] shadow-2xs'
                            : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={growthChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E7ECE8" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#4A5E56' }} />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#4A5E56' }}
                        unit={` ${lengthUnit}`}
                        width={52}
                      />
                      <Tooltip
                        formatter={(value) =>
                          typeof value === 'number' ? `${value} ${lengthUnit}` : value
                        }
                      />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      {measuredPlantSeries.flatMap((series, idx) => {
                        const color = CHART_COLORS[idx % CHART_COLORS.length];
                        const lines = [];
                        if (
                          (growthMetric === 'both' || growthMetric === 'height') &&
                          series.hasHeight
                        ) {
                          lines.push(
                            <Line
                              key={`${series.key}::height`}
                              type="monotone"
                              dataKey={`${series.key}::height`}
                              name={
                                growthMetric === 'both'
                                  ? `${series.label} (Height)`
                                  : series.label
                              }
                              stroke={color}
                              strokeWidth={2}
                              dot={{ r: 3.5 }}
                              connectNulls
                            />,
                          );
                        }
                        if (
                          (growthMetric === 'both' || growthMetric === 'spread') &&
                          series.hasSpread
                        ) {
                          lines.push(
                            <Line
                              key={`${series.key}::spread`}
                              type="monotone"
                              dataKey={`${series.key}::spread`}
                              name={
                                growthMetric === 'both'
                                  ? `${series.label} (Spread)`
                                  : series.label
                              }
                              stroke={color}
                              strokeWidth={2}
                              strokeDasharray={growthMetric === 'both' ? '5 4' : undefined}
                              dot={{ r: 3 }}
                              connectNulls
                            />,
                          );
                        }
                        return lines;
                      })}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Periodical Photos Grid with Vision Trigger */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {photos.map((photo) => {
                const matchingAnalysis = analyses.find(
                  (a) => a.photoId === photo.id && a.status === 'completed',
                );
                return (
                  <div
                    key={photo.id}
                    className="flex flex-col overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)]"
                  >
                    <a href={photoUrl(photo.id, 'full')} target="_blank" rel="noreferrer">
                      <img
                        src={photoUrl(photo.id, 'thumb')}
                        alt={photo.caption || bed.name}
                        className="h-48 w-full object-cover"
                      />
                    </a>
                    <div className="flex flex-1 flex-col gap-2 p-3.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-data font-semibold text-[var(--ink)]">
                          {new Date(photo.takenAt).toLocaleDateString()}
                        </span>
                        <span className="font-data rounded bg-[var(--canvas)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--ink-secondary)]">
                          {photo.cameraAngle}
                        </span>
                      </div>
                      {photo.caption && (
                        <p className="text-xs text-[var(--ink-secondary)]">{photo.caption}</p>
                      )}
                      {matchingAnalysis ? (
                        <div className="mt-1 rounded bg-[var(--growth-soft)] px-2.5 py-1.5 text-xs text-[var(--growth)]">
                          <span className="font-data font-semibold">
                            Canopy {Math.round(matchingAnalysis.overallCanopyCoveragePct ?? 0)}%
                          </span>{' '}
                          · {matchingAnalysis.calibrationConfidence} confidence
                        </div>
                      ) : null}
                      <button
                        type="button"
                        disabled={analyzePhotoMutation.isPending}
                        onClick={() => analyzePhotoMutation.mutate(photo.id)}
                        className="mt-auto inline-flex items-center justify-center gap-1.5 rounded border border-[var(--growth)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--growth)] transition-colors hover:bg-[var(--growth)] hover:text-white disabled:opacity-50"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {analyzePhotoMutation.isPending
                          ? 'Analyzing with Vision AI...'
                          : matchingAnalysis
                            ? 'Re-run Vision AI Analysis'
                            : 'Analyze Growth with Vision AI'}
                      </button>
                    </div>
                  </div>
                );
              })}
              {photos.length === 0 && (
                <div className="col-span-full rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center text-xs text-[var(--ink-secondary)]">
                  No periodical bed photos yet. Capture an overhead shot to track plant growth using
                  the bed dimensions as calibration scale.
                </div>
              )}
            </div>

            {/* Manual Measurement Fallback / Override */}
            {plants.length > 0 && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!mPlantId) return;
                  manualMeasureMutation.mutate();
                }}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5"
              >
                <h3 className="mb-3 text-sm font-bold text-[var(--ink)]">
                  Record Manual Growth Measurement
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <select
                    required
                    value={mPlantId}
                    onChange={(e) => setMPlantId(e.target.value)}
                    className="rounded border border-[var(--border)] bg-white px-3 py-2 text-xs text-[var(--ink)]"
                  >
                    <option value="">Select plant...</option>
                    {plants.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="any"
                    value={mHeight}
                    onChange={(e) => setMHeight(e.target.value)}
                    placeholder="Height (cm)"
                    className="font-data rounded border border-[var(--border)] px-3 py-2 text-xs"
                  />
                  <input
                    type="number"
                    step="any"
                    value={mSpread}
                    onChange={(e) => setMSpread(e.target.value)}
                    placeholder="Spread (cm)"
                    className="font-data rounded border border-[var(--border)] px-3 py-2 text-xs"
                  />
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={mHealth}
                    onChange={(e) => setMHealth(e.target.value)}
                    placeholder="Health (1-10)"
                    className="font-data rounded border border-[var(--border)] px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={manualMeasureMutation.isPending}
                    className="rounded bg-[var(--growth)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--growth-hover)]"
                  >
                    Save Reading
                  </button>
                </div>
                <input
                  type="text"
                  value={mObs}
                  onChange={(e) => setMObs(e.target.value)}
                  placeholder="Optional observation (leaf vigor, pest check)..."
                  className="mt-2.5 w-full rounded border border-[var(--border)] px-3 py-2 text-xs"
                />
              </form>
            )}

            {/* Measurement Ledger */}
            {measurements.length > 0 && (
              <div className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)]">
                <div className="border-b border-[var(--divider)] px-4 py-3 text-xs font-bold text-[var(--ink)]">
                  Recorded Plant Measurements ({measurements.length})
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] uppercase text-[var(--ink-muted)]">
                        <th className="px-4 py-2">Date</th>
                        <th className="px-4 py-2">Plant</th>
                        <th className="px-4 py-2 text-right">Height</th>
                        <th className="px-4 py-2 text-right">Spread</th>
                        <th className="px-4 py-2 text-right">Health</th>
                        <th className="px-4 py-2">Source</th>
                        <th className="px-4 py-2">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--divider)]">
                      {measurements
                        .slice()
                        .reverse()
                        .map((m) => (
                          <tr key={m.id}>
                            <td className="font-data px-4 py-2">
                              {new Date(m.measuredAt).toLocaleDateString()}
                            </td>
                            <td className="px-4 py-2 font-semibold text-[var(--ink)]">
                              {(m.bedPlantId && plantById.get(m.bedPlantId)?.name) || m.plantName}
                            </td>
                            <td className="font-data px-4 py-2 text-right">
                              {formatLengthCm(m.estimatedHeightCm, unitSystem)}
                            </td>
                            <td className="font-data px-4 py-2 text-right">
                              {formatLengthCm(m.estimatedSpreadCm, unitSystem)}
                            </td>
                            <td className="font-data px-4 py-2 text-right">
                              {m.healthScore != null ? `${m.healthScore}/10` : '—'}
                            </td>
                            <td className="px-4 py-2">
                              <span className="font-data rounded bg-[var(--canvas)] px-1.5 py-0.5 text-[10px] uppercase">
                                {m.source}
                              </span>
                            </td>
                            <td className="px-4 py-2 text-[var(--ink-secondary)]">
                              {m.observations || '—'}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Harvests Tab */}
        {activeTab === 'harvests' && (
          <div className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)]">
            {harvests.length === 0 ? (
              <p className="p-8 text-center text-xs text-[var(--ink-secondary)]">
                No harvests logged from {bed.name} yet.
              </p>
            ) : (
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5 text-right">Weight</th>
                    <th className="px-4 py-2.5 text-right">Quantity</th>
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
                      <td className="px-4 py-2.5 text-xs text-[var(--ink-secondary)]">
                        {h.notes || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Care Tab */}
        {activeTab === 'care' && (
          <div className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)]">
            {careLogs.length === 0 ? (
              <p className="p-8 text-center text-xs text-[var(--ink-secondary)]">
                No watering or fertilising logged for {bed.name} yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--divider)]">
                {careLogs.map((c) => (
                  <div key={c.id} className="flex items-center justify-between px-4 py-3 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[var(--water-soft)] px-2.5 py-0.5 font-semibold capitalize text-[var(--water)]">
                        {c.careType}
                      </span>
                      <span className="font-data text-[var(--ink)]">
                        {c.volumeLiters != null ? `${c.volumeLiters} L` : ''}
                        {c.productName ? ` ${c.productName}` : ''}
                        {c.npkRatio ? ` (${c.npkRatio})` : ''}
                      </span>
                      {c.notes && <span className="text-[var(--ink-secondary)]">{c.notes}</span>}
                    </div>
                    <span className="font-data text-[var(--ink-muted)]">
                      {new Date(c.performedAt).toLocaleString()}
                    </span>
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
