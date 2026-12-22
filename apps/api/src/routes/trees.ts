import { desc, eq, inArray, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import {
  createCareLogSchema,
  createHarvestSchema,
  createTreeSchema,
  updateTreeSchema,
} from '@trelliser/shared';
import { db } from '../db/index.js';
import { careLogs, harvests, photos, trees } from '../db/schema.js';
import {
  assertLocationAccess,
  HttpError,
  requireScope,
  requireWebOrApiAuth,
} from '../auth/middleware.js';
import type { AppVariables } from '../auth/types.js';

export const treeRoutes = new Hono<{ Variables: AppVariables }>();

treeRoutes.use('*', requireWebOrApiAuth);

treeRoutes.get('/locations/:locationId/trees', requireScope('read'), async (c) => {
  const auth = c.get('auth');
  const locationId = c.req.param('locationId');
  await assertLocationAccess(auth, locationId, 'viewer');

  const rows = await db
    .select()
    .from(trees)
    .where(eq(trees.locationId, locationId))
    .orderBy(trees.name);

  if (rows.length === 0) return c.json({ trees: [] });

  const treeIds = rows.map((t) => t.id);

  const [yieldRows, photoRows, careRows] = await Promise.all([
    db
      .select({
        treeId: harvests.treeId,
        totalWeightGrams: sql<number>`coalesce(sum(${harvests.weightGrams}), 0)::float`,
        totalQuantity: sql<number>`coalesce(sum(${harvests.quantity}), 0)::float`,
        harvestCount: sql<number>`count(*)::int`,
        lastHarvestedAt: sql<string | null>`max(${harvests.harvestedAt})`,
      })
      .from(harvests)
      .where(inArray(harvests.treeId, treeIds))
      .groupBy(harvests.treeId),
    db
      .select({
        treeId: photos.treeId,
        photoCount: sql<number>`count(*)::int`,
      })
      .from(photos)
      .where(inArray(photos.treeId, treeIds))
      .groupBy(photos.treeId),
    db
      .select({
        treeId: careLogs.treeId,
        careType: careLogs.careType,
        lastPerformedAt: sql<string>`max(${careLogs.performedAt})`,
      })
      .from(careLogs)
      .where(inArray(careLogs.treeId, treeIds))
      .groupBy(careLogs.treeId, careLogs.careType),
  ]);

  const yieldMap = new Map(yieldRows.map((r) => [r.treeId, r]));
  const photoMap = new Map(photoRows.map((r) => [r.treeId, r.photoCount]));
  const careMap = new Map<string, Record<string, string>>();
  for (const row of careRows) {
    if (!row.treeId) continue;
    const entry = careMap.get(row.treeId) ?? {};
    entry[row.careType] = row.lastPerformedAt;
    careMap.set(row.treeId, entry);
  }

  return c.json({
    trees: rows.map((t) => ({
      ...t,
      stats: {
        totalWeightGrams: yieldMap.get(t.id)?.totalWeightGrams ?? 0,
        totalQuantity: yieldMap.get(t.id)?.totalQuantity ?? 0,
        harvestCount: yieldMap.get(t.id)?.harvestCount ?? 0,
        lastHarvestedAt: yieldMap.get(t.id)?.lastHarvestedAt ?? null,
        photoCount: photoMap.get(t.id) ?? 0,
        lastCare: careMap.get(t.id) ?? {},
      },
    })),
  });
});

treeRoutes.post('/locations/:locationId/trees', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const locationId = c.req.param('locationId');
  await assertLocationAccess(auth, locationId, 'editor');

  const body = createTreeSchema.parse(await c.req.json());
  const [created] = await db
    .insert(trees)
    .values({ ...body, locationId })
    .returning();

  return c.json({ tree: created }, 201);
});

