-- Notes written before grades existed get an arbitrary one, to keep their text.
ALTER TABLE "game_notes" ADD COLUMN "grade" integer NOT NULL DEFAULT 8;--> statement-breakpoint
ALTER TABLE "game_notes" ALTER COLUMN "grade" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "game_notes" DROP COLUMN "thumbs_up";--> statement-breakpoint
ALTER TABLE "game_notes" ADD CONSTRAINT "game_notes_grade_range" CHECK ("game_notes"."grade" BETWEEN 0 AND 10);