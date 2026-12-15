import "server-only";
import { db } from "@/lib/db";
import { ORDER_MESSAGES } from "@/lib/notify";
import { enqueueOrderMessages } from "@/lib/outbox";

// The moments when an order's stock or payment changes for good. Several callers can arrive at once (the customer's page,
// the Whish callback, the cron job, staff), so each step is claimed with a conditional update: the database lets exactly
// one caller change the row, and only that one moves the stock. Everything else of the step is in the same transaction.

export type CancelReason = {
  /** Shown in the order's history. */
  note: string;
  /** Shown in the stock history. */
  stockReason: string;
  user?: { id: string; name: string };
  /** The payment state to leave behind. Left out = unchanged. */
  paymentStatus?: "FAILED";
  /** Cancel only while the payment is in one of these states, e.g. never an order that was paid a moment ago. */
  onlyIfPayment?: string[];
};

/** Cancels an order and returns its stock, once. False = nothing to do (already cancelled, or the payment moved on). */
export function cancelOrder(orderId: string, c: CancelReason): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const claimed = await tx.order.updateMany({
      where: { id: orderId, status: { not: "CANCELLED" }, ...(c.onlyIfPayment ? { paymentStatus: { in: c.onlyIfPayment } } : {}) },
      data: { status: "CANCELLED", ...(c.paymentStatus ? { paymentStatus: c.paymentStatus } : {}) },
    });
    if (claimed.count === 0) return false;
    await tx.orderEvent.create({ data: { orderId, status: "CANCELLED", note: c.note, userId: c.user?.id } });
    // always in the same order, so two cancellations that share products cannot block each other
    const items = await tx.orderItem.findMany({ where: { orderId, variantId: { not: null } }, orderBy: { variantId: "asc" } });
    for (const i of items) {
      await tx.variant.update({ where: { id: i.variantId! }, data: { stock: { increment: i.qty } } });
      await tx.stockLog.create({ data: { variantId: i.variantId!, delta: i.qty, reason: c.stockReason, userName: c.user?.name } });
    }
    return true;
  });
}

export const PAID_AFTER_CANCEL = "Paid after the order was cancelled: refund the customer or call them";

/**
 * Records a confirmed online payment, once. "late" = the order had already been cancelled and its stock returned: the
 * money is recorded and the order is flagged, because staff must refund it or agree something with the customer.
 */
export function confirmPayment(orderId: string): Promise<"paid" | "late" | "already"> {
  return db.$transaction(async (tx) => {
    const claimed = await tx.order.updateMany({ where: { id: orderId, paymentStatus: { notIn: ["PAID", "REFUNDED"] } }, data: { paymentStatus: "PAID" } });
    if (claimed.count === 0) return "already";
    // the row is locked by the update above, so its status cannot change before this transaction ends
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { status: true, flag: true } });
    const late = order.status === "CANCELLED";
    if (late) await tx.order.update({ where: { id: orderId }, data: { flag: [order.flag, PAID_AFTER_CANCEL].filter(Boolean).join("; ") } });
    await tx.orderEvent.create({ data: { orderId, note: late ? `Whish payment confirmed. ${PAID_AFTER_CANCEL}` : "Whish payment confirmed" } });
    // a late payment warns staff; the customer must not get "thank you for your order" for a cancelled one
    await enqueueOrderMessages(tx, orderId, late ? ORDER_MESSAGES.filter((m) => m !== "customer.email") : ORDER_MESSAGES);
    return late ? "late" : "paid";
  });
}
