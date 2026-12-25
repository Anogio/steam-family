ALTER TABLE "game_notes" RENAME TO "game_comments";--> statement-breakpoint
ALTER INDEX "game_notes_pkey" RENAME TO "game_comments_pkey";--> statement-breakpoint
ALTER TABLE "game_comments" DROP CONSTRAINT "game_notes_family_id_appid_author_steam_account_id_unique";--> statement-breakpoint
ALTER TABLE "game_comments" DROP CONSTRAINT "game_notes_grade_range";--> statement-breakpoint
ALTER TABLE "game_comments" DROP CONSTRAINT "game_notes_family_id_families_id_fk";
--> statement-breakpoint
ALTER TABLE "game_comments" DROP CONSTRAINT "game_notes_appid_games_appid_fk";
--> statement-breakpoint
ALTER TABLE "game_comments" DROP CONSTRAINT "game_notes_author_steam_account_id_steam_accounts_id_fk";
--> statement-breakpoint
DROP INDEX "game_notes_family_id_created_at_index";--> statement-breakpoint
ALTER TABLE "game_comments" ADD CONSTRAINT "game_comments_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_comments" ADD CONSTRAINT "game_comments_appid_games_appid_fk" FOREIGN KEY ("appid") REFERENCES "public"."games"("appid") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_comments" ADD CONSTRAINT "game_comments_author_steam_account_id_steam_accounts_id_fk" FOREIGN KEY ("author_steam_account_id") REFERENCES "public"."steam_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "game_comments_family_id_created_at_index" ON "game_comments" USING btree ("family_id","created_at");--> statement-breakpoint
ALTER TABLE "game_comments" ADD CONSTRAINT "game_comments_family_id_appid_author_steam_account_id_unique" UNIQUE("family_id","appid","author_steam_account_id");--> statement-breakpoint
-- Grades used to start at 0.
UPDATE "game_comments" SET "grade" = 1 WHERE "grade" = 0;--> statement-breakpoint
ALTER TABLE "game_comments" ADD CONSTRAINT "game_comments_grade_range" CHECK ("game_comments"."grade" BETWEEN 1 AND 10);