treeRoutes.get('/trees/:treeId', requireScope('read'), async (c) => {
  const auth = c.get('auth');
  const treeId = c.req.param('treeId');

  const tree = await db.query.trees.findFirst({ where: eq(trees.id, treeId) });
  if (!tree) throw new HttpError(404, 'Tree not found');
  await assertLocationAccess(auth, tree.locationId, 'viewer');

  const [treeHarvests, treeCare, treePhotos] = await Promise.all([
    db
      .select()
      .from(harvests)
      .where(eq(harvests.treeId, treeId))
      .orderBy(desc(harvests.harvestedAt)),
    db
      .select()
      .from(careLogs)
      .where(eq(careLogs.treeId, treeId))
      .orderBy(desc(careLogs.performedAt)),
    db.select().from(photos).where(eq(photos.treeId, treeId)).orderBy(desc(photos.takenAt)),
  ]);

  const totalWeightGrams = treeHarvests.reduce((s, h) => s + (h.weightGrams ?? 0), 0);
  const totalQuantity = treeHarvests.reduce((s, h) => s + (h.quantity ?? 0), 0);

  return c.json({
    tree,
    stats: {
      totalWeightGrams,
      totalQuantity,
      harvestCount: treeHarvests.length,
      careCount: treeCare.length,
      photoCount: treePhotos.length,
    },
    harvests: treeHarvests,
    careLogs: treeCare,
    photos: treePhotos,
  });
});

treeRoutes.patch('/trees/:treeId', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const treeId = c.req.param('treeId');

  const tree = await db.query.trees.findFirst({ where: eq(trees.id, treeId) });
  if (!tree) throw new HttpError(404, 'Tree not found');
  await assertLocationAccess(auth, tree.locationId, 'editor');

  const body = updateTreeSchema.parse(await c.req.json());
  const [updated] = await db
    .update(trees)
    .set({ ...body, updatedAt: new Date() })
    .where(eq(trees.id, treeId))
    .returning();

  return c.json({ tree: updated });
});

treeRoutes.delete('/trees/:treeId', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const treeId = c.req.param('treeId');

  const tree = await db.query.trees.findFirst({ where: eq(trees.id, treeId) });
  if (!tree) throw new HttpError(404, 'Tree not found');
  await assertLocationAccess(auth, tree.locationId, 'editor');

  await db.delete(trees).where(eq(trees.id, treeId));
  return c.json({ ok: true });
});

treeRoutes.post('/trees/:treeId/harvests', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const treeId = c.req.param('treeId');

  const tree = await db.query.trees.findFirst({ where: eq(trees.id, treeId) });
  if (!tree) throw new HttpError(404, 'Tree not found');
  await assertLocationAccess(auth, tree.locationId, 'editor');

  const body = createHarvestSchema.parse(await c.req.json());
  const [created] = await db
    .insert(harvests)
    .values({
      locationId: tree.locationId,
      treeId: tree.id,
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

treeRoutes.post('/trees/:treeId/care', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const treeId = c.req.param('treeId');

  const tree = await db.query.trees.findFirst({ where: eq(trees.id, treeId) });
  if (!tree) throw new HttpError(404, 'Tree not found');
  await assertLocationAccess(auth, tree.locationId, 'editor');

  const body = createCareLogSchema.parse(await c.req.json());
  const [created] = await db
    .insert(careLogs)
    .values({
      locationId: tree.locationId,
      treeId: tree.id,
      careType: body.careType,
      performedAt: body.performedAt ? new Date(body.performedAt) : new Date(),
      volumeLiters: body.volumeLiters ?? null,
      durationMinutes: body.durationMinutes ?? null,
      method: body.method ?? null,
      productName: body.productName ?? null,
      npkRatio: body.npkRatio ?? null,
      amountGrams: body.amountGrams ?? null,
      pruneType: body.pruneType ?? null,
      canopyRemovedPct: body.canopyRemovedPct ?? null,
      notes: body.notes ?? null,
      photoId: body.photoId ?? null,
      loggedBy: auth.user.id,
    })
    .returning();

  return c.json({ careLog: created }, 201);
});
