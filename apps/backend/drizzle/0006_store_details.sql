ALTER TABLE "games" ADD COLUMN "cover_url" text;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "is_game" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "store_checked_at" timestamp with time zone;