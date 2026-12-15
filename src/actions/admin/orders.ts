"use server";

import { revalidatePath } from "next/cache";
import { bustMemo } from "@/lib/memo";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit, requireStaff } from "@/lib/auth";
import { ORDER_STATUSES } from "@/lib/permissions";
import { canMove, paymentAfter } from "@/lib/order-status";
import { cancelOrder } from "@/lib/order-lifecycle";
import { refreshStorefront } from "@/lib/storefront-cache";
import { refundWhish } from "@/lib/whish";
import { orderCode } from "@/lib/utils";

const done = () => { bustMemo(); revalidatePath("/adm", "layout"); };

export async function updateOrderStatus(fd: FormData) {
  const id = String(fd.get("id"));
  const status = z.enum(ORDER_STATUSES).parse(fd.get("status"));
  const user = await requireStaff(status === "CANCELLED" ? "orders.cancel" : "orders.update");

  const o = await db.order.findUniqueOrThrow({ where: { id } });
  if (!canMove(o.status, status)) return done(); // an old page: the order has moved on

  const payment = paymentAfter(o.status, status, o.paymentMethod);
  if (status === "CANCELLED") {
    if (!(await cancelOrder(id, { note: "", stockReason: `Order ${orderCode(o.number)} cancelled`, user }))) return done();
    refreshStorefront();
  } else {
    // only from the status this page showed: a colleague may have cancelled the order a second ago
    const moved = await db.$transaction(async (tx) => {
      const r = await tx.order.updateMany({ where: { id, status: o.status }, data: { status, ...(payment ? { paymentStatus: payment } : {}) } });
      if (r.count > 0) await tx.orderEvent.create({ data: { orderId: id, status, userId: user.id, note: payment === "PAID" ? "Delivered, cash collected" : payment === "UNPAID" ? "Delivery undone, cash not collected" : "" } });
      return r.count > 0;
    });
    if (!moved) return done();
  }
  await audit(user, "order.status", "order", id, { number: orderCode(o.number), from: o.status, to: status, total: String(o.total) }, `${user.name} changed order ${orderCode(o.number)} from ${o.status} to ${status}${status === "CANCELLED" ? " (stock returned)" : ""}`, { level: status === "CANCELLED" ? "warn" : "info" });
  done();
}

export async function markOrderPaid(fd: FormData) {
  const id = String(fd.get("id"));
  const user = await requireStaff("orders.update");
  // cash orders only: an online payment is confirmed by Whish, never by hand
  const marked = await db.$transaction(async (tx) => {
    const r = await tx.order.updateMany({ where: { id, paymentMethod: "COD", status: { not: "CANCELLED" }, paymentStatus: { not: "PAID" } }, data: { paymentStatus: "PAID" } });
    if (r.count > 0) await tx.orderEvent.create({ data: { orderId: id, userId: user.id, note: "Marked as paid (cash received)" } });
    return r.count > 0;
  });
  if (!marked) return done();
  const po = await db.order.findUnique({ where: { id }, select: { number: true, total: true } });
  await audit(user, "order.paid", "order", id, { number: po ? orderCode(po.number) : id, total: po ? String(po.total) : undefined }, `${user.name} marked order ${po ? orderCode(po.number) : id} as paid (cash received, $${po ? String(po.total) : "?"})`);
  done();
}

export async function refundOrder(fd: FormData) {
  const id = String(fd.get("id"));
  const user = await requireStaff("orders.refund");
  await refundWhish(id, String(fd.get("reason") || "Refund requested by staff"));
  const ro = await db.order.findUnique({ where: { id }, select: { number: true, total: true } });
  await audit(user, "order.refund", "order", id, { number: ro ? orderCode(ro.number) : id, total: ro ? String(ro.total) : undefined }, `${user.name} refunded order ${ro ? orderCode(ro.number) : id} via Whish ($${ro ? String(ro.total) : "?"})`, { level: "warn", category: "payment" });
  done();
}

export async function addOrderNote(fd: FormData) {
  const id = String(fd.get("id"));
  const note = String(fd.get("note") || "").trim().slice(0, 500);
  const user = await requireStaff("orders.update");
  if (!note) return;
  await db.orderEvent.create({ data: { orderId: id, userId: user.id, note } });
  const no = await db.order.findUnique({ where: { id }, select: { number: true } });
  await audit(user, "order.note", "order", id, { number: no ? orderCode(no.number) : id, note }, `${user.name} added a note to order ${no ? orderCode(no.number) : id}: "${note.slice(0, 80)}"`);
  done();
}

export async function clearOrderFlag(fd: FormData) {
  const id = String(fd.get("id"));
  const user = await requireStaff("orders.update");
  await db.order.update({ where: { id }, data: { flag: null } });
  await audit(user, "order.flag.clear", "order", id, {}, `${user.name} reviewed and cleared the warning flag on an order`);
  done();
}
