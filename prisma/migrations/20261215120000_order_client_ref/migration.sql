-- The same checkout sent twice gives one order: the checkout page makes a reference, the database keeps it unique.
ALTER TABLE "Order" ADD COLUMN "clientRef" TEXT;
CREATE UNIQUE INDEX "Order_clientRef_key" ON "Order"("clientRef");
