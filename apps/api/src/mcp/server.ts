import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { and, asc, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  careTypeSchema,
  plantStatusSchema,
  plantTypeSchema,
  pruneTypeSchema,
} from '@trelliser/shared';
import { config } from '../config.js';
import { db } from '../db/index.js';
import {
  bedPlants,
  careLogs,
  harvests,
  locations,
  photoGrowthAnalyses,
  photos,
  plantBeds,
  plantGrowthMeasurements,
  trees,
  weatherDaily,
} from '../db/schema.js';
import {
  assertLocationAccess,
  getAccessibleLocationIds,
  requireMcpOidcAuth,
} from '../auth/middleware.js';
import type { AppVariables, AuthContext } from '../auth/types.js';
import { analyzeBedPhotoGrowth } from '../services/growth-vision.js';
import { upsertWeatherDays } from '../services/weather.js';

function createScopedMcpServer(auth: AuthContext): McpServer {
  const server = new McpServer({
    name: 'trelliser',
    version: '0.1.0',
  });

  server.resource('locations', 'trelliser://locations', async (uri) => {
    const ids = await getAccessibleLocationIds(auth);
    const rows =
      ids.length > 0 ? await db.select().from(locations).where(inArray(locations.id, ids)) : [];
    return {
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(rows, null, 2),
        },
      ],
    };
  });

  server.tool(
    'list_locations',
    'List all garden locations accessible to the authenticated user.',
    {},
    async () => {
      const ids = await getAccessibleLocationIds(auth);
      const rows =
        ids.length > 0
          ? await db
              .select()
              .from(locations)
              .where(inArray(locations.id, ids))
              .orderBy(locations.name)
          : [];
      return { content: [{ type: 'text', text: JSON.stringify(rows, null, 2) }] };
    },
  );

  server.tool(
    'get_weather_history',
    'Retrieve daily historical weather (rainfall, temperature, sunshine, ET0) for a location.',
    {
      locationId: z.string().uuid(),
      from: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
      to: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
    },
    async ({ locationId, from, to }) => {
      await assertLocationAccess(auth, locationId, 'viewer');
      const toDate = to || new Date().toISOString().slice(0, 10);
      const fromDate = from || new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
      const days = await db
        .select()
        .from(weatherDaily)
        .where(
          and(
            eq(weatherDaily.locationId, locationId),
            gte(weatherDaily.date, fromDate),
            lte(weatherDaily.date, toDate),
          ),
        )
        .orderBy(asc(weatherDaily.date));
      return { content: [{ type: 'text', text: JSON.stringify({ from: fromDate, to: toDate, days }, null, 2) }] };
    },
  );

  server.tool(
    'push_weather_reading',
    'Record or override a daily weather observation for a location.',
    {
      locationId: z.string().uuid(),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      tempMinC: z.number().optional(),
      tempMaxC: z.number().optional(),
      rainfallMm: z.number().min(0).optional(),
      sunshineHours: z.number().min(0).max(24).optional(),
      notes: z.string().optional(),
    },
    async ({ locationId, ...day }) => {
      await assertLocationAccess(auth, locationId, 'editor');
      const res = await upsertWeatherDays({
        locationId,
        days: [day],
        defaultSource: 'api-push',
        preserveLocalOverrides: false,
      });
      return { content: [{ type: 'text', text: JSON.stringify({ ok: true, ...res }) }] };
    },
  );

  server.tool(
    'list_trees',
    'List fruit and garden trees at a location.',
    { locationId: z.string().uuid() },
    async ({ locationId }) => {
      await assertLocationAccess(auth, locationId, 'viewer');
      const rows = await db
        .select()
        .from(trees)
        .where(eq(trees.locationId, locationId))
        .orderBy(trees.name);
      return { content: [{ type: 'text', text: JSON.stringify(rows, null, 2) }] };
    },
  );

  server.tool(
    'get_tree_details',
    'Get detailed info, recent harvests, watering/fertilising/trimming logs, and photos for a tree.',
    { treeId: z.string().uuid() },
    async ({ treeId }) => {
      const tree = await db.query.trees.findFirst({ where: eq(trees.id, treeId) });
      if (!tree) throw new Error('Tree not found');
      await assertLocationAccess(auth, tree.locationId, 'viewer');
      const [h, c, p] = await Promise.all([
        db
          .select()
          .from(harvests)
          .where(eq(harvests.treeId, treeId))
          .orderBy(desc(harvests.harvestedAt))
          .limit(30),
        db
          .select()
          .from(careLogs)
          .where(eq(careLogs.treeId, treeId))
          .orderBy(desc(careLogs.performedAt))
          .limit(30),
        db
          .select()
          .from(photos)
          .where(eq(photos.treeId, treeId))
          .orderBy(desc(photos.takenAt))
          .limit(20),
      ]);
      return {
        content: [{ type: 'text', text: JSON.stringify({ tree, harvests: h, careLogs: c, photos: p }, null, 2) }],
      };
    },
  );

  server.tool(
    'list_beds',
    'List plant beds and their dimensions and plants at a location.',
    { locationId: z.string().uuid() },
    async ({ locationId }) => {
      await assertLocationAccess(auth, locationId, 'viewer');
      const beds = await db
        .select()
        .from(plantBeds)
        .where(eq(plantBeds.locationId, locationId))
        .orderBy(plantBeds.name);
      const bedIds = beds.map((b) => b.id);
      const plants =
        bedIds.length > 0
          ? await db.select().from(bedPlants).where(inArray(bedPlants.bedId, bedIds))
          : [];
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              beds.map((b) => ({
                ...b,
                plants: plants.filter((p) => p.bedId === b.id),
              })),
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  server.tool(
    'get_bed_details',
    'Get detailed plant bed info, individual plants, harvests, care logs, photos, and AI growth history.',
    { bedId: z.string().uuid() },
    async ({ bedId }) => {
      const bed = await db.query.plantBeds.findFirst({ where: eq(plantBeds.id, bedId) });
      if (!bed) throw new Error('Plant bed not found');
      await assertLocationAccess(auth, bed.locationId, 'viewer');
      const [plants, h, c, analyses, measurements] = await Promise.all([
        db.select().from(bedPlants).where(eq(bedPlants.bedId, bedId)),
        db
          .select()
          .from(harvests)
          .where(eq(harvests.bedId, bedId))
          .orderBy(desc(harvests.harvestedAt))
          .limit(30),
        db
          .select()
          .from(careLogs)
          .where(eq(careLogs.bedId, bedId))
          .orderBy(desc(careLogs.performedAt))
          .limit(30),
        db
          .select()
          .from(photoGrowthAnalyses)
          .where(eq(photoGrowthAnalyses.bedId, bedId))
          .orderBy(desc(photoGrowthAnalyses.createdAt))
          .limit(10),
        db
          .select()
          .from(plantGrowthMeasurements)
          .where(eq(plantGrowthMeasurements.bedId, bedId))
          .orderBy(desc(plantGrowthMeasurements.measuredAt))
          .limit(50),
      ]);
      const plantNameById = new Map(plants.map((p) => [p.id, p.name]));
      const resolvedMeasurements = measurements.map((m) => ({
        ...m,
        plantName: (m.bedPlantId && plantNameById.get(m.bedPlantId)) || m.plantName,
      }));
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                bed,
                plants,
                harvests: h,
                careLogs: c,
                analyses,
                measurements: resolvedMeasurements,
              },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  server.tool(
    'log_harvest',
    'Log a harvest by quantity and/or weight (grams) for a fruit tree or plant bed.',
    {
      treeId: z.string().uuid().optional(),
      bedId: z.string().uuid().optional(),
      bedPlantId: z.string().uuid().optional(),
      quantity: z.number().min(0).optional(),
      quantityUnit: z.string().default('count'),
      weightGrams: z.number().min(0).optional(),
      qualityRating: z.number().int().min(1).max(5).optional(),
      notes: z.string().optional(),
    },
    async (input) => {
      let locationId: string | null = null;
      if (input.treeId) {
        const t = await db.query.trees.findFirst({ where: eq(trees.id, input.treeId) });
        if (!t) throw new Error('Tree not found');
        locationId = t.locationId;
      } else if (input.bedId) {
        const b = await db.query.plantBeds.findFirst({ where: eq(plantBeds.id, input.bedId) });
        if (!b) throw new Error('Plant bed not found');
        locationId = b.locationId;
      }
      if (!locationId) throw new Error('Must specify either treeId or bedId');
      await assertLocationAccess(auth, locationId, 'editor');

      const [created] = await db
        .insert(harvests)
        .values({
          locationId,
          treeId: input.treeId ?? null,
          bedId: input.bedId ?? null,
          bedPlantId: input.bedPlantId ?? null,
          quantity: input.quantity ?? null,
          quantityUnit: input.quantityUnit,
          weightGrams: input.weightGrams ?? null,
          qualityRating: input.qualityRating ?? null,
          notes: input.notes ?? null,
          loggedBy: auth.user.id,
        })
        .returning();

      return { content: [{ type: 'text', text: JSON.stringify(created, null, 2) }] };
    },
  );

  server.tool(
    'log_care_event',
    'Log watering, fertilising, trimming/pruning, spraying, or mulching for a tree or plant bed.',
    {
      treeId: z.string().uuid().optional(),
      bedId: z.string().uuid().optional(),
      bedPlantId: z.string().uuid().optional(),
      careType: careTypeSchema,
      volumeLiters: z.number().min(0).optional(),
      durationMinutes: z.number().int().min(0).optional(),
      productName: z.string().optional(),
      npkRatio: z.string().optional(),
      amountGrams: z.number().min(0).optional(),
      pruneType: pruneTypeSchema.optional(),
      canopyRemovedPct: z.number().min(0).max(100).optional(),
      notes: z.string().optional(),
    },
    async (input) => {
      let locationId: string | null = null;
      if (input.treeId) {
        const t = await db.query.trees.findFirst({ where: eq(trees.id, input.treeId) });
        if (!t) throw new Error('Tree not found');
        locationId = t.locationId;
      } else if (input.bedId) {
        const b = await db.query.plantBeds.findFirst({ where: eq(plantBeds.id, input.bedId) });
        if (!b) throw new Error('Plant bed not found');
        locationId = b.locationId;
      }
      if (!locationId) throw new Error('Must specify either treeId or bedId');
      await assertLocationAccess(auth, locationId, 'editor');

      const [created] = await db
        .insert(careLogs)
        .values({
          locationId,
          treeId: input.treeId ?? null,
          bedId: input.bedId ?? null,
          bedPlantId: input.bedPlantId ?? null,
          careType: input.careType,
          volumeLiters: input.volumeLiters ?? null,
          durationMinutes: input.durationMinutes ?? null,
          productName: input.productName ?? null,
          npkRatio: input.npkRatio ?? null,
          amountGrams: input.amountGrams ?? null,
          pruneType: input.pruneType ?? null,
          canopyRemovedPct: input.canopyRemovedPct ?? null,
          notes: input.notes ?? null,
          loggedBy: auth.user.id,
        })
        .returning();

      return { content: [{ type: 'text', text: JSON.stringify(created, null, 2) }] };
    },
  );

  server.tool(
    'add_bed_plant',
    'Add an individual plant or planting group to a plant bed with optional bed coordinates.',
    {
      bedId: z.string().uuid(),
      name: z.string().min(1),
      plantType: plantTypeSchema.default('vegetable'),
      variety: z.string().optional(),
      count: z.number().int().min(1).default(1),
      posXCm: z.number().min(0).optional(),
      posYCm: z.number().min(0).optional(),
      notes: z.string().optional(),
    },
    async ({ bedId, ...rest }) => {
      const bed = await db.query.plantBeds.findFirst({ where: eq(plantBeds.id, bedId) });
      if (!bed) throw new Error('Plant bed not found');
      await assertLocationAccess(auth, bed.locationId, 'editor');
      const [created] = await db
        .insert(bedPlants)
        .values({ bedId, ...rest })
        .returning();
      return { content: [{ type: 'text', text: JSON.stringify(created, null, 2) }] };
    },
  );

  server.tool(
    'update_bed_plant',
    'Update an existing plant or planting group on a plant bed (name, variety, count, status, dates, coordinates, footprint, or notes).',
    {
      bedId: z.string().uuid(),
      plantId: z.string().uuid(),
      name: z.string().trim().min(1).max(120).optional(),
      plantType: plantTypeSchema.optional(),
      variety: z.string().max(120).nullable().optional(),
      count: z.number().int().min(1).max(10000).optional(),
      plantedDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .nullable()
        .optional(),
      expectedHarvestDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .nullable()
        .optional(),
      status: plantStatusSchema.optional(),
      posXCm: z.number().min(0).max(10000).nullable().optional(),
      posYCm: z.number().min(0).max(10000).nullable().optional(),
      footprintCm: z.number().positive().max(2000).nullable().optional(),
      notes: z.string().max(2000).nullable().optional(),
    },
    async ({ bedId, plantId, ...updates }) => {
      const bed = await db.query.plantBeds.findFirst({ where: eq(plantBeds.id, bedId) });
      if (!bed) throw new Error('Plant bed not found');
      await assertLocationAccess(auth, bed.locationId, 'editor');
      const [updated] = await db
        .update(bedPlants)
        .set({ ...updates, updatedAt: new Date() })
        .where(and(eq(bedPlants.id, plantId), eq(bedPlants.bedId, bedId)))
        .returning();
      if (!updated) throw new Error('Bed plant not found');
      if (updates.name !== undefined) {
        await db
          .update(plantGrowthMeasurements)
          .set({ plantName: updated.name })
          .where(eq(plantGrowthMeasurements.bedPlantId, updated.id));
      }
      return { content: [{ type: 'text', text: JSON.stringify(updated, null, 2) }] };
    },
  );

  server.tool(
    'trigger_bed_growth_analysis',
    'Run Vision LLM plant growth estimation on a bed photo calibrated to the physical bed dimensions.',
    {
      bedId: z.string().uuid(),
      photoId: z.string().uuid(),
    },
    async ({ bedId, photoId }) => {
      const bed = await db.query.plantBeds.findFirst({ where: eq(plantBeds.id, bedId) });
      if (!bed) throw new Error('Plant bed not found');
      await assertLocationAccess(auth, bed.locationId, 'editor');
      const result = await analyzeBedPhotoGrowth({ bedId, photoId });
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    },
  );

  return server;
}

export const mcpRoutes = new Hono<{ Variables: AppVariables }>();

function protectedResourceMetadata() {
  return {
    resource: `${config.publicUrl}/mcp`,
    authorization_servers: [config.oidc.issuerUrl],
    scopes_supported: config.oidc.scopes.split(/\s+/).filter(Boolean),
    bearer_methods_supported: ['header'],
    resource_documentation: `${config.publicUrl}/api/docs`,
  };
}

// RFC 9728 OAuth Protected Resource Metadata (root and resource-suffixed paths)
mcpRoutes.get('/.well-known/oauth-protected-resource', (c) => c.json(protectedResourceMetadata()));
mcpRoutes.get('/.well-known/oauth-protected-resource/mcp', (c) =>
  c.json(protectedResourceMetadata()),
);

mcpRoutes.all('/mcp', requireMcpOidcAuth, async (c) => {
  const auth = c.get('auth');
  const server = createScopedMcpServer(auth);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  await server.connect(transport);
  const response = await transport.handleRequest(c.req.raw);
  return response;
});
