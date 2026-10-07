"use client";

import { Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Languages } from "lucide-react";
import { useI18n } from "@/i18n/client";

/** Swaps the /en or /ar prefix of the current storefront URL. */
export function LangSwitch({ className = "" }: { className?: string }) {
  // the ?query part is only known in the browser: reading it outside Suspense would stop the page from being cached
  return (
    <Suspense fallback={<SwitchLink className={className} qs="" />}>
      <WithQuery className={className} />
    </Suspense>
  );
}

function WithQuery({ className }: { className: string }) {
  return <SwitchLink className={className} qs={useSearchParams().toString()} />;
}

function SwitchLink({ className, qs }: { className: string; qs: string }) {
  const { t, locale } = useI18n();
  const pathname = usePathname();
  const other = locale === "ar" ? "en" : "ar";
  const rest = pathname.replace(/^\/(en|ar)/, "") || "";
  return (
    <Link href={`/${other}${rest}${qs ? "?" + qs : ""}`} prefetch={false} className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition hover:bg-surface-2 ${className}`}>
      <Languages className="h-4 w-4" />
      {t("common.language")}
    </Link>
  );
}
