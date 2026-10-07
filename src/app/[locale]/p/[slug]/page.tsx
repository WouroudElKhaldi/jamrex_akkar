import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { SimpleMarkdown } from "@/lib/markdown";
import { isLocale, pick } from "@/lib/utils";

// Cached for every visitor and rebuilt when stock/products/content change (refreshStorefront / dashboard saves); the timer is only a safety net.
export const revalidate = 300;
// empty list = no pages built at deploy time (no database then); each one is built on its first visit and then cached
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale, slug } = await params;
  const p = await db.page.findFirst({ where: { slug, published: true } });
  return p && isLocale(locale) ? { title: pick(locale, p.titleEn, p.titleAr) } : {};
}

export default async function CmsPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const p = await db.page.findFirst({ where: { slug, published: true } });
  if (!p) notFound();
  return (
    <article className="mx-auto max-w-3xl px-4 py-10 md:py-16">
      <h1 className="text-3xl font-black tracking-tight md:text-4xl">{pick(locale, p.titleEn, p.titleAr)}</h1>
      <div className="mt-3 h-1 w-14 rounded-full bg-gradient-to-r from-brand to-accent" />
      <div className="mt-8"><SimpleMarkdown text={pick(locale, p.bodyEn, p.bodyAr)} /></div>
    </article>
  );
}
