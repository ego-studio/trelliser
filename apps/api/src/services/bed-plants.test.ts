import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { Hono } from 'hono';

const BED_ID = '11111111-1111-4111-8111-111111111111';
const PLANT_A_ID = '33333333-3333-4333-8333-333333333333';
const PLANT_B_ID = '44444444-4444-4444-8444-444444444444';
const PHOTO_ID = '55555555-5555-4555-8555-555555555555';
const ANALYSIS_ID = '66666666-6666-4666-8666-666666666666';

interface MockPlantRow {
  id: string;
  bedId: string;
  name: string;
  plantType: string;
  variety: string | null;
  count: number;
  plantedDate: string | null;
  expectedHarvestDate: string | null;
  status: string;
  posXCm: number | null;
  posYCm: number | null;
  footprintCm: number | null;
  notes: string | null;
  updatedAt: Date;
}

interface MockMeasurementRow {
  id: string;
  analysisId: string | null;
  bedId: string;
  bedPlantId: string | null;
  plantName: string;
  photoId: string | null;
  measuredAt: Date;
  estimatedHeightCm: number | null;
  estimatedSpreadCm: number | null;
  canopyAreaCm2: number | null;
  healthScore: number | null;
  growthStage: string | null;
  observations: string | null;
  source: string;
}

const mockState = vi.hoisted(() => ({
  bed: {
    id: '11111111-1111-4111-8111-111111111111',
    locationId: '22222222-2222-4222-8222-222222222222',
    name: 'Raised Bed A',
    bedType: 'raised',
    lengthCm: 240,
    widthCm: 120,
    heightCm: 45 as number | null,
    soilType: 'Loam + Compost' as string | null,
    sunExposure: 'partial_shade',
    notes: 'South fence' as string | null,
  },
  photo: {
    id: '55555555-5555-4555-8555-555555555555',
    bedId: '11111111-1111-4111-8111-111111111111',
    storageKey: 'beds/photo.jpg',
    cameraAngle: 'overhead',
    takenAt: new Date('2026-12-22T06:00:00Z'),
  },
  plants: [] as MockPlantRow[],
  measurements: [] as MockMeasurementRow[],
  lastBedSetValues: null as Record<string, unknown> | null,
  lastPlantSetValues: null as Record<string, unknown> | null,
  measurementUpdateCount: 0,
  transactionCount: 0,
  llmResponseJson: {} as Record<string, unknown>,
}));

function extractUuids(node: unknown, out: string[] = []): string[] {
  if (!node || typeof node !== 'object') return out;
  const obj = node as Record<string, unknown>;
  if (typeof obj.value === 'string' && /^[0-9a-f-]{36}$/i.test(obj.value)) {
    out.push(obj.value);
  }
  if (Array.isArray(obj.queryChunks)) {
    for (const chunk of obj.queryChunks) {
      extractUuids(chunk, out);
    }
  }
  return out;
}

