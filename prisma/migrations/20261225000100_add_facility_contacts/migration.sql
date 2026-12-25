CREATE TABLE "facility_contacts" (
    "id" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "contactType" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "extension" TEXT,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "facility_contacts_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "facility_contacts_facilityId_idx" ON "facility_contacts"("facilityId");
ALTER TABLE "facility_contacts" ADD CONSTRAINT "facility_contacts_facilityId_fkey" FOREIGN KEY ("facilityId") REFERENCES "facilities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Carry over the flat admin / DON contact columns. "Mary Jo Smith" -> first "Mary", last "Jo Smith".
-- The old columns are left in place (unused) so nothing is lost.
INSERT INTO "facility_contacts" ("id", "facilityId", "contactType", "firstName", "lastName", "email", "phone", "isPrimary", "updatedAt")
SELECT gen_random_uuid()::text, "id", t, split_part(btrim(coalesce(n, '')), ' ', 1),
       btrim(substr(btrim(coalesce(n, '')), length(split_part(btrim(coalesce(n, '')), ' ', 1)) + 1)),
       nullif(btrim(e), ''), nullif(btrim(p), ''), true, CURRENT_TIMESTAMP
FROM (
    SELECT "id", 'ADMIN' AS t, "adminContactName" AS n, "adminContactEmail" AS e, "adminContactPhone" AS p FROM "facilities"
    UNION ALL
    SELECT "id", 'DON', "donContactName", "donContactEmail", "donContactPhone" FROM "facilities"
) c
WHERE btrim(coalesce(n, '') || coalesce(e, '') || coalesce(p, '')) <> '';
