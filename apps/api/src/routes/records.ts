import { desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { cameraAngleSchema } from '@trelliser/shared';
import { config } from '../config.js';
import { db } from '../db/index.js';
import { bedPlants, careLogs, harvests, photos, plantBeds, trees } from '../db/schema.js';
import {
  assertLocationAccess,
  HttpError,
  requireScope,
  requireWebOrApiAuth,
} from '../auth/middleware.js';
import type { AppVariables } from '../auth/types.js';
import {
  deletePhotoObjects,
  getPhotoObjectBuffer,
  getPhotoPresignedUrl,
  processAndUploadPhoto,
} from '../services/storage.js';

export const recordRoutes = new Hono<{ Variables: AppVariables }>();

recordRoutes.use('*', requireWebOrApiAuth);

// Harvest ledger across a location
recordRoutes.get('/locations/:locationId/harvests', requireScope('read'), async (c) => {
  const auth = c.get('auth');
  const locationId = c.req.param('locationId');
  await assertLocationAccess(auth, locationId, 'viewer');

  const limit = Math.min(Number(c.req.query('limit') || 100), 500);
  const rows = await db
    .select({
      harvest: harvests,
      treeName: trees.name,
      bedName: plantBeds.name,
      plantName: bedPlants.name,
    })
    .from(harvests)
    .leftJoin(trees, eq(trees.id, harvests.treeId))
    .leftJoin(plantBeds, eq(plantBeds.id, harvests.bedId))
    .leftJoin(bedPlants, eq(bedPlants.id, harvests.bedPlantId))
    .where(eq(harvests.locationId, locationId))
    .orderBy(desc(harvests.harvestedAt))
    .limit(limit);

  return c.json({
    harvests: rows.map((r) => ({
      ...r.harvest,
      treeName: r.treeName,
      bedName: r.bedName,
      plantName: r.plantName,
    })),
  });
});

recordRoutes.delete('/harvests/:harvestId', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const harvestId = c.req.param('harvestId');

  const existing = await db.query.harvests.findFirst({ where: eq(harvests.id, harvestId) });
  if (!existing) throw new HttpError(404, 'Harvest not found');
  await assertLocationAccess(auth, existing.locationId, 'editor');

  await db.delete(harvests).where(eq(harvests.id, harvestId));
  return c.json({ ok: true });
});

// Care log feed across a location
recordRoutes.get('/locations/:locationId/care', requireScope('read'), async (c) => {
  const auth = c.get('auth');
  const locationId = c.req.param('locationId');
  await assertLocationAccess(auth, locationId, 'viewer');

  const limit = Math.min(Number(c.req.query('limit') || 100), 500);
  const rows = await db
    .select({
      care: careLogs,
      treeName: trees.name,
      bedName: plantBeds.name,
      plantName: bedPlants.name,
    })
    .from(careLogs)
    .leftJoin(trees, eq(trees.id, careLogs.treeId))
    .leftJoin(plantBeds, eq(plantBeds.id, careLogs.bedId))
    .leftJoin(bedPlants, eq(bedPlants.id, careLogs.bedPlantId))
    .where(eq(careLogs.locationId, locationId))
    .orderBy(desc(careLogs.performedAt))
    .limit(limit);

  return c.json({
    careLogs: rows.map((r) => ({
      ...r.care,
      treeName: r.treeName,
      bedName: r.bedName,
      plantName: r.plantName,
    })),
  });
});

recordRoutes.delete('/care/:careId', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const careId = c.req.param('careId');

  const existing = await db.query.careLogs.findFirst({ where: eq(careLogs.id, careId) });
  if (!existing) throw new HttpError(404, 'Care log not found');
  await assertLocationAccess(auth, existing.locationId, 'editor');

  await db.delete(careLogs).where(eq(careLogs.id, careId));
  return c.json({ ok: true });
});

