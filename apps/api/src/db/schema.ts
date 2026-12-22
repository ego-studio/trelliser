import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

// 1. Users & Auth
export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    oidcSub: text('oidc_sub').notNull(),
    email: text('email').notNull(),
    displayName: text('display_name').notNull(),
    avatarUrl: text('avatar_url'),
    unitSystem: text('unit_system').notNull().default('metric'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('users_oidc_sub_uq').on(t.oidcSub), index('users_email_idx').on(t.email)],
);

export const sessions = pgTable(
  'sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('sessions_user_id_idx').on(t.userId)],
);

export const apiKeys = pgTable(
  'api_keys',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    keyPrefix: text('key_prefix').notNull(),
    keyHash: text('key_hash').notNull(),
    scopes: jsonb('scopes').$type<string[]>().notNull().default(['read', 'write']),
    locationIds: jsonb('location_ids').$type<string[] | null>(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('api_keys_key_hash_uq').on(t.keyHash),
    index('api_keys_user_id_idx').on(t.userId),
  ],
);

// 2. Locations & Members
export const locations = pgTable('locations', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  latitude: doublePrecision('latitude'),
  longitude: doublePrecision('longitude'),
  timezone: text('timezone').notNull().default('UTC'),
  elevationM: doublePrecision('elevation_m'),
  hardinessZone: text('hardiness_zone'),
  weatherAutoSync: boolean('weather_auto_sync').notNull().default(true),
  createdBy: uuid('created_by')
    .notNull()
    .references(() => users.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const locationMembers = pgTable(
  'location_members',
  {
    locationId: uuid('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').notNull().default('owner'), // owner | editor | viewer
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.locationId, t.userId] }),
    index('location_members_user_idx').on(t.userId),
  ],
);

// 3. Daily Weather History
export const weatherDaily = pgTable(
  'weather_daily',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    locationId: uuid('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'cascade' }),
    date: date('date', { mode: 'string' }).notNull(),
    tempMinC: doublePrecision('temp_min_c'),
    tempMaxC: doublePrecision('temp_max_c'),
    tempMeanC: doublePrecision('temp_mean_c'),
    rainfallMm: doublePrecision('rainfall_mm'),
    sunshineHours: doublePrecision('sunshine_hours'),
    solarRadiationMj: doublePrecision('solar_radiation_mj'),
    humidityMeanPct: doublePrecision('humidity_mean_pct'),
    windMaxKmh: doublePrecision('wind_max_kmh'),
    et0Mm: doublePrecision('et0_mm'),
    weatherCode: integer('weather_code'),
    source: text('source').notNull().default('open-meteo'), // open-meteo | api-push | manual
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('weather_daily_loc_date_uq').on(t.locationId, t.date),
    index('weather_daily_date_idx').on(t.date),
  ],
);

