import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import styles from "@/components/local-seo/local-seo.module.css";
import { Breadcrumb, FaqSection, JsonLd, NapBlock, ProductGrid } from "@/components/local-seo/parts";
import SiteChrome from "@/components/site/site-chrome";
import { spotDescription, spotFaq, spotIntro, spotTitle, whereFromStore } from "@/lib/local-seo/content";
import {
  DISTRICTS_SORTED,
  SPOT_SYNONYMS,
  buyPath,
  categoryPath,
  findDistrict,
  movingPath,
  salePath,
  spotPath,
  whatsappLink,
} from "@/lib/local-seo/data";
import { getStoreSummary, priceRangeText } from "@/lib/local-seo/live";
import { breadcrumbLd, faqLd, storeLd, webPageLd } from "@/lib/local-seo/schema";
import { pageOpenGraph, pageTwitter } from "@/lib/seo";

type Props = { params: Promise<{ ilce: string }> };

export const revalidate = 3600;
export const dynamicParams = false;

export function generateStaticParams() {
  return DISTRICTS_SORTED.map((d) => ({ ilce: d.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { ilce } = await params;
  const d = findDistrict(ilce);
  if (!d) return {};
  const summary = await getStoreSummary();
  const title = spotTitle(d);
  const description = spotDescription(d, summary.total);
  const path = spotPath(d.slug);
  return {
    title: { absolute: title },
    description,
    keywords: [`${d.name} spot`, ...SPOT_SYNONYMS.map((s) => `${d.name} ${s}`), "Konya spot"],
    alternates: { canonical: path },
    openGraph: pageOpenGraph({ url: path, title, description }),
    twitter: pageTwitter({ title, description }),
  };
}

export default async function SpotDistrictPage({ params }: Props) {
  const { ilce } = await params;
  const d = findDistrict(ilce);
  if (!d) notFound();

  const summary = await getStoreSummary();
  const path = spotPath(d.slug);
  const title = spotTitle(d);
  const description = spotDescription(d, summary.total);
  const intro = spotIntro(d, summary.total);
  const faq = spotFaq(d);
  const neighbors = d.neighbors.map(findDistrict).filter((x) => x !== null);
  const hasSalePages = d.tier !== "diger";
  const crumbs = [
    { name: "Ana Sayfa", path: "/" },
    { name: "Bölgeler", path: "/bolgeler" },
    { name: `${d.name} Spot`, path },
  ];

  return (
    <SiteChrome>
      <JsonLd
        graph={[
          webPageLd(path, title, description),
          breadcrumbLd(crumbs),
          faqLd(path, faq),
          storeLd([d.name, ...neighbors.map((n) => n.name), "Konya"]),
        ]}
      />

      <div className={styles.page}>
        <section className={`${styles.hero} ${styles.heroSmall}`}>
          <div className={styles.heroGlow} aria-hidden="true" />
          <div className={styles.container}>
            <Breadcrumb items={crumbs} />
            <div className={styles.heroGrid}>
              <div className={styles.heroContent}>
                <span className={styles.eyebrow}>KONYA • {d.name.toLocaleUpperCase("tr-TR")} SPOT</span>
                <h1>
                  {d.name} Spot Eşya
                  <span> – Spotçu Uğur Bey</span>
                </h1>
                <p className={styles.lead}>{intro[0]}</p>
                <div className={styles.actions}>
                  <a className={styles.primaryButton} href="#urunler">
                    Satıştaki ürünler <span aria-hidden="true">↓</span>
                  </a>
                  <a
                    className={styles.secondaryButton}
                    href={whatsappLink(`Merhaba, ${d.de} oturuyorum. Spot eşya hakkında bilgi almak istiyorum.`)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    WhatsApp&apos;tan sor
                  </a>
                  <Link className={styles.secondaryButton} href={buyPath(d.slug)}>
                    Eşyamı satmak istiyorum
                  </Link>
                </div>
              </div>

              <aside className={styles.heroCard}>
                <span className={styles.cardLabel}>{d.name.toLocaleUpperCase("tr-TR")} İÇİN</span>
                <strong>{d.slug === "karatay" ? "Mağazamız Karatay'da" : `Mağazamıza ${d.time}`}</strong>
                <p>{whereFromStore(d)[0].toLocaleUpperCase("tr-TR") + whereFromStore(d).slice(1)}. Mesafe ve süre yaklaşıktır, trafiğe göre değişir.</p>
                <div className={styles.cardStats}>
                  <div>
                    <strong>{summary.total > 0 ? summary.total : "—"}</strong>
                    <span>Satıştaki ürün</span>
                  </div>
                  <div>
                    <strong>~{d.km} km</strong>
                    <span>Karatay mağazasına</span>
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
                <span className={styles.eyebrow}>GÜNCEL STOK</span>
                <h2 id="urunler-baslik">{d.de} spot eşya: satıştaki ürünler</h2>
              </div>
              <p>{intro[2]}</p>
            </header>
            {summary.products.length > 0 ? (
              <ProductGrid products={summary.products.slice(0, 8)} />
            ) : (
              <p className={styles.emptyNote}>
                Şu an listelenecek ürün yok. Aradığınız ürünü WhatsApp&apos;tan yazın, uygun ürün gelince
                haber verelim.
              </p>
            )}
            <div className={styles.actions}>
              <Link className={styles.primaryButton} href="/urunler">
                Tüm ürünleri gör <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.softSection}`} aria-labelledby="kategoriler">
          <div className={styles.container}>
            <header className={styles.sectionHeader}>
              <div>
                <span className={styles.eyebrow}>KATEGORİLER</span>
                <h2 id="kategoriler">{d.de} ikinci el ne arıyorsunuz?</h2>
              </div>
              <p>
                Ürün grubunu seçin; stoktaki ürünleri, fiyat aralığını ve alırken bakılacakları
                görün.
              </p>
            </header>
            <ul className={styles.linkGrid}>
              {summary.types.map((ts) => {
                const href = hasSalePages ? salePath(d.slug, ts.type.slug) : categoryPath(ts.type.category);
                const range = priceRangeText(ts.price);
                return (
                  <li key={ts.type.slug}>
                    <Link className={styles.linkCard} href={href}>
                      <strong>
                        {hasSalePages ? `${d.name} ikinci el ${ts.type.name}` : `İkinci el ${ts.type.name}`}
                      </strong>
                      <span>
                        {ts.count > 0
                          ? `Stokta ${ts.count} ürün${range ? ` · ${range}` : ""}`
                          : "Şu an stokta yok · gelince haber verelim"}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.container}>
            <div className={styles.contentGrid}>
              <article className={styles.copy}>
                <span className={styles.eyebrow}>{d.name.toLocaleUpperCase("tr-TR")} SPOTÇU</span>
                <h2>{d.de} spot eşya alırken ve satarken</h2>
                <p>{intro[1]}</p>
                <p>
                  Satmak istediğiniz eşya varsa{" "}
                  <Link href={buyPath(d.slug)}>{d.name} spot eşya alanlar</Link> sayfasında süreci adım adım
                  anlattık. Taşınıyorsanız{" "}
                  <Link href={movingPath(d.slug)}>{d.name} evden eve nakliyat</Link> hizmetimizle eşyanın
                  bir kısmını satıp kalanını taşıyabilirsiniz.
                </p>

                {d.neighborhoods.length > 0 && (
                  <>
                    <h3>{d.name} mahallelerinden mağazamıza yaklaşık mesafe</h3>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th scope="col">Mahalle</th>
                          <th scope="col">Mesafe</th>
                          <th scope="col">Süre</th>
                        </tr>
                      </thead>
                      <tbody>
                        {d.neighborhoods.map((n) => (
                          <tr key={n.name}>
                            <td>{n.name}</td>
                            <td>{n.km === 0 ? "—" : `~${n.km} km`}</td>
                            <td>{n.time}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}
              </article>

              <aside className={styles.infoPanel}>
                <span className={styles.eyebrow}>HIZLI ERİŞİM</span>
                <h2>{d.name} için</h2>
                <p>Satmak, almak ya da taşımak: hepsi tek mağazada.</p>
                <div className={styles.infoLinks}>
                  <Link href={buyPath(d.slug)}>
                    <span>Eşyamı satmak istiyorum</span>
                    <strong>Teklif al →</strong>
                  </Link>
                  <Link href={movingPath(d.slug)}>
                    <span>{d.name} evden eve nakliyat</span>
                    <strong>İncele →</strong>
                  </Link>
                  <Link href="/konya-spot">
                    <span>Konya spot eşya</span>
                    <strong>Rehber →</strong>
                  </Link>
                  <Link href="/bolgeler">
                    <span>Tüm bölgeler</span>
                    <strong>Gör →</strong>
                  </Link>
                </div>
              </aside>
            </div>
          </div>
        </section>

        {neighbors.length > 0 && (
          <section className={`${styles.section} ${styles.sectionTight} ${styles.softSection}`} aria-labelledby="komsu">
            <div className={styles.container}>
              <span className={styles.eyebrow}>YAKIN BÖLGELER</span>
              <h2 id="komsu" className={styles.tierTitle}>
                {d.name} çevresinde spot eşya
              </h2>
              <ul className={styles.chips}>
                {neighbors.map((n) => (
                  <li key={n.slug}>
                    <Link className={styles.chip} href={spotPath(n.slug)}>
                      {n.name} spot <small>~{n.km} km</small>
                    </Link>
                  </li>
                ))}
                <li>
                  <Link className={`${styles.chip} ${styles.chipStrong}`} href="/bolgeler">
                    Tüm bölgeler
                  </Link>
                </li>
              </ul>
            </div>
          </section>
        )}

        <FaqSection title={`${d.name} spot eşya hakkında sorular`} items={faq} />

        <NapBlock
          topic={`${d.name} spot eşya`}
          lastUpdated={summary.lastUpdated}
          note={`${d.de} spot eşya almak ya da satmak için mağazamıza gelebilir, telefonla arayabilir ya da WhatsApp'tan fotoğraf gönderebilirsiniz. ${d.delivery}`}
        />
      </div>
    </SiteChrome>
  );
}