vi.mock('../db/index.js', async () => {
  const { bedPlants, photoGrowthAnalyses, plantBeds, plantGrowthMeasurements } = await import(
    '../db/schema.js'
  );

  const makeTx = () => ({
    update(table: unknown) {
      return {
        set(values: Record<string, unknown>) {
          return {
            where(whereExpr: unknown) {
              const ids = extractUuids(whereExpr);
              if (table === plantBeds) {
                mockState.lastBedSetValues = values;
                if (ids.includes(mockState.bed.id)) {
                  Object.assign(mockState.bed, values);
                  return { returning: async () => [{ ...mockState.bed }] };
                }
                return { returning: async () => [] };
              }
              if (table === bedPlants) {
                mockState.lastPlantSetValues = values;
                const target = mockState.plants.find(
                  (p) => ids.includes(p.id) && ids.includes(p.bedId),
                );
                if (target) {
                  Object.assign(target, values);
                }
                return {
                  returning: async () => (target ? [{ ...target }] : []),
                };
              }
              if (table === plantGrowthMeasurements) {
                mockState.measurementUpdateCount += 1;
                const plantId = ids[0];
                for (const m of mockState.measurements) {
                  if (m.bedPlantId === plantId && typeof values.plantName === 'string') {
                    m.plantName = values.plantName;
                  }
                }
                return Promise.resolve();
              }
              return { returning: async () => [] };
            },
          };
        },
      };
    },
  });

  return {
    db: {
      query: {
        plantBeds: {
          findFirst: async () => mockState.bed,
        },
        photos: {
          findFirst: async (opts?: { where?: unknown }) => {
            const ids = extractUuids(opts?.where);
            return ids.includes(mockState.photo.id) ? mockState.photo : undefined;
          },
        },
        bedPlants: {
          findMany: async () => mockState.plants.map((p) => ({ ...p })),
        },
        appSettings: {
          findFirst: async () => ({
            key: 'vision_llm_config',
            valueJson: {
              baseUrl: 'http://localhost:11434/v1',
              model: 'test-vision',
              encryptedApiKey: '',
            },
          }),
        },
      },
      transaction: async <T>(fn: (tx: ReturnType<typeof makeTx>) => Promise<T>): Promise<T> => {
        mockState.transactionCount += 1;
        return fn(makeTx());
      },
      update(table: unknown) {
        return makeTx().update(table);
      },
      insert(table: unknown) {
        return {
          values(values: Record<string, unknown>) {
            if (table === photoGrowthAnalyses) {
              return {
                returning: async () => [{ id: ANALYSIS_ID, ...values }],
              };
            }
            if (table === plantGrowthMeasurements) {
              const row: MockMeasurementRow = {
                id: `m-${mockState.measurements.length + 1}`,
                analysisId: (values.analysisId as string | null) ?? null,
                bedId: values.bedId as string,
                bedPlantId: (values.bedPlantId as string | null) ?? null,
                plantName: values.plantName as string,
                photoId: (values.photoId as string | null) ?? null,
                measuredAt: values.measuredAt as Date,
                estimatedHeightCm: (values.estimatedHeightCm as number | null) ?? null,
                estimatedSpreadCm: (values.estimatedSpreadCm as number | null) ?? null,
                canopyAreaCm2: (values.canopyAreaCm2 as number | null) ?? null,
                healthScore: (values.healthScore as number | null) ?? null,
                growthStage: (values.growthStage as string | null) ?? null,
                observations: (values.observations as string | null) ?? null,
                source: (values.source as string) ?? 'llm',
              };
              mockState.measurements.push(row);
              return {
                returning: async () => [row],
              };
            }
            return { returning: async () => [values] };
          },
        };
      },
    },
  };
});

vi.mock('../auth/middleware.js', async () => {
  const actual = await vi.importActual<typeof import('../auth/middleware.js')>(
    '../auth/middleware.js',
  );
  return {
    ...actual,
    requireWebOrApiAuth: async (c: { set: (k: string, v: unknown) => void }, next: () => Promise<void>) => {
      c.set('auth', {
        user: {
          id: '77777777-7777-4777-8777-777777777777',
          oidcSub: 'vincent',
          email: 'vincent@trelliser.local',
          displayName: 'Vincent',
          avatarUrl: null,
          unitSystem: 'metric',
        },
        authMethod: 'session',
        scopes: ['read', 'write', 'weather:write'],
        allowedLocationIds: null,
      });
      await next();
    },
    requireScope: () => async (_c: unknown, next: () => Promise<void>) => {
      await next();
    },
    assertLocationAccess: async () => 'owner',
  };
});

vi.mock('./storage.js', () => ({
  getPhotoObjectBuffer: async () => ({
    buffer: Buffer.from('fake-image'),
    contentType: 'image/jpeg',
  }),
}));

vi.mock('openai', () => ({
  default: class MockOpenAI {
    chat = {
      completions: {
        create: async () => ({
          choices: [{ message: { content: JSON.stringify(mockState.llmResponseJson) } }],
        }),
      },
    };
  },
}));

import { bedRoutes } from '../routes/beds.js';
import { resolveMeasurementPlantNames, updateBedPlant } from './bed-plants.js';
import { analyzeBedPhotoGrowth } from './growth-vision.js';

