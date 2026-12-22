import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { Hono } from 'hono';
import { HttpError } from '../auth/middleware.js';
import type { AuthContext } from '../auth/types.js';

const BED_ID = '11111111-1111-4111-8111-111111111111';
const MISSING_BED_ID = '99999999-9999-4999-8999-999999999999';
const LOCATION_ID = '22222222-2222-4222-8222-222222222222';

const TEST_AUTH: AuthContext = {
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
};

const mockState = vi.hoisted(() => ({
  bed: {
    id: '11111111-1111-4111-8111-111111111111',
    locationId: '22222222-2222-4222-8222-222222222222',
    name: 'Raised Bed A',
    bedType: 'greenhouse',
    lengthCm: 240,
    widthCm: 120,
    heightCm: 45 as number | null,
    soilType: 'Loam + Compost' as string | null,
    sunExposure: 'partial_shade',
    notes: 'South fence' as string | null,
    updatedAt: new Date('2026-12-01T00:00:00Z'),
  },
  lastBedSetValues: null as Record<string, unknown> | null,
  accessCheckCalls: [] as Array<{ locationId: string; requiredRole: string }>,
  denyAccess: false,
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
  const { plantBeds } = await import('../db/schema.js');

  return {
    db: {
      query: {
        plantBeds: {
          findFirst: async (opts?: { where?: unknown }) => {
            const ids = extractUuids(opts?.where);
            return ids.includes(mockState.bed.id) ? { ...mockState.bed } : undefined;
          },
        },
      },
      update(table: unknown) {
        return {
          set(values: Record<string, unknown>) {
            return {
              where(whereExpr: unknown) {
                const ids = extractUuids(whereExpr);
                if (table === plantBeds && ids.includes(mockState.bed.id)) {
                  mockState.lastBedSetValues = values;
                  Object.assign(mockState.bed, values);
                  return { returning: async () => [{ ...mockState.bed }] };
                }
                return { returning: async () => [] };
              },
            };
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
    requireWebOrApiAuth: async (
      c: { set: (k: string, v: unknown) => void },
      next: () => Promise<void>,
    ) => {
      c.set('auth', TEST_AUTH);
      await next();
    },
    requireScope: () => async (_c: unknown, next: () => Promise<void>) => {
      await next();
    },
    assertLocationAccess: async (_auth: AuthContext, locationId: string, requiredRole: string) => {
      mockState.accessCheckCalls.push({ locationId, requiredRole });
      if (mockState.denyAccess) {
        throw new actual.HttpError(403, 'Insufficient role for this location');
      }
      return 'owner';
    },
  };
});

import { bedRoutes } from '../routes/beds.js';
import { updateBed } from './beds.js';

function resetFixture() {
  mockState.bed = {
    id: BED_ID,
    locationId: LOCATION_ID,
    name: 'Raised Bed A',
    bedType: 'greenhouse',
    lengthCm: 240,
    widthCm: 120,
    heightCm: 45,
    soilType: 'Loam + Compost',
    sunExposure: 'partial_shade',
    notes: 'South fence',
    updatedAt: new Date('2026-12-01T00:00:00Z'),
  };
  mockState.lastBedSetValues = null;
  mockState.accessCheckCalls = [];
  mockState.denyAccess = false;
}

describe('updateBed service and PATCH /beds/:bedId', () => {
  beforeEach(() => {
    resetFixture();
  });

  it('updateBed performs partial update, enforces editor access, and preserves omitted fields', async () => {
    const updated = await updateBed(TEST_AUTH, BED_ID, {
      name: 'Greenhouse Bed 1',
      lengthCm: 300,
      heightCm: null,
    });

    expect(mockState.accessCheckCalls).toEqual([
      { locationId: LOCATION_ID, requiredRole: 'editor' },
    ]);
    expect(mockState.lastBedSetValues).toBeTruthy();
    expect(Object.keys(mockState.lastBedSetValues!).sort()).toEqual([
      'heightCm',
      'lengthCm',
      'name',
      'updatedAt',
    ]);
    expect(updated.name).toBe('Greenhouse Bed 1');
    expect(updated.lengthCm).toBe(300);
    expect(updated.widthCm).toBe(120);
    expect(updated.heightCm).toBeNull();
    expect(updated.bedType).toBe('greenhouse');
    expect(updated.sunExposure).toBe('partial_shade');
    expect(updated.soilType).toBe('Loam + Compost');
  });

  it('updateBed rejects before writing when editor access is denied', async () => {
    mockState.denyAccess = true;

    await expect(updateBed(TEST_AUTH, BED_ID, { name: 'Blocked' })).rejects.toThrow(HttpError);
    expect(mockState.lastBedSetValues).toBeNull();
    expect(mockState.bed.name).toBe('Raised Bed A');
  });

  it('updateBed throws 404 when the bed does not exist', async () => {
    await expect(updateBed(TEST_AUTH, MISSING_BED_ID, { name: 'Ghost Bed' })).rejects.toMatchObject({
      status: 404,
      message: 'Plant bed not found',
    });
    expect(mockState.accessCheckCalls).toHaveLength(0);
  });

  it('PATCH /beds/:bedId validates partial payload and delegates to updateBed', async () => {
    const app = new Hono();
    app.route('/api/v1', bedRoutes);

    const res = await app.request(`/api/v1/beds/${BED_ID}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes: 'Drip line upgraded', widthCm: 140 }),
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as { bed: typeof mockState.bed };
    expect(body.bed.notes).toBe('Drip line upgraded');
    expect(body.bed.widthCm).toBe(140);
    expect(body.bed.bedType).toBe('greenhouse');
    expect(body.bed.sunExposure).toBe('partial_shade');
  });
});