// 4. Fruit Trees
export const trees = pgTable(
  'trees',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    locationId: uuid('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    species: text('species'),
    variety: text('variety'),
    treeType: text('tree_type').notNull().default('fruit'),
    rootstock: text('rootstock'),
    plantedDate: date('planted_date', { mode: 'string' }),
    nurserySource: text('nursery_source'),
    status: text('status').notNull().default('active'),
    locationNotes: text('location_notes'),
    notes: text('notes'),
    coverPhotoId: uuid('cover_photo_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('trees_location_idx').on(t.locationId)],
);

// 5. Plant Beds & Individual Plants on Bed
export const plantBeds = pgTable(
  'plant_beds',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    locationId: uuid('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    bedType: text('bed_type').notNull().default('raised'),
    lengthCm: doublePrecision('length_cm').notNull(),
    widthCm: doublePrecision('width_cm').notNull(),
    heightCm: doublePrecision('height_cm'),
    soilType: text('soil_type'),
    sunExposure: text('sun_exposure').notNull().default('full_sun'),
    notes: text('notes'),
    coverPhotoId: uuid('cover_photo_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('plant_beds_location_idx').on(t.locationId)],
);

export const bedPlants = pgTable(
  'bed_plants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bedId: uuid('bed_id')
      .notNull()
      .references(() => plantBeds.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    plantType: text('plant_type').notNull().default('vegetable'),
    variety: text('variety'),
    count: integer('count').notNull().default(1),
    plantedDate: date('planted_date', { mode: 'string' }),
    expectedHarvestDate: date('expected_harvest_date', { mode: 'string' }),
    status: text('status').notNull().default('growing'),
    posXCm: doublePrecision('pos_x_cm'),
    posYCm: doublePrecision('pos_y_cm'),
    footprintCm: doublePrecision('footprint_cm'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('bed_plants_bed_idx').on(t.bedId)],
);

// 6. Periodical Photos (S3/MinIO)
export const photos = pgTable(
  'photos',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    locationId: uuid('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'cascade' }),
    treeId: uuid('tree_id').references(() => trees.id, { onDelete: 'cascade' }),
    bedId: uuid('bed_id').references(() => plantBeds.id, { onDelete: 'cascade' }),
    bedPlantId: uuid('bed_plant_id').references(() => bedPlants.id, { onDelete: 'set null' }),
    storageKey: text('storage_key').notNull(),
    thumbKey: text('thumb_key').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    width: integer('width'),
    height: integer('height'),
    cameraAngle: text('camera_angle').notNull().default('angled'),
    takenAt: timestamp('taken_at', { withTimezone: true }).defaultNow().notNull(),
    caption: text('caption'),
    uploadedBy: uuid('uploaded_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('photos_location_idx').on(t.locationId),
    index('photos_tree_taken_idx').on(t.treeId, t.takenAt),
    index('photos_bed_taken_idx').on(t.bedId, t.takenAt),
  ],
);

// 7. Harvests (Trees & Plant Beds)
export const harvests = pgTable(
  'harvests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    locationId: uuid('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'cascade' }),
    treeId: uuid('tree_id').references(() => trees.id, { onDelete: 'cascade' }),
    bedId: uuid('bed_id').references(() => plantBeds.id, { onDelete: 'cascade' }),
    bedPlantId: uuid('bed_plant_id').references(() => bedPlants.id, { onDelete: 'set null' }),
    harvestedAt: timestamp('harvested_at', { withTimezone: true }).defaultNow().notNull(),
    quantity: doublePrecision('quantity'),
    quantityUnit: text('quantity_unit').notNull().default('count'),
    weightGrams: doublePrecision('weight_grams'),
    qualityRating: integer('quality_rating'),
    notes: text('notes'),
    photoId: uuid('photo_id').references(() => photos.id, { onDelete: 'set null' }),
    loggedBy: uuid('logged_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('harvests_location_at_idx').on(t.locationId, t.harvestedAt),
    index('harvests_tree_at_idx').on(t.treeId, t.harvestedAt),
    index('harvests_bed_at_idx').on(t.bedId, t.harvestedAt),
  ],
);

// 8. Care Logs (Watering, Fertilising, Trimming, etc.)
export const careLogs = pgTable(
  'care_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    locationId: uuid('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'cascade' }),
    treeId: uuid('tree_id').references(() => trees.id, { onDelete: 'cascade' }),
    bedId: uuid('bed_id').references(() => plantBeds.id, { onDelete: 'cascade' }),
    bedPlantId: uuid('bed_plant_id').references(() => bedPlants.id, { onDelete: 'set null' }),
    careType: text('care_type').notNull(), // watering | fertilising | trimming | spraying | mulching | other
    performedAt: timestamp('performed_at', { withTimezone: true }).defaultNow().notNull(),
    volumeLiters: doublePrecision('volume_liters'),
    durationMinutes: integer('duration_minutes'),
    method: text('method'),
    productName: text('product_name'),
    npkRatio: text('npk_ratio'),
    amountGrams: doublePrecision('amount_grams'),
    pruneType: text('prune_type'),
    canopyRemovedPct: doublePrecision('canopy_removed_pct'),
    notes: text('notes'),
    photoId: uuid('photo_id').references(() => photos.id, { onDelete: 'set null' }),
    loggedBy: uuid('logged_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('care_logs_location_at_idx').on(t.locationId, t.performedAt),
    index('care_logs_tree_at_idx').on(t.treeId, t.performedAt),
    index('care_logs_bed_at_idx').on(t.bedId, t.performedAt),
  ],
);

// 9. Vision LLM Growth Analyses & Measurements
export const photoGrowthAnalyses = pgTable(
  'photo_growth_analyses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    photoId: uuid('photo_id')
      .notNull()
      .references(() => photos.id, { onDelete: 'cascade' }),
    previousPhotoId: uuid('previous_photo_id').references(() => photos.id, {
      onDelete: 'set null',
    }),
    bedId: uuid('bed_id')
      .notNull()
      .references(() => plantBeds.id, { onDelete: 'cascade' }),
    modelName: text('model_name').notNull(),
    status: text('status').notNull().default('completed'), // pending | completed | failed
    calibrationConfidence: text('calibration_confidence'),
    calibrationNotes: text('calibration_notes'),
    overallCanopyCoveragePct: doublePrecision('overall_canopy_coverage_pct'),
    summaryNotes: text('summary_notes'),
    recommendedActions: jsonb('recommended_actions').$type<string[]>().notNull().default([]),
    rawResponse: jsonb('raw_response'),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('photo_growth_analyses_bed_idx').on(t.bedId, t.createdAt),
    index('photo_growth_analyses_photo_idx').on(t.photoId),
  ],
);

export const plantGrowthMeasurements = pgTable(
  'plant_growth_measurements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    analysisId: uuid('analysis_id').references(() => photoGrowthAnalyses.id, {
      onDelete: 'cascade',
    }),
    bedId: uuid('bed_id')
      .notNull()
      .references(() => plantBeds.id, { onDelete: 'cascade' }),
    bedPlantId: uuid('bed_plant_id').references(() => bedPlants.id, { onDelete: 'cascade' }),
    plantName: text('plant_name').notNull(),
    photoId: uuid('photo_id').references(() => photos.id, { onDelete: 'set null' }),
    measuredAt: timestamp('measured_at', { withTimezone: true }).defaultNow().notNull(),
    estimatedHeightCm: doublePrecision('estimated_height_cm'),
    estimatedSpreadCm: doublePrecision('estimated_spread_cm'),
    canopyAreaCm2: doublePrecision('canopy_area_cm2'),
    healthScore: integer('health_score'),
    growthStage: text('growth_stage'),
    observations: text('observations'),
    source: text('source').notNull().default('llm'), // llm | manual
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('plant_growth_bed_measured_idx').on(t.bedId, t.measuredAt),
    index('plant_growth_plant_measured_idx').on(t.bedPlantId, t.measuredAt),
  ],
);

// 10. Runtime Settings
export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  valueJson: jsonb('value_json').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});
