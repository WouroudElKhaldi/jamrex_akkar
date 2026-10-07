"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { User } from "lucide-react";

/** Shows "Log in" until /api/me says who is signed in: the page around it is cached and identical for every visitor. */
export function AccountLink({ locale, label, loginText }: { locale: string; label: string; loginText: string }) {
  const [name, setName] = useState<string | null>(null);
  const pathname = usePathname(); // re-check after navigating (e.g. right after logging in or out)
  useEffect(() => {
    let alive = true;
    fetch("/api/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { name: string | null } | null) => alive && setName(d?.name ?? null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [pathname]);
  return (
    <Link href={`/${locale}/account`} aria-label={label} className="inline-flex h-10 items-center gap-2 rounded-xl px-2.5 text-sm font-semibold transition hover:bg-surface-2">
      <User className="h-5 w-5" />
      <span className="hidden sm:inline">{name ?? loginText}</span>
    </Link>
  );
}
