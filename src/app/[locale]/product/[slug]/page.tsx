import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getProduct, listProducts } from "@/lib/catalog";
import { getSiteContent } from "@/lib/content";
import { getT } from "@/i18n";
import { isLocale, pick, siteUrl } from "@/lib/utils";
import { breadcrumbLd, jsonLdScript } from "@/lib/seo";
import { ProductDetail } from "@/components/store/product-detail";
import { ProductGrid } from "@/components/store/product-card";
import { Section } from "@/components/store/section";

// Cached for every visitor and rebuilt when stock/products/content change (refreshStorefront / dashboard saves); the timer is only a safety net.
export const revalidate = 300;
// empty list = no pages built at deploy time (no database then); each one is built on its first visit and then cached
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const p = await getProduct(slug, locale);
  if (!p) return {};
  return {
    title: p.name,
    description: p.short || p.desc.slice(0, 160),
    openGraph: { title: p.name, description: p.short, images: p.images[0] ? [p.images[0].url] : undefined },
    alternates: { languages: { en: `/en/product/${slug}`, ar: `/ar/product/${slug}` } },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const [p, c] = await Promise.all([getProduct(slug, locale), getSiteContent()]);
  if (!p) notFound();
  const t = getT(locale);

  const raw = await db.product.findUnique({ where: { slug }, select: { nameAr: true, nameEn: true } });
  const related = p.categories[0] ? (await listProducts({ locale, category: p.categories[0].slug, excludeId: p.id, take: 4 })).items : [];

  const cat = p.categories[0];
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: p.name,
      image: p.images.map((i) => new URL(i.url, siteUrl()).toString()),
      description: p.short || p.desc,
      sku: p.id,
      brand: { "@type": "Brand", name: c.t("brand.name", locale) },
      category: cat ? cat.name : undefined,
      url: `${siteUrl()}/${locale}/product/${slug}`,
      offers: { "@type": "AggregateOffer", priceCurrency: "USD", lowPrice: p.minPrice, highPrice: p.maxPrice, availability: p.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock", seller: { "@type": "Organization", name: c.t("brand.name", locale) } },
    },
    breadcrumbLd([
      { name: t("common.home"), url: `/${locale}` },
      ...(cat ? [{ name: cat.name, url: `/${locale}/category/${cat.slug}` }] : []),
      { name: p.name, url: `/${locale}/product/${slug}` },
    ]),
  ];

  return (
    <div className="mx-auto max-w-[90rem] px-4 md:px-6 py-8 md:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }} />
      <nav className="mb-6 flex flex-wrap items-center gap-2 text-sm text-muted" aria-label="breadcrumb">
        <Link href={`/${locale}`} className="hover:text-brand">{t("common.home")}</Link>
        <span>/</span>
        {p.categories[0] && (
          <>
            <Link href={`/${locale}/category/${p.categories[0].slug}`} className="hover:text-brand">{p.categories[0].name}</Link>
            <span>/</span>
          </>
        )}
        <span className="font-semibold text-fg">{p.name}</span>
      </nav>

      <ProductDetail p={p} whatsapp={c.v("contact.whatsapp").replace(/\D/g, "")} arName={raw?.nameAr || raw?.nameEn || p.name} />

      {related.length > 0 && (
        <Section title={t("product.related")} className="!px-0">
          <ProductGrid products={related} />
        </Section>
      )}
    </div>
  );
}
