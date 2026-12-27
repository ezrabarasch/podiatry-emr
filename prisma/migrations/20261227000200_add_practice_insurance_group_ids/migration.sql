CREATE TABLE "practice_insurance_group_ids" (
    "id" TEXT NOT NULL,
    "practiceId" TEXT NOT NULL,
    "payerName" TEXT NOT NULL,
    "payerId" TEXT,
    "groupId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "practice_insurance_group_ids_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "practice_insurance_group_ids_practiceId_payerId_key" ON "practice_insurance_group_ids"("practiceId", "payerId");

ALTER TABLE "practice_insurance_group_ids" ADD CONSTRAINT "practice_insurance_group_ids_practiceId_fkey" FOREIGN KEY ("practiceId") REFERENCES "practices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
