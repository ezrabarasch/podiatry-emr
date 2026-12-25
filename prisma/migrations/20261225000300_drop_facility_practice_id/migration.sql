-- Contract step: apply only AFTER the code that uses facility_practices is running.
ALTER TABLE "facilities" DROP CONSTRAINT "facilities_practiceId_fkey";
ALTER TABLE "facilities" DROP COLUMN "practiceId";
