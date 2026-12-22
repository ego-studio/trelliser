import { z } from 'zod';

// --- Enums ---

export const unitSystemSchema = z.enum(['metric', 'imperial']);
export const memberRoleSchema = z.enum(['owner', 'editor', 'viewer']);
export const weatherSourceSchema = z.enum(['open-meteo', 'api-push', 'manual']);

export const treeTypeSchema = z.enum(['fruit', 'citrus', 'nut', 'ornamental', 'other']);
export const treeStatusSchema = z.enum(['active', 'dormant', 'diseased', 'removed']);

export const bedTypeSchema = z.enum(['raised', 'in_ground', 'container', 'greenhouse', 'trellis']);
export const sunExposureSchema = z.enum(['full_sun', 'partial_shade', 'shade']);

export const plantTypeSchema = z.enum(['vegetable', 'herb', 'berry', 'flower', 'other']);
export const plantStatusSchema = z.enum([
  'seedling',
  'growing',
  'flowering',
  'fruiting',
  'harvesting',
  'finished',
  'failed',
]);

export const careTypeSchema = z.enum([
  'watering',
  'fertilising',
  'trimming',
  'spraying',
  'mulching',
  'other',
]);
export const pruneTypeSchema = z.enum([
  'structural',
  'maintenance',
  'thinning',
  'winter',
  'summer',
  'deadwood',
]);

export const cameraAngleSchema = z.enum(['overhead', 'angled', 'closeup', 'other']);
export const calibrationConfidenceSchema = z.enum(['high', 'medium', 'low']);
export const growthStageSchema = z.enum([
  'seedling',
  'vegetative',
  'flowering',
  'fruiting',
  'mature',
  'stressed',
]);

export const apiKeyScopeSchema = z.enum(['read', 'write', 'weather:write']);

// --- Locations ---

const locationBaseSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().max(2000).optional().nullable(),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  timezone: z.string().min(1).max(64),
  elevationM: z.number().min(-500).max(9000).optional().nullable(),
  hardinessZone: z.string().max(32).optional().nullable(),
  weatherAutoSync: z.boolean(),
});

export const createLocationSchema = locationBaseSchema.extend({
  timezone: z.string().min(1).max(64).default('UTC'),
  weatherAutoSync: z.boolean().default(true),
});

export const updateLocationSchema = locationBaseSchema.partial();

export const addLocationMemberSchema = z.object({
  email: z.string().email(),
  role: memberRoleSchema.default('editor'),
});

// --- Weather ---

export const weatherDayInputSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD'),
  tempMinC: z.number().min(-90).max(70).optional().nullable(),
  tempMaxC: z.number().min(-90).max(70).optional().nullable(),
  tempMeanC: z.number().min(-90).max(70).optional().nullable(),
  rainfallMm: z.number().min(0).max(2000).optional().nullable(),
  sunshineHours: z.number().min(0).max(24).optional().nullable(),
  solarRadiationMj: z.number().min(0).max(100).optional().nullable(),
  humidityMeanPct: z.number().min(0).max(100).optional().nullable(),
  windMaxKmh: z.number().min(0).max(400).optional().nullable(),
  et0Mm: z.number().min(0).max(50).optional().nullable(),
  weatherCode: z.number().int().min(0).max(99).optional().nullable(),
  source: weatherSourceSchema.optional(),
  notes: z.string().max(1000).optional().nullable(),
});

export const weatherBatchPushSchema = z.object({
  days: z.array(weatherDayInputSchema).min(1).max(366),
  source: weatherSourceSchema.default('api-push'),
});

export const weatherSyncRequestSchema = z.object({
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  forceOverwrite: z.boolean().default(false),
});

// --- Trees ---

const treeBaseSchema = z.object({
  name: z.string().trim().min(1).max(120),
  species: z.string().max(120).optional().nullable(),
  variety: z.string().max(120).optional().nullable(),
  treeType: treeTypeSchema,
  rootstock: z.string().max(120).optional().nullable(),
  plantedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
  nurserySource: z.string().max(160).optional().nullable(),
  status: treeStatusSchema,
  locationNotes: z.string().max(500).optional().nullable(),
  notes: z.string().max(4000).optional().nullable(),
});

export const createTreeSchema = treeBaseSchema.extend({
  treeType: treeTypeSchema.default('fruit'),
  status: treeStatusSchema.default('active'),
});

export const updateTreeSchema = treeBaseSchema.partial();

// --- Plant Beds & Bed Plants ---

const bedBaseSchema = z.object({
  name: z.string().trim().min(1).max(120),
  bedType: bedTypeSchema,
  lengthCm: z.number().positive().max(10000),
  widthCm: z.number().positive().max(10000),
  heightCm: z.number().positive().max(500).optional().nullable(),
  soilType: z.string().max(120).optional().nullable(),
  sunExposure: sunExposureSchema,
  notes: z.string().max(4000).optional().nullable(),
});

export const createBedSchema = bedBaseSchema.extend({
  bedType: bedTypeSchema.default('raised'),
  sunExposure: sunExposureSchema.default('full_sun'),
});

export const updateBedSchema = bedBaseSchema.partial();

const bedPlantBaseSchema = z.object({
  name: z.string().trim().min(1).max(120),
  plantType: plantTypeSchema,
  variety: z.string().max(120).optional().nullable(),
  count: z.number().int().min(1).max(10000),
  plantedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
  expectedHarvestDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
  status: plantStatusSchema,
  posXCm: z.number().min(0).max(10000).optional().nullable(),
  posYCm: z.number().min(0).max(10000).optional().nullable(),
  footprintCm: z.number().positive().max(2000).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
});

