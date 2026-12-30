DROP INDEX IF EXISTS "calibrations_owner_instrument_idx";
--> statement-breakpoint
CREATE TYPE "public"."instrument_type_new" AS ENUM('ICP-MS', 'ICP-OES');
--> statement-breakpoint
ALTER TABLE "calibrations"
  ALTER COLUMN "instrument" TYPE "public"."instrument_type_new"
  USING ("instrument"::text::"public"."instrument_type_new");
--> statement-breakpoint
DROP TYPE "public"."instrument_type";
--> statement-breakpoint
ALTER TYPE "public"."instrument_type_new" RENAME TO "instrument_type";
--> statement-breakpoint
CREATE INDEX "calibrations_owner_instrument_idx" ON "calibrations" USING btree ("user_id","instrument");
