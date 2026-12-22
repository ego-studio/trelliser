import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import {
  createBedPlantSchema,
  createBedSchema,
  createCareLogSchema,
  createHarvestSchema,
  manualGrowthMeasurementSchema,
  updateBedPlantSchema,
  updateBedSchema,
} from '@trelliser/shared';
import { db } from '../db/index.js';
import {
  bedPlants,
  careLogs,
  harvests,
  photoGrowthAnalyses,
  photos,
  plantBeds,
  plantGrowthMeasurements,
} from '../db/schema.js';
import {
  assertLocationAccess,
  HttpError,
  requireScope,
  requireWebOrApiAuth,
} from '../auth/middleware.js';
import type { AppVariables } from '../auth/types.js';
import { analyzeBedPhotoGrowth } from '../services/growth-vision.js';

export const bedRoutes = new Hono<{ Variables: AppVariables }>();

bedRoutes.use('*', requireWebOrApiAuth);

bedRoutes.get('/locations/:locationId/beds', requireScope('read'), async (c) => {
  const auth = c.get('auth');
  const locationId = c.req.param('locationId');
  await assertLocationAccess(auth, locationId, 'viewer');

  const rows = await db
    .select()
    .from(plantBeds)
    .where(eq(plantBeds.locationId, locationId))
    .orderBy(plantBeds.name);

  if (rows.length === 0) return c.json({ beds: [] });
  const bedIds = rows.map((b) => b.id);

  const [plantsRows, harvestRows, photoRows, latestAnalyses] = await Promise.all([
    db.select().from(bedPlants).where(inArray(bedPlants.bedId, bedIds)),
    db
      .select({
        bedId: harvests.bedId,
        totalWeightGrams: sql<number>`coalesce(sum(${harvests.weightGrams}), 0)::float`,
        totalQuantity: sql<number>`coalesce(sum(${harvests.quantity}), 0)::float`,
      })
      .from(harvests)
      .where(inArray(harvests.bedId, bedIds))
      .groupBy(harvests.bedId),
    db
      .select({
        bedId: photos.bedId,
        count: sql<number>`count(*)::int`,
      })
      .from(photos)
      .where(inArray(photos.bedId, bedIds))
      .groupBy(photos.bedId),
    db
      .select()
      .from(photoGrowthAnalyses)
      .where(
        and(
          inArray(photoGrowthAnalyses.bedId, bedIds),
          eq(photoGrowthAnalyses.status, 'completed'),
        ),
      )
      .orderBy(desc(photoGrowthAnalyses.createdAt)),
  ]);

  const plantsByBed = new Map<string, Array<typeof bedPlants.$inferSelect>>();
  for (const p of plantsRows) {
    const arr = plantsByBed.get(p.bedId) ?? [];
    arr.push(p);
    plantsByBed.set(p.bedId, arr);
  }

  const harvestMap = new Map(harvestRows.map((r) => [r.bedId, r]));
  const photoMap = new Map(photoRows.map((r) => [r.bedId, r.count]));
  const latestAnalysisMap = new Map<string, typeof photoGrowthAnalyses.$inferSelect>();
  for (const a of latestAnalyses) {
    if (!latestAnalysisMap.has(a.bedId)) {
      latestAnalysisMap.set(a.bedId, a);
    }
  }

  return c.json({
    beds: rows.map((bed) => {
      const list = plantsByBed.get(bed.id) ?? [];
      const latest = latestAnalysisMap.get(bed.id) ?? null;
      return {
        ...bed,
        plants: list,
        stats: {
          plantEntries: list.length,
          totalPlantCount: list.reduce((s, p) => s + p.count, 0),
          totalWeightGrams: harvestMap.get(bed.id)?.totalWeightGrams ?? 0,
          totalQuantity: harvestMap.get(bed.id)?.totalQuantity ?? 0,
          photoCount: photoMap.get(bed.id) ?? 0,
          latestCanopyCoveragePct: latest?.overallCanopyCoveragePct ?? null,
          latestCalibrationConfidence: latest?.calibrationConfidence ?? null,
          latestAnalysisAt: latest?.createdAt ?? null,
        },
      };
    }),
  });
});

bedRoutes.post('/locations/:locationId/beds', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const locationId = c.req.param('locationId');
  await assertLocationAccess(auth, locationId, 'editor');

  const body = createBedSchema.parse(await c.req.json());
  const [created] = await db
    .insert(plantBeds)
    .values({ ...body, locationId })
    .returning();

  return c.json({ bed: created }, 201);
});

