CREATE TABLE "api_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"key_prefix" text NOT NULL,
	"key_hash" text NOT NULL,
	"scopes" jsonb DEFAULT '["read","write"]'::jsonb NOT NULL,
	"location_ids" jsonb,
	"last_used_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value_json" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bed_plants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bed_id" uuid NOT NULL,
	"name" text NOT NULL,
	"plant_type" text DEFAULT 'vegetable' NOT NULL,
	"variety" text,
	"count" integer DEFAULT 1 NOT NULL,
	"planted_date" date,
	"expected_harvest_date" date,
	"status" text DEFAULT 'growing' NOT NULL,
	"pos_x_cm" double precision,
	"pos_y_cm" double precision,
	"footprint_cm" double precision,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "care_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"location_id" uuid NOT NULL,
	"tree_id" uuid,
	"bed_id" uuid,
	"bed_plant_id" uuid,
	"care_type" text NOT NULL,
	"performed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"volume_liters" double precision,
	"duration_minutes" integer,
	"method" text,
	"product_name" text,
	"npk_ratio" text,
	"amount_grams" double precision,
	"prune_type" text,
	"canopy_removed_pct" double precision,
	"notes" text,
	"photo_id" uuid,
	"logged_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "harvests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"location_id" uuid NOT NULL,
	"tree_id" uuid,
	"bed_id" uuid,
	"bed_plant_id" uuid,
	"harvested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"quantity" double precision,
	"quantity_unit" text DEFAULT 'count' NOT NULL,
	"weight_grams" double precision,
	"quality_rating" integer,
	"notes" text,
	"photo_id" uuid,
	"logged_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "location_members" (
	"location_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" text DEFAULT 'owner' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "location_members_location_id_user_id_pk" PRIMARY KEY("location_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "locations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"latitude" double precision,
	"longitude" double precision,
	"timezone" text DEFAULT 'UTC' NOT NULL,
	"elevation_m" double precision,
	"hardiness_zone" text,
	"weather_auto_sync" boolean DEFAULT true NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "photo_growth_analyses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"photo_id" uuid NOT NULL,
	"previous_photo_id" uuid,
	"bed_id" uuid NOT NULL,
	"model_name" text NOT NULL,
	"status" text DEFAULT 'completed' NOT NULL,
	"calibration_confidence" text,
	"calibration_notes" text,
	"overall_canopy_coverage_pct" double precision,
	"summary_notes" text,
	"recommended_actions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"raw_response" jsonb,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"location_id" uuid NOT NULL,
	"tree_id" uuid,
	"bed_id" uuid,
	"bed_plant_id" uuid,
	"storage_key" text NOT NULL,
	"thumb_key" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"width" integer,
	"height" integer,
	"camera_angle" text DEFAULT 'angled' NOT NULL,
	"taken_at" timestamp with time zone DEFAULT now() NOT NULL,
	"caption" text,
	"uploaded_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plant_beds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"location_id" uuid NOT NULL,
	"name" text NOT NULL,
	"bed_type" text DEFAULT 'raised' NOT NULL,
	"length_cm" double precision NOT NULL,
	"width_cm" double precision NOT NULL,
	"height_cm" double precision,
	"soil_type" text,
	"sun_exposure" text DEFAULT 'full_sun' NOT NULL,
	"notes" text,
	"cover_photo_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plant_growth_measurements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"analysis_id" uuid,
	"bed_id" uuid NOT NULL,
	"bed_plant_id" uuid,
	"plant_name" text NOT NULL,
	"photo_id" uuid,
	"measured_at" timestamp with time zone DEFAULT now() NOT NULL,
	"estimated_height_cm" double precision,
	"estimated_spread_cm" double precision,
	"canopy_area_cm2" double precision,
	"health_score" integer,
	"growth_stage" text,
	"observations" text,
	"source" text DEFAULT 'llm' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trees" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"location_id" uuid NOT NULL,
	"name" text NOT NULL,
	"species" text,
	"variety" text,
	"tree_type" text DEFAULT 'fruit' NOT NULL,
	"rootstock" text,
	"planted_date" date,
	"nursery_source" text,
	"status" text DEFAULT 'active' NOT NULL,
	"location_notes" text,
	"notes" text,
	"cover_photo_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"oidc_sub" text NOT NULL,
	"email" text NOT NULL,
	"display_name" text NOT NULL,
	"avatar_url" text,
	"unit_system" text DEFAULT 'metric' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "weather_daily" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"location_id" uuid NOT NULL,
	"date" date NOT NULL,
	"temp_min_c" double precision,
	"temp_max_c" double precision,
	"temp_mean_c" double precision,
	"rainfall_mm" double precision,
	"sunshine_hours" double precision,
	"solar_radiation_mj" double precision,
	"humidity_mean_pct" double precision,
	"wind_max_kmh" double precision,
	"et0_mm" double precision,
	"weather_code" integer,
	"source" text DEFAULT 'open-meteo' NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bed_plants" ADD CONSTRAINT "bed_plants_bed_id_plant_beds_id_fk" FOREIGN KEY ("bed_id") REFERENCES "public"."plant_beds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "care_logs" ADD CONSTRAINT "care_logs_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "care_logs" ADD CONSTRAINT "care_logs_tree_id_trees_id_fk" FOREIGN KEY ("tree_id") REFERENCES "public"."trees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "care_logs" ADD CONSTRAINT "care_logs_bed_id_plant_beds_id_fk" FOREIGN KEY ("bed_id") REFERENCES "public"."plant_beds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "care_logs" ADD CONSTRAINT "care_logs_bed_plant_id_bed_plants_id_fk" FOREIGN KEY ("bed_plant_id") REFERENCES "public"."bed_plants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "care_logs" ADD CONSTRAINT "care_logs_photo_id_photos_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."photos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "care_logs" ADD CONSTRAINT "care_logs_logged_by_users_id_fk" FOREIGN KEY ("logged_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "harvests" ADD CONSTRAINT "harvests_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "harvests" ADD CONSTRAINT "harvests_tree_id_trees_id_fk" FOREIGN KEY ("tree_id") REFERENCES "public"."trees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "harvests" ADD CONSTRAINT "harvests_bed_id_plant_beds_id_fk" FOREIGN KEY ("bed_id") REFERENCES "public"."plant_beds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "harvests" ADD CONSTRAINT "harvests_bed_plant_id_bed_plants_id_fk" FOREIGN KEY ("bed_plant_id") REFERENCES "public"."bed_plants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "harvests" ADD CONSTRAINT "harvests_photo_id_photos_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."photos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "harvests" ADD CONSTRAINT "harvests_logged_by_users_id_fk" FOREIGN KEY ("logged_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "location_members" ADD CONSTRAINT "location_members_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "location_members" ADD CONSTRAINT "location_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "locations" ADD CONSTRAINT "locations_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_growth_analyses" ADD CONSTRAINT "photo_growth_analyses_photo_id_photos_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."photos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_growth_analyses" ADD CONSTRAINT "photo_growth_analyses_previous_photo_id_photos_id_fk" FOREIGN KEY ("previous_photo_id") REFERENCES "public"."photos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_growth_analyses" ADD CONSTRAINT "photo_growth_analyses_bed_id_plant_beds_id_fk" FOREIGN KEY ("bed_id") REFERENCES "public"."plant_beds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_tree_id_trees_id_fk" FOREIGN KEY ("tree_id") REFERENCES "public"."trees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_bed_id_plant_beds_id_fk" FOREIGN KEY ("bed_id") REFERENCES "public"."plant_beds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_bed_plant_id_bed_plants_id_fk" FOREIGN KEY ("bed_plant_id") REFERENCES "public"."bed_plants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plant_beds" ADD CONSTRAINT "plant_beds_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plant_growth_measurements" ADD CONSTRAINT "plant_growth_measurements_analysis_id_photo_growth_analyses_id_fk" FOREIGN KEY ("analysis_id") REFERENCES "public"."photo_growth_analyses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plant_growth_measurements" ADD CONSTRAINT "plant_growth_measurements_bed_id_plant_beds_id_fk" FOREIGN KEY ("bed_id") REFERENCES "public"."plant_beds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plant_growth_measurements" ADD CONSTRAINT "plant_growth_measurements_bed_plant_id_bed_plants_id_fk" FOREIGN KEY ("bed_plant_id") REFERENCES "public"."bed_plants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plant_growth_measurements" ADD CONSTRAINT "plant_growth_measurements_photo_id_photos_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."photos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trees" ADD CONSTRAINT "trees_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weather_daily" ADD CONSTRAINT "weather_daily_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "api_keys_key_hash_uq" ON "api_keys" USING btree ("key_hash");--> statement-breakpoint
CREATE INDEX "api_keys_user_id_idx" ON "api_keys" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "bed_plants_bed_idx" ON "bed_plants" USING btree ("bed_id");--> statement-breakpoint
CREATE INDEX "care_logs_location_at_idx" ON "care_logs" USING btree ("location_id","performed_at");--> statement-breakpoint
CREATE INDEX "care_logs_tree_at_idx" ON "care_logs" USING btree ("tree_id","performed_at");--> statement-breakpoint
CREATE INDEX "care_logs_bed_at_idx" ON "care_logs" USING btree ("bed_id","performed_at");--> statement-breakpoint
CREATE INDEX "harvests_location_at_idx" ON "harvests" USING btree ("location_id","harvested_at");--> statement-breakpoint
CREATE INDEX "harvests_tree_at_idx" ON "harvests" USING btree ("tree_id","harvested_at");--> statement-breakpoint
CREATE INDEX "harvests_bed_at_idx" ON "harvests" USING btree ("bed_id","harvested_at");--> statement-breakpoint
CREATE INDEX "location_members_user_idx" ON "location_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "photo_growth_analyses_bed_idx" ON "photo_growth_analyses" USING btree ("bed_id","created_at");--> statement-breakpoint
CREATE INDEX "photo_growth_analyses_photo_idx" ON "photo_growth_analyses" USING btree ("photo_id");--> statement-breakpoint
CREATE INDEX "photos_location_idx" ON "photos" USING btree ("location_id");--> statement-breakpoint
CREATE INDEX "photos_tree_taken_idx" ON "photos" USING btree ("tree_id","taken_at");--> statement-breakpoint
CREATE INDEX "photos_bed_taken_idx" ON "photos" USING btree ("bed_id","taken_at");--> statement-breakpoint
CREATE INDEX "plant_beds_location_idx" ON "plant_beds" USING btree ("location_id");--> statement-breakpoint
CREATE INDEX "plant_growth_bed_measured_idx" ON "plant_growth_measurements" USING btree ("bed_id","measured_at");--> statement-breakpoint
CREATE INDEX "plant_growth_plant_measured_idx" ON "plant_growth_measurements" USING btree ("bed_plant_id","measured_at");--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "trees_location_idx" ON "trees" USING btree ("location_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_oidc_sub_uq" ON "users" USING btree ("oidc_sub");--> statement-breakpoint
CREATE INDEX "users_email_idx" ON "users" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "weather_daily_loc_date_uq" ON "weather_daily" USING btree ("location_id","date");--> statement-breakpoint
CREATE INDEX "weather_daily_date_idx" ON "weather_daily" USING btree ("date");