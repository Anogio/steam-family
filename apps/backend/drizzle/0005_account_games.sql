CREATE TYPE "public"."account_game_status" AS ENUM('owned', 'borrowed', 'removed');--> statement-breakpoint
CREATE TABLE "account_games" (
	"steam_account_id" uuid NOT NULL,
	"appid" integer NOT NULL,
	"status" "account_game_status" NOT NULL,
	"added_at" timestamp with time zone,
	"playtime_forever" integer NOT NULL,
	"playtime_2weeks" integer,
	CONSTRAINT "account_games_steam_account_id_appid_pk" PRIMARY KEY("steam_account_id","appid"),
	CONSTRAINT "account_games_playtime_forever_positive" CHECK ("account_games"."playtime_forever" >= 0),
	CONSTRAINT "account_games_playtime_2weeks_positive" CHECK ("account_games"."playtime_2weeks" >= 0)
);
--> statement-breakpoint
CREATE TABLE "playtime_history" (
	"steam_account_id" uuid NOT NULL,
	"date" date NOT NULL,
	"appid" integer NOT NULL,
	"playtime_forever" integer NOT NULL,
	CONSTRAINT "playtime_history_steam_account_id_date_appid_pk" PRIMARY KEY("steam_account_id","date","appid")
);
--> statement-breakpoint
ALTER TABLE "steam_accounts" ADD COLUMN "library_collected_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "account_games" ADD CONSTRAINT "account_games_steam_account_id_steam_accounts_id_fk" FOREIGN KEY ("steam_account_id") REFERENCES "public"."steam_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_games" ADD CONSTRAINT "account_games_appid_games_appid_fk" FOREIGN KEY ("appid") REFERENCES "public"."games"("appid") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "playtime_history" ADD CONSTRAINT "playtime_history_steam_account_id_steam_accounts_id_fk" FOREIGN KEY ("steam_account_id") REFERENCES "public"."steam_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "playtime_history" ADD CONSTRAINT "playtime_history_appid_games_appid_fk" FOREIGN KEY ("appid") REFERENCES "public"."games"("appid") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_games_appid_index" ON "account_games" USING btree ("appid");