bedRoutes.get('/beds/:bedId', requireScope('read'), async (c) => {
  const auth = c.get('auth');
  const bedId = c.req.param('bedId');

  const bed = await db.query.plantBeds.findFirst({ where: eq(plantBeds.id, bedId) });
  if (!bed) throw new HttpError(404, 'Plant bed not found');
  await assertLocationAccess(auth, bed.locationId, 'viewer');

  const [plants, bedHarvests, bedCare, bedPhotos, analyses, measurements] = await Promise.all([
    db.select().from(bedPlants).where(eq(bedPlants.bedId, bedId)).orderBy(bedPlants.name),
    db
      .select()
      .from(harvests)
      .where(eq(harvests.bedId, bedId))
      .orderBy(desc(harvests.harvestedAt)),
    db
      .select()
      .from(careLogs)
      .where(eq(careLogs.bedId, bedId))
      .orderBy(desc(careLogs.performedAt)),
    db.select().from(photos).where(eq(photos.bedId, bedId)).orderBy(desc(photos.takenAt)),
    db
      .select()
      .from(photoGrowthAnalyses)
      .where(eq(photoGrowthAnalyses.bedId, bedId))
      .orderBy(desc(photoGrowthAnalyses.createdAt)),
    db
      .select()
      .from(plantGrowthMeasurements)
      .where(eq(plantGrowthMeasurements.bedId, bedId))
      .orderBy(asc(plantGrowthMeasurements.measuredAt)),
  ]);

  const plantNameById = new Map(plants.map((p) => [p.id, p.name]));
  const resolvedMeasurements = measurements.map((m) => ({
    ...m,
    plantName: (m.bedPlantId && plantNameById.get(m.bedPlantId)) || m.plantName,
  }));

  return c.json({
    bed,
    plants,
    harvests: bedHarvests,
    careLogs: bedCare,
    photos: bedPhotos,
    analyses,
    measurements: resolvedMeasurements,
  });
});

bedRoutes.patch('/beds/:bedId', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const bedId = c.req.param('bedId');

  const bed = await db.query.plantBeds.findFirst({ where: eq(plantBeds.id, bedId) });
  if (!bed) throw new HttpError(404, 'Plant bed not found');
  await assertLocationAccess(auth, bed.locationId, 'editor');

  const body = updateBedSchema.parse(await c.req.json());
  const [updated] = await db
    .update(plantBeds)
    .set({ ...body, updatedAt: new Date() })
    .where(eq(plantBeds.id, bedId))
    .returning();

  return c.json({ bed: updated });
});

bedRoutes.delete('/beds/:bedId', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const bedId = c.req.param('bedId');

  const bed = await db.query.plantBeds.findFirst({ where: eq(plantBeds.id, bedId) });
  if (!bed) throw new HttpError(404, 'Plant bed not found');
  await assertLocationAccess(auth, bed.locationId, 'editor');

  await db.delete(plantBeds).where(eq(plantBeds.id, bedId));
  return c.json({ ok: true });
});

// Individual Plants on a Bed
bedRoutes.post('/beds/:bedId/plants', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const bedId = c.req.param('bedId');

  const bed = await db.query.plantBeds.findFirst({ where: eq(plantBeds.id, bedId) });
  if (!bed) throw new HttpError(404, 'Plant bed not found');
  await assertLocationAccess(auth, bed.locationId, 'editor');

  const body = createBedPlantSchema.parse(await c.req.json());
  const [created] = await db
    .insert(bedPlants)
    .values({ ...body, bedId })
    .returning();

  return c.json({ plant: created }, 201);
});

bedRoutes.patch('/beds/:bedId/plants/:plantId', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const bedId = c.req.param('bedId');
  const plantId = c.req.param('plantId');

  const bed = await db.query.plantBeds.findFirst({ where: eq(plantBeds.id, bedId) });
  if (!bed) throw new HttpError(404, 'Plant bed not found');
  await assertLocationAccess(auth, bed.locationId, 'editor');

  const body = updateBedPlantSchema.parse(await c.req.json());
  const [updated] = await db
    .update(bedPlants)
    .set({ ...body, updatedAt: new Date() })
    .where(and(eq(bedPlants.id, plantId), eq(bedPlants.bedId, bedId)))
    .returning();

  if (!updated) throw new HttpError(404, 'Bed plant not found');

  if (body.name !== undefined) {
    await db
      .update(plantGrowthMeasurements)
      .set({ plantName: updated.name })
      .where(eq(plantGrowthMeasurements.bedPlantId, updated.id));
  }

  return c.json({ plant: updated });
});

