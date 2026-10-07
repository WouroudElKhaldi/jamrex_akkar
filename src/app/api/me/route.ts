import { NextResponse } from "next/server";
import { getCustomer } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** The signed-in customer's first name for the header's account link (the header itself is cached for everyone). */
export async function GET() {
  const c = await getCustomer();
  return NextResponse.json({ name: c ? c.name.split(" ")[0] : null }, { headers: { "Cache-Control": "private, no-store" } });
}
