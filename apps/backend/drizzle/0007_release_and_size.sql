ALTER TABLE "games" ADD COLUMN "release_date" date;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "store_package_id" integer;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "installed_size" bigint;--> statement-breakpoint
-- Asks the store again about every game, for the new columns.
UPDATE "games" SET "store_checked_at" = NULL;
