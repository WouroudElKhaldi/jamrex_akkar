import type { OrderStatus } from "@/lib/permissions";

// Which step may follow which. Staff can move freely while an order is being prepared, but never back to "new".
// "Delivered" can only be undone (a wrong tap) or cancelled (the goods came back). "Cancelled" is final: its stock is already returned.
const NEXT: Record<OrderStatus, readonly OrderStatus[]> = {
  NEW: ["CONFIRMED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"],
  CONFIRMED: ["PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"],
  PREPARING: ["CONFIRMED", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"],
  OUT_FOR_DELIVERY: ["CONFIRMED", "PREPARING", "DELIVERED", "CANCELLED"],
  DELIVERED: ["OUT_FOR_DELIVERY", "CANCELLED"],
  CANCELLED: [],
};

export const nextStatuses = (from: string): readonly OrderStatus[] => NEXT[from as OrderStatus] ?? [];
export const canMove = (from: string, to: OrderStatus) => nextStatuses(from).includes(to);

/** Cash is collected at the door: delivering a cash order pays it, and undoing the delivery un-pays it. */
export function paymentAfter(from: string, to: OrderStatus, paymentMethod: string): "PAID" | "UNPAID" | undefined {
  if (paymentMethod !== "COD") return undefined;
  if (to === "DELIVERED") return "PAID";
  if (from === "DELIVERED" && to === "OUT_FOR_DELIVERY") return "UNPAID";
  return undefined;
}
