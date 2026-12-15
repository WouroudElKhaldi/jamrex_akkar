import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/storefront-cache", () => ({ refreshStorefront: vi.fn() }));
vi.mock("@/lib/auth", () => ({ randomToken: () => randomUUID() + randomUUID() }));
vi.mock("@/lib/audit", () => ({ log: vi.fn(async () => {}) }));
vi.mock("@/lib/notify", () => ({ notifyNewOrder: vi.fn(async () => {}), emailCustomerConfirmation: vi.fn(async () => {}) }));

import { db } from "@/lib/db";
import { emailCustomerConfirmation, notifyNewOrder } from "@/lib/notify";
import { cancelOrder, confirmPayment, PAID_AFTER_CANCEL } from "@/lib/order-lifecycle";
import { createOrder, type OrderInput } from "@/lib/orders";
import { reconcileOrderPayment, releaseAbandonedOrders } from "@/lib/whish";

const HOUR = 3_600_000;
let variantId: string;
let zoneId: string;

beforeAll(async () => {
  // these tests empty the tables: stop unless this really is the test database
  const [{ name }] = await db.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  if (!name.endsWith("_test")) throw new Error(`Refusing to run on the database "${name}"`);
});
beforeEach(async () => {
  vi.clearAllMocks();
  await db.$executeRawUnsafe('TRUNCATE "Order", "OrderItem", "OrderEvent", "Customer", "Product", "Variant", "StockLog", "DeliveryZone", "Offer" CASCADE');
  zoneId = (await db.deliveryZone.create({ data: { nameEn: "Miniyeh", nameAr: "المنية", fee: 4 } })).id;
  const product = await db.product.create({ data: { slug: "soap", nameEn: "Soap", nameAr: "صابون", variants: { create: { price: 10, stock: 10 } } }, include: { variants: true } });
  variantId = product.variants[0].id;
});
afterAll(() => db.$disconnect());

const input = (more: Partial<OrderInput> = {}): OrderInput => ({
  items: [{ variantId, qty: 2 }], name: "Rami Test", email: "rami@example.com", phone: "03123456", zoneId, address: "Main street", notes: "", paymentMethod: "WHISH", locale: "en", ...more,
});
const stock = async () => (await db.variant.findUniqueOrThrow({ where: { id: variantId } })).stock;
const load = (id: string) => db.order.findUniqueOrThrow({ where: { id } });
const cancel = (id: string) => cancelOrder(id, { note: "", stockReason: "test" });
const pending = async () => {
  const { order } = await createOrder(input());
  return db.order.update({ where: { id: order.id }, data: { paymentStatus: "PENDING", whishExternalId: `JM${order.number}` } });
};
const whishSays = (collectStatus: string) => vi.stubGlobal("fetch", vi.fn(async () => Response.json({ status: true, code: null, data: { collectStatus } })));

describe("cancelling", () => {
  it("returns the stock once when ten cancellations arrive together", async () => {
    const o = await pending();
    expect(await stock()).toBe(8);
    const done = await Promise.all(Array.from({ length: 10 }, () => cancel(o.id)));
    expect(done.filter(Boolean)).toHaveLength(1);
    expect(await stock()).toBe(10);
    expect(await db.orderEvent.count({ where: { orderId: o.id, status: "CANCELLED" } })).toBe(1);
  });

  it("returns the stock once when the page, the callback and the cron job see an expired payment together", async () => {
    const o = await pending();
    whishSays("failed");
    await Promise.all(Array.from({ length: 6 }, () => reconcileOrderPayment(o.id)));
    expect(await stock()).toBe(10);
    expect(await load(o.id)).toMatchObject({ status: "CANCELLED", paymentStatus: "FAILED" });
  });
});

describe("online payment", () => {
  it("confirms once and tells staff once", async () => {
    const o = await pending();
    whishSays("success");
    await Promise.all(Array.from({ length: 6 }, () => reconcileOrderPayment(o.id)));
    expect(await load(o.id)).toMatchObject({ status: "NEW", paymentStatus: "PAID", flag: null });
    expect(notifyNewOrder).toHaveBeenCalledTimes(1);
    expect(emailCustomerConfirmation).toHaveBeenCalledTimes(1);
  });

  it("flags a payment that lands after the order was cancelled", async () => {
    const o = await pending();
    await cancel(o.id);
    whishSays("success");
    await reconcileOrderPayment(o.id);
    expect(await load(o.id)).toMatchObject({ status: "CANCELLED", paymentStatus: "PAID", flag: PAID_AFTER_CANCEL });
    expect(await stock()).toBe(10);
    expect(notifyNewOrder).toHaveBeenCalledTimes(1);
    expect(emailCustomerConfirmation).not.toHaveBeenCalled();
  });

  it("never loses the warning when paying and cancelling happen together", async () => {
    for (let i = 0; i < 10; i++) {
      const o = await pending();
      await Promise.all([cancel(o.id), confirmPayment(o.id)]);
      const after = await load(o.id);
      const events = await db.orderEvent.findMany({ where: { orderId: o.id }, orderBy: { createdAt: "asc" } });
      expect(after).toMatchObject({ status: "CANCELLED", paymentStatus: "PAID" });
      // either the payment came late and is flagged, or the cancellation came second, on an order staff could see was paid
      expect(after.flag === PAID_AFTER_CANCEL || events.at(-1)?.status === "CANCELLED").toBe(true);
    }
    expect(await stock()).toBe(10);
  });

  it("an expired link never cancels an order that was just paid", async () => {
    const o = await pending();
    await confirmPayment(o.id);
    expect(await cancelOrder(o.id, { note: "", stockReason: "", onlyIfPayment: ["UNPAID", "PENDING"] })).toBe(false);
    expect(await stock()).toBe(8);
  });
});

describe("abandoned online orders", () => {
  const age = (id: string, hours: number) => db.order.update({ where: { id }, data: { createdAt: new Date(Date.now() - hours * HOUR) } });

  it("releases the stock of old unpaid orders and leaves the others alone", async () => {
    const old = await pending();
    const fresh = await pending();
    const neverStarted = (await createOrder(input())).order;
    const cash = (await createOrder(input({ paymentMethod: "COD" }))).order;
    await age(old.id, 49);
    await age(fresh.id, 47);
    await age(neverStarted.id, 2);
    await age(cash.id, 500);
    expect(await releaseAbandonedOrders()).toBe(2);
    expect(await stock()).toBe(6);
    expect((await load(old.id)).status).toBe("CANCELLED");
    expect((await load(neverStarted.id)).status).toBe("CANCELLED");
    expect((await load(fresh.id)).status).toBe("NEW");
    expect((await load(cash.id)).status).toBe("NEW");
  });
});

describe("placing an order", () => {
  it("makes one order when the same checkout is sent five times together", async () => {
    const twin = input({ clientRef: randomUUID(), items: [{ variantId, qty: 10 }] }); // takes everything: the twins must not hear "out of stock"
    const all = await Promise.all(Array.from({ length: 5 }, () => createOrder(twin)));
    expect(new Set(all.map((r) => r.order.id)).size).toBe(1);
    expect(all.filter((r) => !r.reused)).toHaveLength(1);
    expect(await db.order.count()).toBe(1);
    expect(await stock()).toBe(0);
  });

  it("sells the last item once", async () => {
    await db.variant.update({ where: { id: variantId }, data: { stock: 2 } });
    const all = await Promise.allSettled(Array.from({ length: 8 }, () => createOrder(input())));
    expect(all.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await stock()).toBe(0);
  });
});
