import type { SiteContent } from "@/lib/content";
import { imageUrl, siteUrl, type Locale } from "@/lib/utils";

const abs = (path: string) => new URL(path, siteUrl()).toString();

/** Latitude/longitude pulled from the Google Maps link in Website content (e.g. ...?q=34.473,35.923). */
function geoFrom(mapUrl: string | undefined): { lat: number; lng: number } | null {
  if (!mapUrl) return null;
  const m = mapUrl.match(/q=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  return m ? { lat: Number(m[1]), lng: Number(m[2]) } : null;
}

/** The brand's verified presence elsewhere — helps Google tie the site to the known Jamrex Miniyeh accounts. */
function socialLinks(c: SiteContent): string[] {
  return [c.v("social.instagram"), c.v("social.facebook"), c.v("social.tiktok")].filter(Boolean);
}

/** The physical shop: strong signal for local ("near me" / city) searches. */
export function localBusinessLd(c: SiteContent, locale: Locale) {
  const geo = geoFrom(c.v("contact.mapUrl"));
  const logo = c.v("brand.logo");
  return {
    "@context": "https://schema.org",
    "@type": "Store",
    "@id": `${siteUrl()}/#store`,
    name: c.t("brand.name", locale),
    url: abs(`/${locale}`),
    image: logo ? abs(imageUrl(logo)) : undefined,
    logo: logo ? abs(imageUrl(logo)) : undefined,
    telephone: c.v("contact.phone"),
    email: c.v("contact.email"),
    priceRange: "$",
    currenciesAccepted: "USD",
    paymentAccepted: "Cash, Whish",
    address: {
      "@type": "PostalAddress",
      streetAddress: c.t("contact.address", locale),
      addressLocality: locale === "ar" ? "المنية" : "Miniyeh",
      addressRegion: locale === "ar" ? "عكار" : "Akkar",
      addressCountry: "LB",
    },
    geo: geo ? { "@type": "GeoCoordinates", latitude: geo.lat, longitude: geo.lng } : undefined,
    hasMap: c.v("contact.mapUrl") || undefined,
    areaServed: [
      { "@type": "AdministrativeArea", name: locale === "ar" ? "عكار" : "Akkar" },
      { "@type": "AdministrativeArea", name: locale === "ar" ? "المنية" : "Miniyeh" },
    ],
    openingHoursSpecification: {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
      opens: "09:00",
      closes: "21:00",
    },
    sameAs: socialLinks(c),
  };
}

/** The brand itself, linked to its known social accounts. */
export function organizationLd(c: SiteContent, locale: Locale) {
  const logo = c.v("brand.logo");
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${siteUrl()}/#org`,
    name: c.t("brand.name", locale),
    url: siteUrl(),
    logo: logo ? abs(imageUrl(logo)) : undefined,
    sameAs: socialLinks(c),
  };
}

export function websiteLd(c: SiteContent, locale: Locale) {
  const base = siteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: c.t("brand.name", locale),
    url: base,
    inLanguage: locale === "ar" ? "ar" : "en",
    potentialAction: { "@type": "SearchAction", target: `${base}/${locale}/shop?q={q}`, "query-input": "required name=q" },
  };
}

/** Breadcrumb trail (Home › Category › Product) shown under the Google result. */
export function breadcrumbLd(items: { name: string; url: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: abs(it.url) })),
  };
}

/** Serialise one or more schema objects into a safe <script> payload. */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(new RegExp("[\\u2028\\u2029]", "g"), "");
}
