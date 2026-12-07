/** Yerel SEO sayfaları için JSON-LD parçaları (saf). */

import { absoluteUrl, SITE_URL } from "@/lib/site-url";

import { STORE } from "./data";

export type Crumb = { name: string; path: string };
export type Faq = { q: string; a: string };

export function breadcrumbLd(items: Crumb[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export function faqLd(path: string, items: Faq[]) {
  return {
    "@type": "FAQPage",
    "@id": `${absoluteUrl(path)}#faq`,
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
}

/**
 * Mağaza düğümü: layout'taki işletmeyle aynı @id; sayfaya özgü areaServed ekler.
 * Adres/telefon/konum gerçek işletme bilgisidir.
 */
export function storeLd(areaServed: string[]) {
  return {
    "@type": ["LocalBusiness", "Store"],
    "@id": `${SITE_URL}/#business`,
    name: STORE.name,
    url: SITE_URL,
    telephone: STORE.phoneE164,
    priceRange: "₺₺",
    openingHours: STORE.openingHours,
    address: {
      "@type": "PostalAddress",
      streetAddress: STORE.street,
      addressLocality: STORE.district,
      addressRegion: STORE.city,
      postalCode: STORE.postalCode,
      addressCountry: "TR",
    },
    geo: { "@type": "GeoCoordinates", latitude: STORE.lat, longitude: STORE.lng },
    sameAs: [STORE.instagram],
    areaServed: areaServed.map((name) =>
      name === "Konya"
        ? { "@type": "City", name: "Konya" }
        : { "@type": "AdministrativeArea", name: `${name}, Konya` },
    ),
  };
}

export function webPageLd(path: string, name: string, description: string) {
  return {
    "@type": "WebPage",
    "@id": `${absoluteUrl(path)}#webpage`,
    url: absoluteUrl(path),
    name,
    description,
    inLanguage: "tr-TR",
    isPartOf: { "@id": `${SITE_URL}/#website` },
    about: { "@id": `${SITE_URL}/#business` },
  };
}

export function ldScript(graph: unknown[]): string {
  return JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
}
