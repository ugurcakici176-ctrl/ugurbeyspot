import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import styles from "@/components/local-seo/local-seo.module.css";
import { Breadcrumb, FaqSection, JsonLd, NapBlock } from "@/components/local-seo/parts";
import SellCtaButton from "@/components/site/sell-cta-button";
import SiteChrome from "@/components/site/site-chrome";
import { buyDescription, buyFaq, buyIntro, buyTitle, whereFromStore } from "@/lib/local-seo/content";
import {
  DISTRICTS_SORTED,
  PRODUCT_TYPES,
  buyPath,
  findDistrict,
  movingPath,
  parseBuySlug,
  spotPath,
  whatsappLink,
} from "@/lib/local-seo/data";
import { getStoreSummary } from "@/lib/local-seo/live";
import { breadcrumbLd, faqLd, storeLd, webPageLd } from "@/lib/local-seo/schema";
import { pageOpenGraph, pageTwitter } from "@/lib/seo";
import { absoluteUrl, SITE_URL } from "@/lib/site-url";

type Props = { params: Promise<{ slug: string }> };

export const revalidate = 3600;
export const dynamicParams = false;

export function generateStaticParams() {
  return DISTRICTS_SORTED.map((d) => ({ slug: buyPath(d.slug).replace("/esya-alan/", "") }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const d = parseBuySlug(slug);
  if (!d) return {};
  const title = buyTitle(d);
  const description = buyDescription(d);
  const path = buyPath(d.slug);
  return {
    title: { absolute: title },
    description,
    keywords: [
      `${d.name} spot eşya alanlar`,
      `${d.name} ikinci el eşya alan yerler`,
      `${d.name} spotçu`,
      "spot eşya alan Konya",
      "ev eşyası alan yerler Konya",
    ],
    alternates: { canonical: path },
    openGraph: pageOpenGraph({ url: path, title, description }),
    twitter: pageTwitter({ title, description }),
  };
}

const STEPS = [
  {
    title: "Fotoğraf gönderin",
    text: "Eşyanın birkaç fotoğrafını, marka-modelini ve çalışma durumunu WhatsApp'tan ya da formdan iletin.",
  },
  {
    title: "Ön fiyatı konuşalım",
    text: "Fotoğraflara bakıp ön fiyat söylüyoruz. Toplu eşyada hepsine birlikte teklif veriyoruz.",
  },
  {
    title: "Yerinde bakalım",
    text: "Uygun gün ve saatte adrese gelip eşyayı görüyor, son fiyatı yerinde netleştiriyoruz.",
  },
  {
    title: "Söküp taşıyalım",
    text: "Anlaşırsak eşyayı kendi ekibimizle söküp taşıyoruz; ödeme teslim alırken yapılır.",
  },
];

export default async function BuyLandingPage({ params }: Props) {
  const { slug } = await params;
  const d = parseBuySlug(slug);
  if (!d) notFound();

  const store = await getStoreSummary();
  const path = buyPath(d.slug);
  const title = buyTitle(d);
  const description = buyDescription(d);
  const intro = buyIntro(d);
  const faq = buyFaq(d);
  const neighbors = d.neighbors.map(findDistrict).filter((x) => x !== null);
  const crumbs = [
    { name: "Ana Sayfa", path: "/" },
    { name: `${d.name} Spot`, path: spotPath(d.slug) },
    { name: "Eşya Alımı", path },
  ];

  const service = {
    "@type": "Service",
    "@id": `${absoluteUrl(path)}#service`,
    name: `${d.name} spot ve ikinci el eşya alımı`,
    serviceType: "İkinci el eşya alımı",
    provider: { "@id": `${SITE_URL}/#business` },
    areaServed: { "@type": "AdministrativeArea", name: `${d.name}, Konya` },
    url: absoluteUrl(path),
  };

  return (
    <SiteChrome>
      <JsonLd
        graph={[
          webPageLd(path, title, description),
          breadcrumbLd(crumbs),
          faqLd(path, faq),
          storeLd([d.name, "Konya"]),
          service,
        ]}
      />

      <div className={styles.page}>
        <section className={`${styles.hero} ${styles.heroSmall}`}>
          <div className={styles.heroGlow} aria-hidden="true" />
          <div className={styles.container}>
            <Breadcrumb items={crumbs} />
            <div className={styles.heroGrid}>
              <div className={styles.heroContent}>
                <span className={styles.eyebrow}>{d.name.toLocaleUpperCase("tr-TR")} • EŞYA ALIMI</span>
                <h1>
                  {d.de} Spot Eşya Alanlar
                  <span> – Eşyanızı Uğur Bey Spot Alsın</span>
                </h1>
                <p className={styles.lead}>{intro[0]}</p>
                <div className={styles.actions}>
                  <SellCtaButton className={styles.primaryButton}>
                    Fotoğraf gönder, teklif al <span aria-hidden="true">→</span>
                  </SellCtaButton>
                  <a
                    className={styles.secondaryButton}
                    href={whatsappLink(`Merhaba, ${d.de} satmak istediğim eşyalar var.`)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    WhatsApp&apos;tan yaz
                  </a>
                </div>
              </div>

              <aside className={styles.heroCard}>
                <span className={styles.cardLabel}>{d.name.toLocaleUpperCase("tr-TR")} İÇİN</span>
                <strong>Evden alım, söküm ve taşıma bizden</strong>
                <p>
                  {d.name}, {whereFromStore(d)}. Mesafe yaklaşıktır.
                </p>
                <div className={styles.cardStats}>
                  <div>
                    <strong>Fotoğrafla</strong>
                    <span>Ön fiyat</span>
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

        <section className={styles.section} aria-labelledby="nasil">
          <div className={styles.container}>
            <header className={styles.sectionHeader}>
              <div>
                <span className={styles.eyebrow}>NASIL SATILIR?</span>
                <h2 id="nasil">{d.de} eşyanızı 4 adımda satın</h2>
              </div>
              <p>{intro[1]}</p>
            </header>
            <ol className={styles.steps}>
              {STEPS.map((step) => (
                <li key={step.title}>
                  <strong>{step.title}</strong>
                  <span>{step.text}</span>
                </li>
              ))}
            </ol>
            <div className={styles.actions}>
              <Link className={styles.primaryButton} href="/esyani-sat">
                Eşyanı Sat sayfasına git <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.softSection}`}>
          <div className={styles.container}>
            <div className={styles.contentGrid}>
              <article className={styles.copy}>
                <span className={styles.eyebrow}>NELER ALIYORUZ?</span>
                <h2>Spotçuya hangi eşyalar satılır?</h2>
                <p>{intro[2]}</p>
                <ul className={styles.checkList}>
                  {PRODUCT_TYPES.map((t) => (
                    <li key={t.slug}>İkinci el {t.name}</li>
                  ))}
                </ul>
                <h3>Taşınıyorsanız</h3>
                <p>
                  Satmayacağınız eşyaları da taşımamızı isterseniz{" "}
                  <Link href={movingPath(d.slug)}>{d.name} evden eve nakliyat</Link> sayfasından hacmi
                  hesaplayıp talep bırakabilirsiniz; alım ve taşıma aynı gün planlanabilir.
                </p>
              </article>

              <aside className={styles.infoPanel}>
                <span className={styles.eyebrow}>{d.name.toLocaleUpperCase("tr-TR")}</span>
                <h2>Almak mı istiyorsunuz?</h2>
                <p>Mağazadaki güncel spot ürünleri {d.name} sayfasında görün.</p>
                <div className={styles.infoLinks}>
                  <Link href={spotPath(d.slug)}>
                    <span>{d.name} spot eşya</span>
                    <strong>Ürünler →</strong>
                  </Link>
                  <Link href="/esyani-sat">
                    <span>Eşyanı Sat formu</span>
                    <strong>Git →</strong>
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
          <section className={`${styles.section} ${styles.sectionTight}`} aria-labelledby="komsu">
            <div className={styles.container}>
              <span className={styles.eyebrow}>YAKIN BÖLGELER</span>
              <h2 id="komsu" className={styles.tierTitle}>
                Komşu ilçelerde eşya alımı
              </h2>
              <ul className={styles.chips}>
                {neighbors.map((n) => (
                  <li key={n.slug}>
                    <Link className={styles.chip} href={buyPath(n.slug)}>
                      {n.name} eşya alımı <small>~{n.km} km</small>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        <FaqSection title={`${d.de} eşya satmak hakkında sorular`} items={faq} />

        <NapBlock
          topic={`${d.name} eşya satışı`}
          lastUpdated={store.lastUpdated}
          note={`Eşyanızı satmak için mağazamıza fotoğrafla gelebilir, arayabilir ya da WhatsApp'tan yazabilirsiniz. ${d.delivery}`}
        />
      </div>
    </SiteChrome>
  );
}
