"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Text = { title: string; body: string; home: string };

export function NotFoundView({ en, ar }: { en: Text; ar: Text }) {
  const locale = usePathname()?.split("/")[1] === "ar" ? "ar" : "en";
  const t = locale === "ar" ? ar : en;
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="bg-gradient-to-r from-brand to-accent bg-clip-text text-8xl font-black text-transparent">404</p>
      <h1 className="text-2xl font-black">{t.title}</h1>
      <p className="text-muted">{t.body}</p>
      <Link href={`/${locale}`} className="rounded-xl bg-brand px-6 py-3 font-semibold text-brand-fg shadow-card hover:bg-brand-hover">
        {t.home}
      </Link>
    </div>
  );
}