function seedFixture() {
  mockState.bed = {
    id: BED_ID,
    locationId: '22222222-2222-4222-8222-222222222222',
    name: 'Raised Bed A',
    bedType: 'greenhouse',
    lengthCm: 240,
    widthCm: 120,
    heightCm: 45,
    soilType: 'Loam + Compost',
    sunExposure: 'partial_shade',
    notes: 'South fence',
  };
  mockState.lastBedSetValues = null;
  mockState.lastPlantSetValues = null;
  mockState.measurementUpdateCount = 0;
  mockState.transactionCount = 0;
  mockState.plants = [
    {
      id: PLANT_A_ID,
      bedId: BED_ID,
      name: 'Strawberry',
      plantType: 'berry',
      variety: 'Albion',
      count: 6,
      plantedDate: '2026-10-01',
      expectedHarvestDate: '2026-12-20',
      status: 'fruiting',
      posXCm: 60,
      posYCm: 40,
      footprintCm: 35,
      notes: 'Row 1',
      updatedAt: new Date('2026-12-01T00:00:00Z'),
    },
    {
      id: PLANT_B_ID,
      bedId: BED_ID,
      name: 'Basil',
      plantType: 'herb',
      variety: 'Genovese',
      count: 3,
      plantedDate: '2026-10-10',
      expectedHarvestDate: null,
      status: 'harvesting',
      posXCm: 150,
      posYCm: 70,
      footprintCm: 25,
      notes: null,
      updatedAt: new Date('2026-12-01T00:00:00Z'),
    },
  ];
  mockState.measurements = [
    {
      id: 'm-a-1',
      analysisId: null,
      bedId: BED_ID,
      bedPlantId: PLANT_A_ID,
      plantName: 'Strawberry',
      photoId: PHOTO_ID,
      measuredAt: new Date('2026-12-15T00:00:00Z'),
      estimatedHeightCm: 16,
      estimatedSpreadCm: 28,
      canopyAreaCm2: 615,
      healthScore: 9,
      growthStage: 'fruiting',
      observations: 'Healthy',
      source: 'llm',
    },
    {
      id: 'm-b-1',
      analysisId: null,
      bedId: BED_ID,
      bedPlantId: PLANT_B_ID,
      plantName: 'Basil',
      photoId: PHOTO_ID,
      measuredAt: new Date('2026-12-15T00:00:00Z'),
      estimatedHeightCm: 22,
      estimatedSpreadCm: 20,
      canopyAreaCm2: 314,
      healthScore: 8,
      growthStage: 'vegetative',
      observations: 'Vigorous',
      source: 'llm',
    },
  ];
}