// Photo Upload (S3/MinIO)
recordRoutes.post('/photos', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const form = await c.req.formData();
  const file = form.get('file');
  if (!(file instanceof File)) {
    throw new HttpError(400, 'Missing image file in multipart field "file"');
  }

  const treeId = form.get('treeId')?.toString() || null;
  const bedId = form.get('bedId')?.toString() || null;
  const bedPlantId = form.get('bedPlantId')?.toString() || null;
  const caption = form.get('caption')?.toString() || null;
  const cameraAngleRaw = form.get('cameraAngle')?.toString() || 'angled';
  const cameraAngle = cameraAngleSchema.parse(cameraAngleRaw);
  const takenAtStr = form.get('takenAt')?.toString();
  const takenAtOverride = takenAtStr ? new Date(takenAtStr) : undefined;

  let locationId = form.get('locationId')?.toString() || null;
  let entityFolder = 'general';

  if (treeId) {
    const tree = await db.query.trees.findFirst({ where: eq(trees.id, treeId) });
    if (!tree) throw new HttpError(404, 'Tree not found');
    locationId = tree.locationId;
    entityFolder = `trees/${tree.id}`;
  } else if (bedId) {
    const bed = await db.query.plantBeds.findFirst({ where: eq(plantBeds.id, bedId) });
    if (!bed) throw new HttpError(404, 'Plant bed not found');
    locationId = bed.locationId;
    entityFolder = `beds/${bed.id}`;
  }

  if (!locationId) {
    throw new HttpError(400, 'Must specify treeId, bedId, or locationId');
  }
  await assertLocationAccess(auth, locationId, 'editor');

  const arrayBuffer = await file.arrayBuffer();
  const stored = await processAndUploadPhoto({
    buffer: Buffer.from(arrayBuffer),
    locationId,
    entityFolder,
    takenAtOverride,
  });

  const [created] = await db
    .insert(photos)
    .values({
      locationId,
      treeId,
      bedId,
      bedPlantId,
      storageKey: stored.storageKey,
      thumbKey: stored.thumbKey,
      mimeType: stored.mimeType,
      sizeBytes: stored.sizeBytes,
      width: stored.width,
      height: stored.height,
      cameraAngle,
      takenAt: stored.takenAt,
      caption,
      uploadedBy: auth.user.id,
    })
    .returning();

  // Set as cover photo if entity doesn't have one yet
  if (created && treeId) {
    const tree = await db.query.trees.findFirst({ where: eq(trees.id, treeId) });
    if (tree && !tree.coverPhotoId) {
      await db.update(trees).set({ coverPhotoId: created.id }).where(eq(trees.id, treeId));
    }
  } else if (created && bedId) {
    const bed = await db.query.plantBeds.findFirst({ where: eq(plantBeds.id, bedId) });
    if (bed && !bed.coverPhotoId) {
      await db.update(plantBeds).set({ coverPhotoId: created.id }).where(eq(plantBeds.id, bedId));
    }
  }

  return c.json({ photo: created }, 201);
});

recordRoutes.get('/photos/:photoId/file', requireScope('read'), async (c) => {
  const auth = c.get('auth');
  const photoId = c.req.param('photoId');
  const variant = c.req.query('variant') === 'thumb' ? 'thumb' : 'full';

  const photo = await db.query.photos.findFirst({ where: eq(photos.id, photoId) });
  if (!photo) throw new HttpError(404, 'Photo not found');
  await assertLocationAccess(auth, photo.locationId, 'viewer');

  const key = variant === 'thumb' ? photo.thumbKey : photo.storageKey;

  if (config.s3.usePresignedUrls) {
    const url = await getPhotoPresignedUrl(key);
    return c.redirect(url, 302);
  }

  const obj = await getPhotoObjectBuffer(key);
  return new Response(new Uint8Array(obj.buffer), {
    status: 200,
    headers: {
      'Content-Type': obj.contentType,
      'Cache-Control': 'private, max-age=86400',
    },
  });
});

recordRoutes.delete('/photos/:photoId', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const photoId = c.req.param('photoId');

  const photo = await db.query.photos.findFirst({ where: eq(photos.id, photoId) });
  if (!photo) throw new HttpError(404, 'Photo not found');
  await assertLocationAccess(auth, photo.locationId, 'editor');

  await db.delete(photos).where(eq(photos.id, photoId));
  await deletePhotoObjects(photo.storageKey, photo.thumbKey);
  return c.json({ ok: true });
});
