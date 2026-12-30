-- Scheduling module: recurring facility rounds and single-day changes to them. Additive only.
-- CreateEnum
CREATE TYPE "RoundFrequency" AS ENUM ('weekly', 'biweekly');

-- CreateEnum
CREATE TYPE "RoundExceptionType" AS ENUM ('cancelled', 'rescheduled', 'relocated', 'provider_swap', 'note');

-- CreateTable
CREATE TABLE "round_schedules" (
    "id" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "facilityId" TEXT NOT NULL,
    "practiceId" TEXT NOT NULL,
    "frequency" "RoundFrequency" NOT NULL DEFAULT 'weekly',
    "daysOfWeek" INTEGER[],
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "biweeklyAnchor" DATE,
    "oneOff" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "round_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "round_exceptions" (
    "id" TEXT NOT NULL,
    "scheduleId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "type" "RoundExceptionType" NOT NULL,
    "newDate" DATE,
    "newProviderId" TEXT,
    "newFacilityId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "round_exceptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "round_schedules_providerId_idx" ON "round_schedules"("providerId");

-- CreateIndex
CREATE INDEX "round_schedules_facilityId_idx" ON "round_schedules"("facilityId");

-- CreateIndex
CREATE INDEX "round_schedules_practiceId_idx" ON "round_schedules"("practiceId");

-- CreateIndex
CREATE INDEX "round_exceptions_newDate_idx" ON "round_exceptions"("newDate");

-- CreateIndex
CREATE UNIQUE INDEX "round_exceptions_scheduleId_date_key" ON "round_exceptions"("scheduleId", "date");

-- AddForeignKey
ALTER TABLE "round_schedules" ADD CONSTRAINT "round_schedules_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "round_schedules" ADD CONSTRAINT "round_schedules_facilityId_fkey" FOREIGN KEY ("facilityId") REFERENCES "facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "round_schedules" ADD CONSTRAINT "round_schedules_practiceId_fkey" FOREIGN KEY ("practiceId") REFERENCES "practices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "round_exceptions" ADD CONSTRAINT "round_exceptions_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "round_schedules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "round_exceptions" ADD CONSTRAINT "round_exceptions_newProviderId_fkey" FOREIGN KEY ("newProviderId") REFERENCES "providers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "round_exceptions" ADD CONSTRAINT "round_exceptions_newFacilityId_fkey" FOREIGN KEY ("newFacilityId") REFERENCES "facilities"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Prisma cannot express this: at least one day, each 0 (Sun) to 6 (Sat).
ALTER TABLE "round_schedules" ADD CONSTRAINT "round_schedules_days_check" CHECK (
    "daysOfWeek" IS NOT NULL AND cardinality("daysOfWeek") > 0
    AND "daysOfWeek" <@ ARRAY[0,1,2,3,4,5,6]
);
