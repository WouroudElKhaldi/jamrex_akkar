import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { ORDER_MESSAGES, type OrderMessage, sendOrderMessage } from "@/lib/notify";

// The transactional outbox. A message about an order is saved in the same transaction as the change it announces, so
// the order and its alert exist together or not at all. It is sent right after, and the cron job tries again later when
// Telegram, the mail service or this server was down. One row per channel: a retry never repeats a channel that worked.

const MAX_ATTEMPTS = 8; // 1, 2, 4… minutes apart: about 2 hours in total
const MINUTE = 60_000;

export async function enqueueOrderMessages(tx: Prisma.TransactionClient, orderId: string, only: readonly OrderMessage[] = ORDER_MESSAGES) {
  await tx.outboxMessage.createMany({ data: only.map((kind) => ({ orderId, kind })), skipDuplicates: true });
}

/** Sends what is waiting. Safe to run from several places at once: each message is claimed before it is sent. */
export async function deliverOutbox(now = Date.now()): Promise<number> {
  const waiting = await db.outboxMessage.findMany({
    where: { sentAt: null, attempts: { lt: MAX_ATTEMPTS }, nextAt: { lte: new Date(now) } },
    orderBy: { createdAt: "asc" },
    take: 50,
  });
  const results = await Promise.all(
    waiting.map(async (m) => {
      const claim = await db.outboxMessage.updateMany({
        where: { id: m.id, sentAt: null, attempts: m.attempts },
        data: { attempts: { increment: 1 }, nextAt: new Date(now + 2 ** m.attempts * MINUTE) },
      });
      if (claim.count === 0) return false;
      try {
        await sendOrderMessage(m.kind as OrderMessage, m.orderId);
        await db.outboxMessage.update({ where: { id: m.id }, data: { sentAt: new Date(), lastError: null } });
        return true;
      } catch (e) {
        await db.outboxMessage.update({ where: { id: m.id }, data: { lastError: String((e as Error)?.message || e).slice(0, 500) } });
        return false;
      }
    }),
  );
  return results.filter(Boolean).length;
}

/** Sends now without making anyone wait. Whatever fails stays in the outbox for the cron job. */
export const deliverSoon = () => void deliverOutbox().catch((e) => console.error("[outbox]", e));
