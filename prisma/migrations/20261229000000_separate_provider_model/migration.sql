-- Provider becomes its own model; logins stay on users. Backfilled rows reuse the
-- user's id, so no visit or provider_practices value has to be rewritten.
-- Runs as one transaction (a single multi-statement script): any failure, such as
-- two users sharing an NPI, leaves nothing changed. Do not add statements that
-- cannot run in a transaction.

CREATE TABLE "providers" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "credentials" TEXT,
    "npi" TEXT,
    "licenseNumber" TEXT,
    "specialty" TEXT,
    "taxonomyCode" VARCHAR(10),
    "address" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "providers_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "providers_userId_key" ON "providers"("userId");
CREATE UNIQUE INDEX "providers_npi_key" ON "providers"("npi");
ALTER TABLE "providers" ADD CONSTRAINT "providers_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "provider_insurance_ids" (
    "id" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "payerName" TEXT NOT NULL,
    "payerId" TEXT,
    "insuranceId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "provider_insurance_ids_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "provider_insurance_ids_providerId_payerId_key" ON "provider_insurance_ids"("providerId", "payerId");
ALTER TABLE "provider_insurance_ids" ADD CONSTRAINT "provider_insurance_ids_providerId_fkey"
    FOREIGN KEY ("providerId") REFERENCES "providers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill BEFORE re-pointing the keys: every PROVIDER user, plus anyone who
-- already holds visits or practice links (the admin on remi).
INSERT INTO "providers" ("id", "userId", "firstName", "lastName", "credentials", "npi", "licenseNumber", "specialty", "address", "phone", "email", "active", "createdAt", "updatedAt")
SELECT u."id", u."id", u."firstName", u."lastName", u."credentials", NULLIF(btrim(u."npi"), ''), u."licenseNumber", u."specialty", u."address", u."phone", u."email", u."active", u."createdAt", CURRENT_TIMESTAMP
FROM "users" u
WHERE u."role" = 'PROVIDER'
   OR EXISTS (SELECT 1 FROM "visits" v WHERE v."providerId" = u."id")
   OR EXISTS (SELECT 1 FROM "provider_practices" pp WHERE pp."userId" = u."id");

-- No IF EXISTS below: a missed constraint must fail the migration, not be skipped.
ALTER TABLE "provider_practices" DROP CONSTRAINT "provider_practices_userId_fkey";
ALTER TABLE "provider_practices" RENAME COLUMN "userId" TO "providerId";
ALTER INDEX "provider_practices_userId_practiceId_key" RENAME TO "provider_practices_providerId_practiceId_key";
ALTER TABLE "provider_practices" ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "provider_practices" ADD CONSTRAINT "provider_practices_providerId_fkey"
    FOREIGN KEY ("providerId") REFERENCES "providers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "visits" DROP CONSTRAINT "visits_providerId_fkey";
ALTER TABLE "visits" ADD CONSTRAINT "visits_providerId_fkey"
    FOREIGN KEY ("providerId") REFERENCES "providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
