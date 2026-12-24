CREATE TYPE "public"."sync_status" AS ENUM('success', 'unavailable', 'error');--> statement-breakpoint
CREATE TABLE "families" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "family_memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"steam_account_id" uuid NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "family_memberships_family_account_unique" UNIQUE("family_id","steam_account_id")
);
--> statement-breakpoint
CREATE TABLE "games" (
	"appid" integer PRIMARY KEY NOT NULL,
	"name" text,
	"icon_url" text,
	"metadata_updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "library_snapshot_games" (
	"snapshot_id" uuid NOT NULL,
	"appid" integer NOT NULL,
	"playtime_forever" integer NOT NULL,
	"playtime_2weeks" integer,
	CONSTRAINT "library_snapshot_games_snapshot_id_appid_pk" PRIMARY KEY("snapshot_id","appid"),
	CONSTRAINT "library_snapshot_games_playtime_forever_positive" CHECK ("library_snapshot_games"."playtime_forever" >= 0),
	CONSTRAINT "library_snapshot_games_playtime_2weeks_positive" CHECK ("library_snapshot_games"."playtime_2weeks" >= 0)
);
--> statement-breakpoint
CREATE TABLE "library_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"steam_account_id" uuid NOT NULL,
	"snapshot_date" date NOT NULL,
	"collected_at" timestamp with time zone NOT NULL,
	CONSTRAINT "library_snapshots_account_date_unique" UNIQUE("steam_account_id","snapshot_date")
);
--> statement-breakpoint
CREATE TABLE "steam_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"steam_id64" text NOT NULL,
	"last_sync_attempt_at" timestamp with time zone,
	"last_sync_status" "sync_status",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "steam_accounts_steam_id64_unique" UNIQUE("steam_id64"),
	CONSTRAINT "steam_accounts_steam_id64_format" CHECK ("steam_accounts"."steam_id64" ~ '^[0-9]{17}$')
);
--> statement-breakpoint
CREATE TABLE "steam_profile_cache" (
	"steam_account_id" uuid PRIMARY KEY NOT NULL,
	"display_name" text NOT NULL,
	"avatar_url" text,
	"profile_url" text,
	"fetched_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "family_tag_games" (
	"family_tag_id" uuid NOT NULL,
	"appid" integer NOT NULL,
	CONSTRAINT "family_tag_games_family_tag_id_appid_pk" PRIMARY KEY("family_tag_id","appid")
);
--> statement-breakpoint
CREATE TABLE "family_tags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"name" text NOT NULL,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"steam_account_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_steam_account_id_unique" UNIQUE("steam_account_id")
);
--> statement-breakpoint
ALTER TABLE "families" ADD CONSTRAINT "families_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_memberships" ADD CONSTRAINT "family_memberships_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_memberships" ADD CONSTRAINT "family_memberships_steam_account_id_steam_accounts_id_fk" FOREIGN KEY ("steam_account_id") REFERENCES "public"."steam_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_snapshot_games" ADD CONSTRAINT "library_snapshot_games_snapshot_id_library_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."library_snapshots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_snapshot_games" ADD CONSTRAINT "library_snapshot_games_appid_games_appid_fk" FOREIGN KEY ("appid") REFERENCES "public"."games"("appid") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_snapshots" ADD CONSTRAINT "library_snapshots_steam_account_id_steam_accounts_id_fk" FOREIGN KEY ("steam_account_id") REFERENCES "public"."steam_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "steam_profile_cache" ADD CONSTRAINT "steam_profile_cache_steam_account_id_steam_accounts_id_fk" FOREIGN KEY ("steam_account_id") REFERENCES "public"."steam_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_tag_games" ADD CONSTRAINT "family_tag_games_family_tag_id_family_tags_id_fk" FOREIGN KEY ("family_tag_id") REFERENCES "public"."family_tags"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_tag_games" ADD CONSTRAINT "family_tag_games_appid_games_appid_fk" FOREIGN KEY ("appid") REFERENCES "public"."games"("appid") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_tags" ADD CONSTRAINT "family_tags_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_tags" ADD CONSTRAINT "family_tags_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_steam_account_id_steam_accounts_id_fk" FOREIGN KEY ("steam_account_id") REFERENCES "public"."steam_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "family_memberships_steam_account_id_index" ON "family_memberships" USING btree ("steam_account_id");--> statement-breakpoint
CREATE INDEX "family_tag_games_appid_index" ON "family_tag_games" USING btree ("appid");--> statement-breakpoint
CREATE UNIQUE INDEX "family_tags_family_name_unique" ON "family_tags" USING btree ("family_id",lower("name"));--> statement-breakpoint
CREATE INDEX "sessions_user_id_index" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_expires_at_index" ON "sessions" USING btree ("expires_at");