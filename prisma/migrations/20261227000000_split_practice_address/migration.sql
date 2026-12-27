-- Split the practice address into CMS-1500 fields. The old "address" column stays for reference.
ALTER TABLE "practices"
  ADD COLUMN "addressLine1" TEXT,
  ADD COLUMN "addressLine2" TEXT,
  ADD COLUMN "city" TEXT,
  ADD COLUMN "state" VARCHAR(2),
  ADD COLUMN "zip" VARCHAR(10);

-- Best effort, same shape the claim builder already accepted: "street, city, ST ZIP".
UPDATE "practices" p SET
  "addressLine1" = btrim(s.m[1]),
  "city" = btrim(s.m[2]),
  "state" = upper(s.m[3]),
  "zip" = s.m[4] || coalesce('-' || s.m[5], '')
FROM (
  SELECT "id", regexp_match(btrim("address"), '^(.+),\s*([^,]+),\s*([A-Za-z]{2})\s+(\d{5})(?:-?(\d{4}))?$') AS m
  FROM "practices"
) s
WHERE p."id" = s."id" AND s.m IS NOT NULL;

-- TIN and Group NPI get length limits. Normalize first; any other over-long value fails the migration rather than being cut off.
UPDATE "practices" SET "tin" = regexp_replace(regexp_replace("tin", '\D', '', 'g'), '^(\d{2})(\d{7})$', '\1-\2')
WHERE "tin" IS NOT NULL AND length(regexp_replace("tin", '\D', '', 'g')) = 9;
UPDATE "practices" SET "groupNpi" = btrim("groupNpi") WHERE "groupNpi" IS NOT NULL;

ALTER TABLE "practices"
  ALTER COLUMN "tin" TYPE VARCHAR(10),
  ALTER COLUMN "groupNpi" TYPE VARCHAR(10);
