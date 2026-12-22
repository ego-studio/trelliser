import { and, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import {
  addLocationMemberSchema,
  createLocationSchema,
  updateLocationSchema,
} from '@trelliser/shared';
import { db } from '../db/index.js';
import {
  bedPlants,
  careLogs,
  harvests,
  locationMembers,
  locations,
  plantBeds,
  trees,
  users,
  weatherDaily,
} from '../db/schema.js';
import {
  assertLocationAccess,
  getAccessibleLocationIds,
  HttpError,
  requireScope,
  requireWebOrApiAuth,
} from '../auth/middleware.js';
import type { AppVariables } from '../auth/types.js';
import { syncLocationWeather } from '../services/weather.js';

export const locationRoutes = new Hono<{ Variables: AppVariables }>();

locationRoutes.use('*', requireWebOrApiAuth);

locationRoutes.get('/', requireScope('read'), async (c) => {
  const auth = c.get('auth');
  const locIds = await getAccessibleLocationIds(auth);
  if (locIds.length === 0) {
    return c.json({ locations: [] });
  }

  const rows = await db
    .select({
      location: locations,
      role: locationMembers.role,
    })
    .from(locations)
    .innerJoin(
      locationMembers,
      and(
        eq(locationMembers.locationId, locations.id),
        eq(locationMembers.userId, auth.user.id),
      ),
    )
    .where(inArray(locations.id, locIds))
    .orderBy(locations.name);

  const treeCounts = await db
    .select({
      locationId: trees.locationId,
      count: sql<number>`count(*)::int`,
    })
    .from(trees)
    .where(inArray(trees.locationId, locIds))
    .groupBy(trees.locationId);

  const bedCounts = await db
    .select({
      locationId: plantBeds.locationId,
      count: sql<number>`count(*)::int`,
    })
    .from(plantBeds)
    .where(inArray(plantBeds.locationId, locIds))
    .groupBy(plantBeds.locationId);

  const yearStart = new Date(new Date().getFullYear(), 0, 1);
  const harvestRollups = await db
    .select({
      locationId: harvests.locationId,
      totalWeightGrams: sql<number>`coalesce(sum(${harvests.weightGrams}), 0)::float`,
      totalQuantity: sql<number>`coalesce(sum(${harvests.quantity}), 0)::float`,
      entries: sql<number>`count(*)::int`,
    })
    .from(harvests)
    .where(and(inArray(harvests.locationId, locIds), gte(harvests.harvestedAt, yearStart)))
    .groupBy(harvests.locationId);

  const treeMap = new Map(treeCounts.map((r) => [r.locationId, r.count]));
  const bedMap = new Map(bedCounts.map((r) => [r.locationId, r.count]));
  const harvestMap = new Map(harvestRollups.map((r) => [r.locationId, r]));

  return c.json({
    locations: rows.map(({ location, role }) => ({
      ...location,
      role,
      stats: {
        treeCount: treeMap.get(location.id) ?? 0,
        bedCount: bedMap.get(location.id) ?? 0,
        seasonHarvestWeightGrams: harvestMap.get(location.id)?.totalWeightGrams ?? 0,
        seasonHarvestQuantity: harvestMap.get(location.id)?.totalQuantity ?? 0,
        seasonHarvestEntries: harvestMap.get(location.id)?.entries ?? 0,
      },
    })),
  });
});

locationRoutes.post('/', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const body = createLocationSchema.parse(await c.req.json());

  const [created] = await db
    .insert(locations)
    .values({
      ...body,
      createdBy: auth.user.id,
    })
    .returning();

  if (!created) throw new HttpError(500, 'Failed to create location');

  await db.insert(locationMembers).values({
    locationId: created.id,
    userId: auth.user.id,
    role: 'owner',
  });

  // Kick off background Open-Meteo backfill when coordinates are provided
  if (created.weatherAutoSync && created.latitude != null && created.longitude != null) {
    void syncLocationWeather(created.id).catch((err) => {
      console.warn(`Initial weather sync failed for ${created.id}:`, err);
    });
  }

  return c.json({ location: { ...created, role: 'owner' } }, 201);
});

locationRoutes.get('/:locationId', requireScope('read'), async (c) => {
  const auth = c.get('auth');
  const locationId = c.req.param('locationId');
  const role = await assertLocationAccess(auth, locationId, 'viewer');

  const loc = await db.query.locations.findFirst({ where: eq(locations.id, locationId) });
  if (!loc) throw new HttpError(404, 'Location not found');

  const members = await db
    .select({
      userId: users.id,
      email: users.email,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      role: locationMembers.role,
    })
    .from(locationMembers)
    .innerJoin(users, eq(users.id, locationMembers.userId))
    .where(eq(locationMembers.locationId, locationId));

  return c.json({ location: { ...loc, role }, members });
});

locationRoutes.patch('/:locationId', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const locationId = c.req.param('locationId');
  await assertLocationAccess(auth, locationId, 'owner');

  const body = updateLocationSchema.parse(await c.req.json());
  const [updated] = await db
    .update(locations)
    .set({ ...body, updatedAt: new Date() })
    .where(eq(locations.id, locationId))
    .returning();

  if (!updated) throw new HttpError(404, 'Location not found');
  return c.json({ location: updated });
});

locationRoutes.delete('/:locationId', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const locationId = c.req.param('locationId');
  await assertLocationAccess(auth, locationId, 'owner');

  await db.delete(locations).where(eq(locations.id, locationId));
  return c.json({ ok: true });
});