bedRoutes.delete('/beds/:bedId/plants/:plantId', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const bedId = c.req.param('bedId');
  const plantId = c.req.param('plantId');

  const bed = await db.query.plantBeds.findFirst({ where: eq(plantBeds.id, bedId) });
  if (!bed) throw new HttpError(404, 'Plant bed not found');
  await assertLocationAccess(auth, bed.locationId, 'editor');

  await db.delete(bedPlants).where(and(eq(bedPlants.id, plantId), eq(bedPlants.bedId, bedId)));
  return c.json({ ok: true });
});

// Bed Harvests & Care
bedRoutes.post('/beds/:bedId/harvests', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const bedId = c.req.param('bedId');

  const bed = await db.query.plantBeds.findFirst({ where: eq(plantBeds.id, bedId) });
  if (!bed) throw new HttpError(404, 'Plant bed not found');
  await assertLocationAccess(auth, bed.locationId, 'editor');

  const body = createHarvestSchema.parse(await c.req.json());
  const [created] = await db
    .insert(harvests)
    .values({
      locationId: bed.locationId,
      bedId: bed.id,
      bedPlantId: body.bedPlantId ?? null,
      harvestedAt: body.harvestedAt ? new Date(body.harvestedAt) : new Date(),
      quantity: body.quantity ?? null,
      quantityUnit: body.quantityUnit,
      weightGrams: body.weightGrams ?? null,
      qualityRating: body.qualityRating ?? null,
      notes: body.notes ?? null,
      photoId: body.photoId ?? null,
      loggedBy: auth.user.id,
    })
    .returning();

  return c.json({ harvest: created }, 201);
});

bedRoutes.post('/beds/:bedId/care', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const bedId = c.req.param('bedId');

  const bed = await db.query.plantBeds.findFirst({ where: eq(plantBeds.id, bedId) });
  if (!bed) throw new HttpError(404, 'Plant bed not found');
  await assertLocationAccess(auth, bed.locationId, 'editor');

  const body = createCareLogSchema.parse(await c.req.json());
  const [created] = await db
    .insert(careLogs)
    .values({
      locationId: bed.locationId,
      bedId: bed.id,
      bedPlantId: body.bedPlantId ?? null,
      careType: body.careType,
      performedAt: body.performedAt ? new Date(body.performedAt) : new Date(),
      volumeLiters: body.volumeLiters ?? null,
      durationMinutes: body.durationMinutes ?? null,
      method: body.method ?? null,
      productName: body.productName ?? null,
      npkRatio: body.npkRatio ?? null,
      amountGrams: body.amountGrams ?? null,
      notes: body.notes ?? null,
      photoId: body.photoId ?? null,
      loggedBy: auth.user.id,
    })
    .returning();

  return c.json({ careLog: created }, 201);
});

// Vision LLM Photo Growth Analysis (Bed Size Calibrated)
bedRoutes.post('/beds/:bedId/photos/:photoId/analyze', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const bedId = c.req.param('bedId');
  const photoId = c.req.param('photoId');

  const bed = await db.query.plantBeds.findFirst({ where: eq(plantBeds.id, bedId) });
  if (!bed) throw new HttpError(404, 'Plant bed not found');
  await assertLocationAccess(auth, bed.locationId, 'editor');

  const result = await analyzeBedPhotoGrowth({ bedId, photoId });
  return c.json(result, 201);
});

// Manual Growth Measurement Entry / Override
bedRoutes.post('/beds/:bedId/growth-measurements', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const bedId = c.req.param('bedId');

  const bed = await db.query.plantBeds.findFirst({ where: eq(plantBeds.id, bedId) });
  if (!bed) throw new HttpError(404, 'Plant bed not found');
  await assertLocationAccess(auth, bed.locationId, 'editor');

  const body = manualGrowthMeasurementSchema.parse(await c.req.json());
  const plant = await db.query.bedPlants.findFirst({
    where: and(eq(bedPlants.id, body.bedPlantId), eq(bedPlants.bedId, bedId)),
  });
  if (!plant) throw new HttpError(404, 'Bed plant not found');

  const [created] = await db
    .insert(plantGrowthMeasurements)
    .values({
      bedId,
      bedPlantId: plant.id,
      plantName: plant.name,
      photoId: body.photoId ?? null,
      measuredAt: body.measuredAt ? new Date(body.measuredAt) : new Date(),
      estimatedHeightCm: body.estimatedHeightCm ?? null,
      estimatedSpreadCm: body.estimatedSpreadCm ?? null,
      canopyAreaCm2: body.canopyAreaCm2 ?? null,
      healthScore: body.healthScore ?? null,
      growthStage: body.growthStage ?? null,
      observations: body.observations ?? null,
      source: 'manual',
    })
    .returning();

  return c.json({ measurement: created }, 201);
});
