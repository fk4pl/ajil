-- The limit history also records the payment term (old and new value).
-- Existing rows get the account's current term for both values: the term was
-- never changed before this migration, so that is what applied at the time.
ALTER TABLE "CreditLimitChange" ADD COLUMN "oldPaymentTermDays" INTEGER;
ALTER TABLE "CreditLimitChange" ADD COLUMN "newPaymentTermDays" INTEGER;

UPDATE "CreditLimitChange" AS c
SET "oldPaymentTermDays" = a."paymentTermDays",
    "newPaymentTermDays" = a."paymentTermDays"
FROM "CreditAccount" AS a
WHERE a."workshopId" = c."workshopId";

ALTER TABLE "CreditLimitChange" ALTER COLUMN "oldPaymentTermDays" SET NOT NULL;
ALTER TABLE "CreditLimitChange" ALTER COLUMN "newPaymentTermDays" SET NOT NULL;
