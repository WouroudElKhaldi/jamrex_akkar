CREATE TABLE "OutboxMessage" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OutboxMessage_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OutboxMessage_orderId_kind_key" ON "OutboxMessage"("orderId", "kind");
CREATE INDEX "OutboxMessage_sentAt_nextAt_idx" ON "OutboxMessage"("sentAt", "nextAt");
ALTER TABLE "OutboxMessage" ADD CONSTRAINT "OutboxMessage_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The database refuses a status the code doesn't know, and stock below zero.
ALTER TABLE "Order" ADD CONSTRAINT "order_status_known" CHECK ("status" IN ('NEW', 'CONFIRMED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'));
ALTER TABLE "Order" ADD CONSTRAINT "order_payment_known" CHECK ("paymentStatus" IN ('UNPAID', 'PENDING', 'PAID', 'FAILED', 'REFUNDED'));
ALTER TABLE "Variant" ADD CONSTRAINT "variant_stock_not_negative" CHECK ("stock" >= 0);
