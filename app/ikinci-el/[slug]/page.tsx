import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import styles from "@/components/local-seo/local-seo.module.css";
import { Breadcrumb, FaqSection, JsonLd, NapBlock, ProductGrid } from "@/components/local-seo/parts";
import ProductAlertCta from "@/components/site/product-alert-cta";
import SiteChrome from "@/components/site/site-chrome";
import { saleDescription, saleFaq, saleIntro, saleTitle, whereFromStore } from "@/lib/local-seo/content";
import {
  PRODUCT_TYPES,
  SALE_DISTRICTS,
  buyPath,
  categoryPath,
  movingPath,
  parseSaleSlug,
  salePath,
  spotPath,
  whatsappLink,
} from "@/lib/local-seo/data";
import { getStoreSummary, getTypeSummary, priceRangeText } from "@/lib/local-seo/live";
import { breadcrumbLd, faqLd, storeLd, webPageLd } from "@/lib/local-seo/schema";
import { pageOpenGraph, pageTwitter } from "@/lib/seo";
import { absoluteUrl } from "@/lib/site-url";

type Props = { params: Promise<{ slug: string }> };

export const revalidate = 3600;
export const dynamicParams = false;

export function generateStaticParams() {
  return SALE_DISTRICTS.flatMap((d) =>
    PRODUCT_TYPES.map((t) => ({ slug: salePath(d.slug, t.slug).replace("/ikinci-el/", "") })),
  );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const parsed = parseSaleSlug(slug);
  if (!parsed) return {};
  const { district: d, type: t } = parsed;
  const ts = await getTypeSummary(t);
  const title = saleTitle(d, t);
  const description = saleDescription(d, t, ts.count, priceRangeText(ts.price));
  const path = salePath(d.slug, t.slug);
  const rawImage = ts.products[0]?.images?.[0]?.url;
  const image = rawImage ? (/^https?:\/\//.test(rawImage) ? rawImage : absoluteUrl(rawImage)) : undefined;
  return {
    title: { absolute: title },
    description,
    keywords: [
      `${d.name} ikinci el ${t.name}`,
      `${d.name} spot ${t.name}`,
      `Konya ikinci el ${t.name}`,
      `ikinci el ${t.name} fiyatları`,
    ],
    alternates: { canonical: path },
    openGraph: pageOpenGraph({
      url: path,
      title,
      description,
      images: image ? [{ url: image, alt: `${d.name} ikinci el ${t.name}` }] : undefined,
    }),
    twitter: pageTwitter({ title, description, images: image ? [image] : undefined }),
  };
}

export default async function SaleLandingPage({ params }: Props) {
  const { slug } = await params;
  const parsed = parseSaleSlug(slug);
  if (!parsed) notFound();
  const { district: d, type: t } = parsed;

  const [ts, store] = await Promise.all([getTypeSummary(t), getStoreSummary()]);
  const range = priceRangeText(ts.price);
  const path = salePath(d.slug, t.slug);
  const title = saleTitle(d, t);
  const description = saleDescription(d, t, ts.count, range);
  const intro = saleIntro(d, t, ts.count, range);
  const faq = saleFaq(d, t, range);
  const otherTypes = PRODUCT_TYPES.filter((x) => x.slug !== t.slug);
  const otherDistricts = SALE_DISTRICTS.filter((x) => x.slug !== d.slug);
  const crumbs = [
    { name: "Ana Sayfa", path: "/" },
    { name: `${d.name} Spot`, path: spotPath(d.slug) },
    { name: `İkinci El ${t.title}`, path },
  ];

  const itemList =
    ts.products.length > 0
      ? {
          "@type": "ItemList",
          name: `${d.name} ikinci el ${t.name}`,
          numberOfItems: ts.products.length,
          itemListElement: ts.products.slice(0, 20).map((p, i) => ({
            "@type": "ListItem",
            position: i + 1,
            url: absoluteUrl(`/urunler/${p.slug}`),
            name: p.title,
          })),
        }
      : null;

  return (
    <SiteChrome>
      <JsonLd
        graph={[
          webPageLd(path, title, description),
          breadcrumbLd(crumbs),
          faqLd(path, faq),
          storeLd([d.name, "Konya"]),
          ...(itemList ? [itemList] : []),
        ]}
      />

      <div className={styles.page}>
        <section className={`${styles.hero} ${styles.heroSmall}`}>
          <div className={styles.heroGlow} aria-hidden="true" />
          <div className={styles.container}>
            <Breadcrumb items={crumbs} />
            <div className={styles.heroGrid}>
              <div className={styles.heroContent}>
                <span className={styles.eyebrow}>
                  {d.name.toLocaleUpperCase("tr-TR")} • SPOT {t.title.toLocaleUpperCase("tr-TR")}
                </span>
                <h1>
                  {d.name} İkinci El {t.title}
                </h1>
                <p className={styles.lead}>{intro[0]}</p>
                <div className={styles.actions}>
                  <a className={styles.primaryButton} href="#urunler">
                    {ts.count > 0 ? `Stoktaki ${ts.count} ürünü gör` : "Stok durumunu gör"}{" "}
                    <span aria-hidden="true">↓</span>
                  </a>
                  <a
                    className={styles.secondaryButton}
                    href={whatsappLink(`Merhaba, ${d.de} oturuyorum. İkinci el ${t.name} arıyorum.`)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    WhatsApp&apos;tan sor
                  </a>
                </div>
              </div>

              <aside className={styles.heroCard}>
                <span className={styles.cardLabel}>GÜNCEL STOK</span>
                <strong>{ts.count > 0 ? `${ts.count} adet ${t.name}` : "Şu an stokta yok"}</strong>
                <p>
                  {range ? `Fiyat aralığı: ${range}. ` : ""}
                  {d.name}, {whereFromStore(d)}.
                </p>
                <div className={styles.cardStats}>
                  <div>
                    <strong>{ts.count}</strong>
                    <span>Stokta</span>
                  </div>
                  <div>
                    <strong>~{d.km} km</strong>
                    <span>Mağazaya</span>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        </section>

        <section className={styles.section} id="urunler" aria-labelledby="urunler-baslik">
          <div className={styles.container}>
            <header className={styles.sectionHeader}>
              <div>
                <span className={styles.eyebrow}>STOKTAKİ ÜRÜNLER</span>
                <h2 id="urunler-baslik">Satıştaki ikinci el {t.name} ürünleri</h2>
              </div>
              <p>{intro[1]}</p>
            </header>
            {ts.products.length > 0 ? (
              <ProductGrid products={ts.products.slice(0, 12)} />
            ) : (
              <p className={styles.emptyNote}>
                Şu an listelenecek {t.name} yok. Aşağıdan haber ver bırakın ya da{" "}
                <a
                  href={whatsappLink(`Merhaba, ikinci el ${t.name} gelince haber verir misiniz? (${d.name})`)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  WhatsApp&apos;tan yazın
                </a>
                ; uygun ürün gelince ilk size dönelim.
              </p>
            )}
            <ProductAlertCta
              variant={ts.products.length > 0 ? "banner" : "inline"}
              defaultCategory={ts.category?.name ?? t.title}
              defaultQuery={t.name}
            />
            <div className={styles.actions}>
              <Link className={styles.secondaryButton} href={categoryPath(t.category)}>
                Konya ikinci el {t.name} kategorisi <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.softSection}`}>
          <div className={styles.container}>
            <div className={styles.contentGrid}>
              <article className={styles.copy}>
                <span className={styles.eyebrow}>ALIRKEN BAKIN</span>
                <h2>İkinci el {t.name} alırken kontrol listesi</h2>
                <ul className={styles.checkList}>
                  {t.checklist.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                <h3>Ölçü ve yerleşim</h3>
                <p>{t.sizeNote}</p>
                <h3>{d.ye} teslimat</h3>
                <p>{intro[2]}</p>
              </article>

              <aside className={styles.infoPanel}>
                <span className={styles.eyebrow}>{d.name.toLocaleUpperCase("tr-TR")}</span>
                <h2>Eskisini de alalım</h2>
                <p>
                  Yenisini alırken eski {t.name} ürününüzü değerinde alıp fiyattan düşebiliriz.
                </p>
                <div className={styles.infoLinks}>
                  <Link href={buyPath(d.slug)}>
                    <span>{d.name} eşya alımı</span>
                    <strong>Teklif al →</strong>
                  </Link>
                  <Link href={spotPath(d.slug)}>
                    <span>{d.name} spot eşya</span>
                    <strong>Tümü →</strong>
                  </Link>
                  <Link href={movingPath(d.slug)}>
                    <span>{d.name} nakliyat</span>
                    <strong>İncele →</strong>
                  </Link>
                </div>
              </aside>
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.sectionTight}`} aria-labelledby="ilgili">
          <div className={styles.container}>
            <span className={styles.eyebrow}>İLGİLİ ARAMALAR</span>
            <h2 id="ilgili" className={styles.tierTitle}>
              {d.de} diğer ikinci el ürünler
            </h2>
            <ul className={styles.chips}>
              {otherTypes.map((x) => (
                <li key={x.slug}>
                  <Link className={styles.chip} href={salePath(d.slug, x.slug)}>
                    {d.name} ikinci el {x.name}
                  </Link>
                </li>
              ))}
            </ul>
            <h2 className={styles.tierTitle}>Başka ilçede ikinci el {t.name}</h2>
            <ul className={styles.chips}>
              {otherDistricts.map((x) => (
                <li key={x.slug}>
                  <Link className={styles.chip} href={salePath(x.slug, t.slug)}>
                    {x.name} <small>~{x.km} km</small>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <FaqSection title={`${d.name} ikinci el ${t.name} hakkında sorular`} items={faq} />

        <NapBlock
          topic={`${d.name} ikinci el ${t.name}`}
          lastUpdated={store.lastUpdated}
          note={`İkinci el ${t.name} için mağazamıza gelebilir, telefonla arayabilir ya da WhatsApp'tan ürün videosu isteyebilirsiniz.`}
        />
      </div>
    </SiteChrome>
  );
}
