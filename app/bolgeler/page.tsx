import type { Metadata } from "next";
import Link from "next/link";

import styles from "@/components/local-seo/local-seo.module.css";
import { Breadcrumb, JsonLd, NapBlock } from "@/components/local-seo/parts";
import SiteChrome from "@/components/site/site-chrome";
import {
  DISTRICTS_SORTED,
  PRODUCT_TYPES,
  SALE_DISTRICTS,
  buyPath,
  salePath,
  spotPath,
  type DistrictTier,
} from "@/lib/local-seo/data";
import { getStoreSummary, priceRangeText } from "@/lib/local-seo/live";
import { breadcrumbLd, storeLd, webPageLd } from "@/lib/local-seo/schema";
import { pageOpenGraph, pageTwitter } from "@/lib/seo";
import { absoluteUrl } from "@/lib/site-url";

export const revalidate = 3600;

const PATH = "/bolgeler";
const TITLE = "Konya Spot Eşya Bölgeleri – Tüm İlçeler | Uğur Bey Spot";
const DESCRIPTION =
  "Selçuklu, Meram, Karatay ve Konya'nın tüm ilçelerinde spot eşya satışı, ikinci el eşya alımı ve teslimat. İlçenizi seçin, yaklaşık mesafeyi ve stoku görün.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  keywords: ["Konya spot", "Selçuklu spot", "Meram spotçu", "Karatay spot eşya", "Konya ilçeleri spot eşya"],
  alternates: { canonical: PATH },
  openGraph: pageOpenGraph({ url: PATH, title: TITLE, description: DESCRIPTION }),
  twitter: pageTwitter({ title: TITLE, description: DESCRIPTION }),
};

const TIERS: { tier: DistrictTier; title: string; text: string }[] = [
  {
    tier: "merkez",
    title: "Merkez ilçeler",
    text: "Selçuklu, Meram ve Karatay'a teslimat ve eşya alımını kendi aracımızla, uygunsa aynı gün yapıyoruz.",
  },
  {
    tier: "buyuk",
    title: "Büyük ilçeler",
    text: "Bu ilçelere rota günlerinde gidiyor, alım ve teslimatları aynı güne toplayarak yol masrafını düşük tutuyoruz.",
  },
  {
    tier: "diger",
    title: "Diğer ilçeler",
    text: "Uzak ilçelerde de alım ve teslimat yapıyoruz; gün ve ücreti adrese göre önceden konuşuyoruz.",
  },
];

