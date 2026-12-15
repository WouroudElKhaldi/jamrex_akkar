import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { deliverOutbox } from "@/lib/outbox";
import { reconcileOrderPayment, releaseAbandonedOrders, whishConfigured } from "@/lib/whish";

export const dynamic = "force-dynamic";

/**
 * Fallback for missing Whish callbacks, unpaid online orders and messages that could not be sent. Run every ~5 minutes from the server's cron:
 *   curl -s -H "x-cron-secret: $CRON_SECRET" https://jamrexminiyeh.com/api/cron/reconcile
 */
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("x-cron-secret") !== process.env.CRON_SECRET) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  // housekeeping (keeps the database small): old activity/notification logs, used or expired tokens
  const day = 86_400_000;
  const [logs, notifs, tokens] = await Promise.all([
    db.auditLog.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 365 * day) } } }),
    db.notificationLog.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 90 * day) } } }),
    db.authToken.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 2 * day) } } }),
  ]).catch(() => [{ count: 0 }, { count: 0 }, { count: 0 }]);
  const cleaned = { logs: logs.count, notifications: notifs.count, tokens: tokens.count };
  if (!whishConfigured()) return NextResponse.json({ skipped: true, cleaned, released: await releaseAbandonedOrders(), sent: await deliverOutbox() });

  const pending = await db.order.findMany({
    where: { paymentMethod: "WHISH", paymentStatus: "PENDING", createdAt: { gt: new Date(Date.now() - 7 * day) } },
    select: { id: true },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  let checked = 0;
  for (const o of pending) {
    await reconcileOrderPayment(o.id).catch(() => {});
    checked++;
  }
  // after asking Whish, so an order paid in the last minutes is never released
  const released = await releaseAbandonedOrders();
  return NextResponse.json({ checked, released, sent: await deliverOutbox() });
}
