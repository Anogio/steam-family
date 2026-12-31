CREATE TABLE "advisor_usage" (
	"day" date NOT NULL,
	"user_id" uuid NOT NULL,
	"question_count" integer NOT NULL,
	CONSTRAINT "advisor_usage_day_user_id_pk" PRIMARY KEY("day","user_id")
);
--> statement-breakpoint
ALTER TABLE "advisor_usage" ADD CONSTRAINT "advisor_usage_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "advisor_usage_user_id_index" ON "advisor_usage" USING btree ("user_id");