describe('bed plant partial PATCH, transactional rename sync, and canonical vision names', () => {
  beforeEach(() => {
    seedFixture();
  });

  it('partial PATCH /beds/:bedId updates specified bed fields without resetting omitted defaults', async () => {
    const app = new Hono();
    app.route('/api/v1', bedRoutes);

    const res = await app.request(`/api/v1/beds/${BED_ID}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Greenhouse Bed 1', lengthCm: 300, heightCm: null }),
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as { bed: typeof mockState.bed };

    expect(mockState.lastBedSetValues).toBeTruthy();
    expect(Object.keys(mockState.lastBedSetValues!).sort()).toEqual([
      'heightCm',
      'lengthCm',
      'name',
      'updatedAt',
    ]);
    expect(body.bed.name).toBe('Greenhouse Bed 1');
    expect(body.bed.lengthCm).toBe(300);
    expect(body.bed.widthCm).toBe(120);
    expect(body.bed.heightCm).toBeNull();
    expect(body.bed.bedType).toBe('greenhouse');
    expect(body.bed.sunExposure).toBe('partial_shade');
    expect(body.bed.soilType).toBe('Loam + Compost');
  });

  it('partial PATCH /beds/:bedId/plants/:plantId keeps omitted fields and syncs only renamed plant measurements', async () => {
    const app = new Hono();
    app.route('/api/v1', bedRoutes);

    const res = await app.request(`/api/v1/beds/${BED_ID}/plants/${PLANT_A_ID}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Strawberry B3' }),
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as { plant: MockPlantRow };

    // Only name + updatedAt should be passed to the DB update (no Zod default resets)
    expect(mockState.lastPlantSetValues).toBeTruthy();
    expect(Object.keys(mockState.lastPlantSetValues!).sort()).toEqual(['name', 'updatedAt']);

    // Existing fields on plant A remain untouched
    expect(body.plant.name).toBe('Strawberry B3');
    expect(body.plant.plantType).toBe('berry');
    expect(body.plant.count).toBe(6);
    expect(body.plant.status).toBe('fruiting');
    expect(body.plant.posXCm).toBe(60);

    // Rename sync ran in a transaction and updated only Plant A's measurements
    expect(mockState.transactionCount).toBe(1);
    expect(mockState.measurementUpdateCount).toBe(1);
    expect(mockState.measurements.find((m) => m.bedPlantId === PLANT_A_ID)?.plantName).toBe(
      'Strawberry B3',
    );
    expect(mockState.measurements.find((m) => m.bedPlantId === PLANT_B_ID)?.plantName).toBe(
      'Basil',
    );
  });

  it('updateBedPlant skips measurement sync when name is not changed', async () => {
    const updated = await updateBedPlant(BED_ID, PLANT_A_ID, { count: 8 });
    expect(updated?.count).toBe(8);
    expect(updated?.name).toBe('Strawberry');
    expect(mockState.transactionCount).toBe(1);
    expect(mockState.measurementUpdateCount).toBe(0);
  });

  it('resolveMeasurementPlantNames resolves live names by bedPlantId and keeps unlinked names', () => {
    mockState.plants[0]!.name = 'Strawberry B3';
    const resolved = resolveMeasurementPlantNames(mockState.plants, [
      ...mockState.measurements,
      {
        ...mockState.measurements[0]!,
        id: 'm-unlinked',
        bedPlantId: null,
        plantName: 'Volunteer Marigold',
      },
    ]);

    expect(resolved.find((m) => m.id === 'm-a-1')?.plantName).toBe('Strawberry B3');
    expect(resolved.find((m) => m.id === 'm-b-1')?.plantName).toBe('Basil');
    expect(resolved.find((m) => m.id === 'm-unlinked')?.plantName).toBe('Volunteer Marigold');
  });

  it('analyzeBedPhotoGrowth stores canonical plant name when LLM returns a valid bedPlantId with a different plantName', async () => {
    mockState.plants[0]!.name = 'Strawberry B3';
    mockState.measurements = [];
    mockState.llmResponseJson = {
      calibrationConfidence: 'high',
      calibrationNotes: 'Calibrated against 240x120cm raised bed frame.',
      overallCanopyCoveragePct: 48,
      summaryNotes: 'Healthy vegetative growth.',
      recommendedActions: ['Water evenly'],
      plants: [
        {
          bedPlantId: PLANT_A_ID,
          plantName: 'Strawberry',
          estimatedHeightCm: 18,
          estimatedSpreadCm: 32,
          canopyAreaCm2: 804,
          healthScore: 9,
          growthStage: 'fruiting',
          observations: 'Steady expansion.',
        },
        {
          bedPlantId: null,
          plantName: 'Unregistered Herb',
          estimatedHeightCm: 10,
          estimatedSpreadCm: 12,
          canopyAreaCm2: 113,
          healthScore: 7,
          growthStage: 'vegetative',
          observations: 'Corner sprout.',
        },
      ],
    };

    const result = await analyzeBedPhotoGrowth({ bedId: BED_ID, photoId: PHOTO_ID });

    expect(result.measurements).toHaveLength(2);
    expect(result.measurements[0]?.bedPlantId).toBe(PLANT_A_ID);
    expect(result.measurements[0]?.plantName).toBe('Strawberry B3');
    expect(result.measurements[1]?.bedPlantId).toBeNull();
    expect(result.measurements[1]?.plantName).toBe('Unregistered Herb');
  });
});
