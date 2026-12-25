CREATE TABLE "game_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"appid" integer NOT NULL,
	"author_steam_account_id" uuid NOT NULL,
	"text" text NOT NULL,
	"thumbs_up" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "game_notes_family_id_appid_author_steam_account_id_unique" UNIQUE("family_id","appid","author_steam_account_id")
);
--> statement-breakpoint
ALTER TABLE "game_notes" ADD CONSTRAINT "game_notes_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_notes" ADD CONSTRAINT "game_notes_appid_games_appid_fk" FOREIGN KEY ("appid") REFERENCES "public"."games"("appid") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_notes" ADD CONSTRAINT "game_notes_author_steam_account_id_steam_accounts_id_fk" FOREIGN KEY ("author_steam_account_id") REFERENCES "public"."steam_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "game_notes_family_id_created_at_index" ON "game_notes" USING btree ("family_id","created_at");