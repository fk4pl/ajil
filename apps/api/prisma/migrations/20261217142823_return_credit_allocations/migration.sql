-- CreateTable
CREATE TABLE "ReturnCreditAllocation" (
    "id" TEXT NOT NULL,
    "returnId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReturnCreditAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ReturnCreditAllocation_invoiceId_idx" ON "ReturnCreditAllocation"("invoiceId");

-- CreateIndex
CREATE INDEX "ReturnCreditAllocation_returnId_idx" ON "ReturnCreditAllocation"("returnId");

-- AddForeignKey
ALTER TABLE "ReturnCreditAllocation" ADD CONSTRAINT "ReturnCreditAllocation_returnId_fkey" FOREIGN KEY ("returnId") REFERENCES "Return"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReturnCreditAllocation" ADD CONSTRAINT "ReturnCreditAllocation_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill: until now a received return was credited only to its own invoice.
-- Record that as one allocation per received return, so every existing
-- invoice keeps exactly the open amount it had before this migration.
INSERT INTO "ReturnCreditAllocation" ("id", "returnId", "invoiceId", "amount", "createdAt")
SELECT gen_random_uuid()::text, r."id", r."invoiceId", SUM(l."amount"), COALESCE(r."receivedAt", r."createdAt")
FROM "Return" r
JOIN "ReturnLine" l ON l."returnId" = r."id"
WHERE r."status" = 'RECEIVED'
GROUP BY r."id", r."invoiceId", r."receivedAt", r."createdAt";