export const createBedPlantSchema = bedPlantBaseSchema.extend({
  plantType: plantTypeSchema.default('vegetable'),
  count: z.number().int().min(1).max(10000).default(1),
  status: plantStatusSchema.default('growing'),
});

export const updateBedPlantSchema = bedPlantBaseSchema.partial();

// --- Harvests ---

export const createHarvestSchema = z.object({
  locationId: z.string().uuid().optional(),
  treeId: z.string().uuid().optional().nullable(),
  bedId: z.string().uuid().optional().nullable(),
  bedPlantId: z.string().uuid().optional().nullable(),
  harvestedAt: z.string().datetime().optional(),
  quantity: z.number().min(0).optional().nullable(),
  quantityUnit: z.string().max(32).default('count'),
  weightGrams: z.number().min(0).optional().nullable(),
  qualityRating: z.number().int().min(1).max(5).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
  photoId: z.string().uuid().optional().nullable(),
});

// --- Care Logs (Watering, Fertilising, Trimming, etc.) ---

export const createCareLogSchema = z.object({
  locationId: z.string().uuid().optional(),
  treeId: z.string().uuid().optional().nullable(),
  bedId: z.string().uuid().optional().nullable(),
  bedPlantId: z.string().uuid().optional().nullable(),
  careType: careTypeSchema,
  performedAt: z.string().datetime().optional(),
  volumeLiters: z.number().min(0).optional().nullable(),
  durationMinutes: z.number().int().min(0).optional().nullable(),
  method: z.string().max(64).optional().nullable(),
  productName: z.string().max(160).optional().nullable(),
  npkRatio: z.string().max(32).optional().nullable(),
  amountGrams: z.number().min(0).optional().nullable(),
  pruneType: pruneTypeSchema.optional().nullable(),
  canopyRemovedPct: z.number().min(0).max(100).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
  photoId: z.string().uuid().optional().nullable(),
});

// --- Vision LLM Growth Analysis ---

export const llmPlantMeasurementSchema = z.object({
  bedPlantId: z.string().uuid().optional().nullable(),
  plantName: z.string().min(1),
  estimatedHeightCm: z.number().min(0).max(1000).nullable(),
  estimatedSpreadCm: z.number().min(0).max(1000).nullable(),
  canopyAreaCm2: z.number().min(0).nullable().optional(),
  healthScore: z.number().int().min(1).max(10).nullable(),
  growthStage: growthStageSchema.nullable(),
  observations: z.string().max(1000),
});

export const llmBedGrowthOutputSchema = z.object({
  calibrationConfidence: calibrationConfidenceSchema,
  calibrationNotes: z.string().max(1000),
  overallCanopyCoveragePct: z.number().min(0).max(100),
  summaryNotes: z.string().max(2000),
  recommendedActions: z.array(z.string().max(300)).max(10).default([]),
  plants: z.array(llmPlantMeasurementSchema),
});

export const manualGrowthMeasurementSchema = z.object({
  bedPlantId: z.string().uuid(),
  photoId: z.string().uuid().optional().nullable(),
  measuredAt: z.string().datetime().optional(),
  estimatedHeightCm: z.number().min(0).max(1000).optional().nullable(),
  estimatedSpreadCm: z.number().min(0).max(1000).optional().nullable(),
  canopyAreaCm2: z.number().min(0).optional().nullable(),
  healthScore: z.number().int().min(1).max(10).optional().nullable(),
  growthStage: growthStageSchema.optional().nullable(),
  observations: z.string().max(1000).optional().nullable(),
});

// --- API Keys & Settings ---

export const createApiKeySchema = z.object({
  name: z.string().trim().min(1).max(100),
  scopes: z.array(apiKeyScopeSchema).min(1).default(['read', 'write']),
  locationIds: z.array(z.string().uuid()).optional().nullable(),
  expiresAt: z.string().datetime().optional().nullable(),
});

export const updateVisionSettingsSchema = z.object({
  baseUrl: z.string().url(),
  model: z.string().trim().min(1).max(120),
  apiKey: z.string().optional(),
});

export const updateUserPreferencesSchema = z.object({
  displayName: z.string().trim().min(1).max(120).optional(),
  unitSystem: unitSystemSchema.optional(),
});

// --- Inferred Types ---

export type MemberRole = z.infer<typeof memberRoleSchema>;
export type WeatherSource = z.infer<typeof weatherSourceSchema>;
export type TreeType = z.infer<typeof treeTypeSchema>;
export type TreeStatus = z.infer<typeof treeStatusSchema>;
export type BedType = z.infer<typeof bedTypeSchema>;
export type SunExposure = z.infer<typeof sunExposureSchema>;
export type PlantType = z.infer<typeof plantTypeSchema>;
export type PlantStatus = z.infer<typeof plantStatusSchema>;
export type CareType = z.infer<typeof careTypeSchema>;
export type PruneType = z.infer<typeof pruneTypeSchema>;
export type CameraAngle = z.infer<typeof cameraAngleSchema>;
export type ApiKeyScope = z.infer<typeof apiKeyScopeSchema>;
export type LlmBedGrowthOutput = z.infer<typeof llmBedGrowthOutputSchema>;
export type CreateLocationInput = z.infer<typeof createLocationSchema>;
export type WeatherDayInput = z.infer<typeof weatherDayInputSchema>;
export type CreateTreeInput = z.infer<typeof createTreeSchema>;
export type CreateBedInput = z.infer<typeof createBedSchema>;
export type UpdateBedInput = z.infer<typeof updateBedSchema>;
export type CreateBedPlantInput = z.infer<typeof createBedPlantSchema>;
export type UpdateBedPlantInput = z.infer<typeof updateBedPlantSchema>;
export type CreateHarvestInput = z.infer<typeof createHarvestSchema>;
export type CreateCareLogInput = z.infer<typeof createCareLogSchema>;
