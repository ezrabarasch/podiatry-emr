-- The payer mapping table already exists (claims and the eligibility worker read it): extend it
-- for the Billing Settings screen. Additive only, so the previous code keeps working.
ALTER TABLE "stedi_payer_map"
    ADD COLUMN "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
    ADD COLUMN "payerType" TEXT,
    ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE UNIQUE INDEX "stedi_payer_map_id_key" ON "stedi_payer_map"("id");

-- The screen shows the name that is matched, so use the coverage label itself.
UPDATE "stedi_payer_map" SET "displayName" = 'Medicaid-FL', "payerType" = 'Medicaid' WHERE "labelKey" = 'medicaid-fl';
UPDATE "stedi_payer_map" SET "displayName" = 'FL MCD MNG-Molina Healthcare', "payerType" = 'Medicaid' WHERE "labelKey" = 'fl mcd mng-molina healthcare';

-- The claim builder no longer assumes Medicare -> CMS; these are the Medicare coverage labels in use.
INSERT INTO "stedi_payer_map" ("labelKey", "stediPayerId", "displayName", "payerType") VALUES
    ('medicare a', 'CMS', 'Medicare A', 'Medicare'),
    ('medicare b', 'CMS', 'Medicare B', 'Medicare')
ON CONFLICT ("labelKey") DO NOTHING;