locationRoutes.post('/:locationId/members', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const locationId = c.req.param('locationId');
  await assertLocationAccess(auth, locationId, 'owner');

  const body = addLocationMemberSchema.parse(await c.req.json());
  const targetUser = await db.query.users.findFirst({ where: eq(users.email, body.email) });
  if (!targetUser) {
    throw new HttpError(
      404,
      'User not found. They must sign in via OIDC at least once before being added.',
    );
  }

  await db
    .insert(locationMembers)
    .values({
      locationId,
      userId: targetUser.id,
      role: body.role,
    })
    .onConflictDoUpdate({
      target: [locationMembers.locationId, locationMembers.userId],
      set: { role: body.role },
    });

  return c.json({
    member: {
      userId: targetUser.id,
      email: targetUser.email,
      displayName: targetUser.displayName,
      role: body.role,
    },
  });
});

locationRoutes.delete('/:locationId/members/:userId', requireScope('write'), async (c) => {
  const auth = c.get('auth');
  const locationId = c.req.param('locationId');
  const targetUserId = c.req.param('userId');
  await assertLocationAccess(auth, locationId, 'owner');

  if (targetUserId === auth.user.id) {
    throw new HttpError(400, 'Cannot remove yourself as owner');
  }

  await db
    .delete(locationMembers)
    .where(
      and(eq(locationMembers.locationId, locationId), eq(locationMembers.userId, targetUserId)),
    );
  return c.json({ ok: true });
});

// Integration-friendly summary endpoint (Home Assistant / n8n / Dashboard)
locationRoutes.get('/:locationId/summary', requireScope('read'), async (c) => {
  const auth = c.get('auth');
  const locationId = c.req.param('locationId');
  await assertLocationAccess(auth, locationId, 'viewer');

  const loc = await db.query.locations.findFirst({ where: eq(locations.id, locationId) });
  if (!loc) throw new HttpError(404, 'Location not found');

  const sevenDaysAgo = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  const yearStart = new Date(new Date().getFullYear(), 0, 1);

  const [recentWeather, weather30, treeList, bedList, seasonHarvest, recentCare, recentHarvests] =
    await Promise.all([
      db
        .select()
        .from(weatherDaily)
        .where(and(eq(weatherDaily.locationId, locationId), gte(weatherDaily.date, sevenDaysAgo)))
        .orderBy(desc(weatherDaily.date)),
      db
        .select({
          totalRainMm: sql<number>`coalesce(sum(${weatherDaily.rainfallMm}), 0)::float`,
          totalSunHours: sql<number>`coalesce(sum(${weatherDaily.sunshineHours}), 0)::float`,
          avgTempC: sql<number>`avg(${weatherDaily.tempMeanC})::float`,
        })
        .from(weatherDaily)
        .where(and(eq(weatherDaily.locationId, locationId), gte(weatherDaily.date, thirtyDaysAgo))),
      db.select().from(trees).where(eq(trees.locationId, locationId)),
      db.select().from(plantBeds).where(eq(plantBeds.locationId, locationId)),
      db
        .select({
          weightGrams: sql<number>`coalesce(sum(${harvests.weightGrams}), 0)::float`,
          quantity: sql<number>`coalesce(sum(${harvests.quantity}), 0)::float`,
          count: sql<number>`count(*)::int`,
        })
        .from(harvests)
        .where(and(eq(harvests.locationId, locationId), gte(harvests.harvestedAt, yearStart))),
      db
        .select()
        .from(careLogs)
        .where(eq(careLogs.locationId, locationId))
        .orderBy(desc(careLogs.performedAt))
        .limit(10),
      db
        .select()
        .from(harvests)
        .where(eq(harvests.locationId, locationId))
        .orderBy(desc(harvests.harvestedAt))
        .limit(10),
    ]);

  const bedIds = bedList.map((b) => b.id);
  const activePlantCountRows =
    bedIds.length > 0
      ? await db
          .select({
            total: sql<number>`coalesce(sum(${bedPlants.count}), 0)::int`,
            entries: sql<number>`count(*)::int`,
          })
          .from(bedPlants)
          .where(inArray(bedPlants.bedId, bedIds))
      : [{ total: 0, entries: 0 }];

  const rain7dMm = recentWeather.reduce((acc, d) => acc + (d.rainfallMm ?? 0), 0);
  const sun7dHours = recentWeather.reduce((acc, d) => acc + (d.sunshineHours ?? 0), 0);
  const et07dMm = recentWeather.reduce((acc, d) => acc + (d.et0Mm ?? 0), 0);
  const latestDay = recentWeather[0] ?? null;

  return c.json({
    location: loc,
    counts: {
      trees: treeList.length,
      activeTrees: treeList.filter((t) => t.status === 'active').length,
      beds: bedList.length,
      bedPlantEntries: activePlantCountRows[0]?.entries ?? 0,
      individualPlants: activePlantCountRows[0]?.total ?? 0,
    },
    weather: {
      latestDay,
      rain7dMm: Number(rain7dMm.toFixed(2)),
      sun7dHours: Number(sun7dHours.toFixed(2)),
      et07dMm: Number(et07dMm.toFixed(2)),
      rain30dMm: Number((weather30[0]?.totalRainMm ?? 0).toFixed(2)),
      sun30dHours: Number((weather30[0]?.totalSunHours ?? 0).toFixed(2)),
      avgTemp30dC: weather30[0]?.avgTempC != null ? Number(weather30[0].avgTempC.toFixed(1)) : null,
      recentDays: recentWeather,
    },
    seasonHarvest: {
      year: yearStart.getFullYear(),
      weightGrams: seasonHarvest[0]?.weightGrams ?? 0,
      quantity: seasonHarvest[0]?.quantity ?? 0,
      entries: seasonHarvest[0]?.count ?? 0,
    },
    recentCare,
    recentHarvests,
  });
});