export default async function RegionsPage() {
  const summary = await getStoreSummary();
  const crumbs = [
    { name: "Ana Sayfa", path: "/" },
    { name: "Bölgeler", path: PATH },
  ];
  const list = {
    "@type": "ItemList",
    name: "Konya ilçelerine göre spot eşya sayfaları",
    itemListElement: DISTRICTS_SORTED.map((d, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: `${d.name} Spot Eşya`,
      url: absoluteUrl(spotPath(d.slug)),
    })),
  };

  return (
    <SiteChrome>
      <JsonLd
        graph={[
          webPageLd(PATH, TITLE, DESCRIPTION),
          breadcrumbLd(crumbs),
          storeLd(["Konya", ...DISTRICTS_SORTED.map((d) => d.name)]),
          list,
        ]}
      />

      <div className={styles.page}>
        <section className={`${styles.hero} ${styles.heroSmall}`}>
          <div className={styles.heroGlow} aria-hidden="true" />
          <div className={styles.container}>
            <Breadcrumb items={crumbs} />
            <div className={styles.heroGrid}>
              <div className={styles.heroContent}>
                <span className={styles.eyebrow}>KONYA • {DISTRICTS_SORTED.length} İLÇE</span>
                <h1>
                  Konya Spot Eşya
                  <span> Bölgeler ve İlçeler</span>
                </h1>
                <p className={styles.lead}>
                  Uğur Bey Spot&apos;un mağazası Karatay Erenler&apos;de; Selçuklu, Meram ve Karatay başta
                  olmak üzere Konya&apos;nın bütün ilçelerine spot eşya satıyor, ikinci el eşya alıyoruz.
                  İlçenizi seçin; yaklaşık mesafeyi, stoktaki ürünleri ve eşya alım sürecini görün.
                </p>
              </div>
              <aside className={styles.heroCard}>
                <span className={styles.cardLabel}>GÜNCEL STOK</span>
                <strong>{summary.total > 0 ? `${summary.total} ürün satışta` : "Stok sık yenileniyor"}</strong>
                <p>Mesafe ve süreler Karatay&apos;daki mağazamıza göre yaklaşık değerlerdir.</p>
                <div className={styles.cardStats}>
                  <div>
                    <strong>{DISTRICTS_SORTED.length}</strong>
                    <span>İlçe</span>
                  </div>
                  <div>
                    <strong>{PRODUCT_TYPES.length}</strong>
                    <span>Ürün grubu</span>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="ilceler">
          <div className={styles.container}>
            <header className={styles.sectionHeader}>
              <div>
                <span className={styles.eyebrow}>İLÇELER</span>
                <h2 id="ilceler">İlçenizdeki spotçu sayfası</h2>
              </div>
              <p>Her ilçe sayfasında stoktaki ürünler, eşya alımı, nakliye ve sık sorulan sorular var.</p>
            </header>
            {TIERS.map((group) => (
              <div key={group.tier}>
                <h3 className={styles.tierTitle}>{group.title}</h3>
                <p className={styles.emptyNote}>{group.text}</p>
                <ul className={styles.linkGrid}>
                  {DISTRICTS_SORTED.filter((d) => d.tier === group.tier).map((d) => (
                    <li key={d.slug}>
                      <Link className={styles.linkCard} href={spotPath(d.slug)}>
                        <strong>{d.name} spot eşya</strong>
                        <span>
                          {d.slug === "karatay" ? "Mağazamız burada" : `~${d.km} km · ${d.time}`}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section className={`${styles.section} ${styles.softSection}`} aria-labelledby="ikinci-el">
          <div className={styles.container}>
            <header className={styles.sectionHeader}>
              <div>
                <span className={styles.eyebrow}>ÜRÜN GRUPLARI</span>
                <h2 id="ikinci-el">İlçe ve ürüne göre ikinci el</h2>
              </div>
              <p>Merkez ve büyük ilçeler için ürün grubuna özel sayfalar.</p>
            </header>
            {SALE_DISTRICTS.map((d) => (
              <div key={d.slug}>
                <h3 className={styles.tierTitle}>{d.name}</h3>
                <ul className={styles.chips}>
                  {summary.types.map((ts) => {
                    const range = priceRangeText(ts.price);
                    return (
                      <li key={ts.type.slug}>
                        <Link className={styles.chip} href={salePath(d.slug, ts.type.slug)}>
                          İkinci el {ts.type.name}
                          {ts.count > 0 && <small>{range ?? `${ts.count} ürün`}</small>}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section className={styles.section} aria-labelledby="esya-alim">
          <div className={styles.container}>
            <header className={styles.sectionHeader}>
              <div>
                <span className={styles.eyebrow}>EŞYA ALIMI</span>
                <h2 id="esya-alim">İlçenizde spot eşya alan yer</h2>
              </div>
              <p>Satmak istediğiniz eşyanın fotoğrafını gönderin; ilçenize gelip söküp alalım.</p>
            </header>
            <ul className={styles.chips}>
              {DISTRICTS_SORTED.map((d) => (
                <li key={d.slug}>
                  <Link className={styles.chip} href={buyPath(d.slug)}>
                    {d.name} eşya alımı
                  </Link>
                </li>
              ))}
              <li>
                <Link className={`${styles.chip} ${styles.chipStrong}`} href="/esyani-sat">
                  Eşyanı Sat
                </Link>
              </li>
              <li>
                <Link className={`${styles.chip} ${styles.chipStrong}`} href="/konya-spot">
                  Konya Spot rehberi
                </Link>
              </li>
            </ul>
          </div>
        </section>

        <NapBlock
          topic="Konya spot eşya"
          lastUpdated={summary.lastUpdated}
          note="Hangi ilçede olursanız olun, ürün sormak ya da eşya satmak için arayabilir veya WhatsApp'tan yazabilirsiniz."
        />
      </div>
    </SiteChrome>
  );
}
