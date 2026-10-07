import "server-only";
import { revalidatePath } from "next/cache";
import { bustMemo } from "@/lib/memo";

/**
 * Storefront pages are cached and shared by all visitors. Call this after anything that changes what they show
 * (stock after an order / cancel / expired payment, products, prices, content) so the next visit gets fresh numbers.
 */
export function refreshStorefront() {
  bustMemo();
  try {
    revalidatePath("/", "layout");
  } catch {
    // not allowed while a page is rendering (e.g. the payment check on the order page): the pages' timed refresh catches up
  }
}
