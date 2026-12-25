-- A facility can now belong to several practices. facilities."practiceId" is dropped in a later
-- migration (20261225000300) so the previous code keeps working until the new code is live.
CREATE TABLE "facility_practices" (
    "id" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "practiceId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "facility_practices_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "facility_practices_facilityId_practiceId_key" ON "facility_practices"("facilityId", "practiceId");
ALTER TABLE "facility_practices" ADD CONSTRAINT "facility_practices_facilityId_fkey" FOREIGN KEY ("facilityId") REFERENCES "facilities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "facility_practices" ADD CONSTRAINT "facility_practices_practiceId_fkey" FOREIGN KEY ("practiceId") REFERENCES "practices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill the existing single link.
INSERT INTO "facility_practices" ("id", "facilityId", "practiceId")
SELECT gen_random_uuid()::text, "id", "practiceId" FROM "facilities" WHERE "practiceId" IS NOT NULL;
