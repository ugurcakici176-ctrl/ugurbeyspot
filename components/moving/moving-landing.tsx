import Link from "next/link";

import MovingPlanner from "@/components/moving/moving-planner";
import SiteChrome from "@/components/site/site-chrome";
import { DEFAULT_SITE_SETTINGS } from "@/lib/default-content";
import {
  KONYA_DISTRICTS,
  MOVING_FAQ,
  MOVING_SERVICES,
  placeSuffix,
  type KonyaDistrict,
  type MovingService,
} from "@/lib/moving-data";
import { SITE_URL } from "@/lib/site-url";
import { buildTelUrl, buildWhatsappUrl } from "@/lib/utils";

import styles from "./moving-landing.module.css";

export const MOVING_HUB_PATH = "/nakliye";

export function districtPath(district: KonyaDistrict): string {
  return `${MOVING_HUB_PATH}/${district.slug}-evden-eve-nakliyat`;
}

export function servicePath(service: MovingService): string {
  return `${MOVING_HUB_PATH}/${service.slug}`;
}

export type MovingLandingVariant =
  | { kind: "hub" }
  | { kind: "service"; service: MovingService }
  | { kind: "district"; district: KonyaDistrict };

export function movingLandingCopy(variant: MovingLandingVariant) {
  if (variant.kind === "service") {
    const { service } = variant;
    return {
      path: servicePath(service),
      title: `${service.title} | Uğur Bey Spot`,
      h1: service.title,
      description: service.description,
      keywords: service.keywords,
      crumb: service.name,
    };
  }
  if (variant.kind === "district") {
    const { district } = variant;
    return {
      path: districtPath(district),
      title: `${district.name} Evden Eve Nakliyat ve Eşya Taşıma | Uğur Bey Spot`,
      h1: `${district.name} evden eve nakliyat`,
      description: `${district.name} (Konya) evden eve nakliyat ve parça eşya taşıma. Eşyalarını seç; araç, ekip ve süreyi anında gör, ücretsiz fiyat al.${district.central ? "" : ` Konya merkeze yaklaşık ${district.km} km.`}`,
      keywords: [
        `${district.name} evden eve nakliyat`,
        `${district.name} nakliyat`,
        `${district.name} ev taşıma`,
        `${district.name} eşya taşıma`,
        `Konya ${district.name} nakliye`,
      ],
      crumb: district.name,
    };
  }
  return {
    path: MOVING_HUB_PATH,
    title: "Konya Nakliyat ve Evden Eve Taşıma | Uğur Bey Spot",
    h1: "Konya'da taşınmanın kolay yolu",
    description:
      "Konya evden eve nakliyat, parça eşya, ofis ve şehirler arası taşıma. Eşyalarını seç; araç, ekip ve süreyi anında hesapla, ücretsiz fiyat al. İstemediğin eşyaları da değerinde alırız.",
    keywords: [
      "Konya nakliyat",
      "Konya evden eve nakliyat",
      "Konya nakliye",
      "Konya ev taşıma",
      "Konya eşya taşıma",
      "Konya nakliye fiyatları",
      "Konya parça eşya taşıma",
    ],
    crumb: "Nakliye",
  };
}

const STEPS = [
  { title: "Planla", text: "Hesaplayıcıda eşyalarını ve adresleri seç; hacim, araç ve ekip anında çıkar." },
  { title: "Fiyatını al", text: "Ekibimiz planını inceleyip seni arar, gerekirse görüntülü bakıp net fiyat verir." },
  { title: "Taşıyalım", text: "Belirlenen gün ekip gelir; sarar, söker, taşır ve yeni yerinde kurar." },
  { title: "Fazlayı alalım", text: "Götürmeyeceğin eşyaları taşımadan önce değerinde alırız; yük de fiyat da hafifler." },
];

const REASONS = [
  {
    title: "Taşınma + eşya alımı tek yerde",
    text: "Asıl işimiz ikinci el eşya. Eski koltuğu, buzdolabını yeni eve taşımak yerine bize sat; kalanını taşıyalım.",
  },
  {
    title: "Ne kadar araç, kaç kişi: belli",
    text: "Hesaplayıcı hacmi ve ekibi baştan gösterir; sürprizsiz, şeffaf bir plan.",
  },
  {
    title: "Beyaz eşyayı tanıyan ekip",
    text: "Her gün buzdolabı, çamaşır makinesi, koltuk taşıyan bir ekip; nasıl tutulacağını biliyoruz.",
  },
  {
    title: "Konya'nın içinden",
    text: "Karatay'daki mağazamızdan çıkıyoruz; merkez ilçelere hızlı, uzak ilçelere tarihli planla geliyoruz.",
  },
];

export default function MovingLanding({ variant }: { variant: MovingLandingVariant }) {
  const contact = DEFAULT_SITE_SETTINGS.contact;
  const copy = movingLandingCopy(variant);
  const pageUrl = `${SITE_URL}${copy.path}`;
  const phoneUrl = buildTelUrl(contact.phone);
  const whatsappUrl = buildWhatsappUrl(
    contact.whatsapp,
    variant.kind === "district"
      ? `Merhaba, ${variant.district.name} için nakliye fiyatı almak istiyorum.`
      : "Merhaba, nakliye için fiyat almak istiyorum.",
  );

  const service = variant.kind === "service" ? variant.service : undefined;
  const district = variant.kind === "district" ? variant.district : undefined;
  const faq = MOVING_FAQ;
  const driveMinutes = district && !district.central ? Math.round((district.km / 70) * 60 / 5) * 5 : undefined;

  const breadcrumb = [
    { name: "Ana Sayfa", item: SITE_URL },
    ...(variant.kind === "hub"
      ? [{ name: "Nakliye", item: pageUrl }]
      : [
          { name: "Nakliye", item: `${SITE_URL}${MOVING_HUB_PATH}` },
          { name: copy.crumb, item: pageUrl },
        ]),
  ];

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Service",
        "@id": `${pageUrl}#service`,
        name: copy.h1.replace(/^./, (c) => c.toLocaleUpperCase("tr-TR")),
        serviceType: service?.name ?? "Evden eve nakliyat",
        description: copy.description,
        url: pageUrl,
        provider: { "@id": `${SITE_URL}/#business` },
        areaServed: district
          ? { "@type": "AdministrativeArea", name: `${district.name}, Konya` }
          : service?.id === "sehirlerarasi"
            ? { "@type": "Country", name: "Türkiye" }
            : { "@type": "City", name: "Konya" },
        ...(variant.kind === "hub"
          ? {
              hasOfferCatalog: {
                "@type": "OfferCatalog",
                name: "Nakliye hizmetleri",
                itemListElement: MOVING_SERVICES.map((item) => ({
                  "@type": "Offer",
                  itemOffered: { "@type": "Service", name: item.name, url: `${SITE_URL}${servicePath(item)}` },
                })),
              },
            }
          : {}),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: breadcrumb.map((entry, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: entry.name,
          item: entry.item,
        })),
      },
      {
        "@type": "FAQPage",
        "@id": `${pageUrl}#faq`,
        mainEntity: faq.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: { "@type": "Answer", text: item.a },
        })),
      },
    ],
  };

  const otherServices = MOVING_SERVICES.filter((item) => item.id !== service?.id);
  const central = KONYA_DISTRICTS.filter((d) => d.central);
  const others = KONYA_DISTRICTS.filter((d) => !d.central).sort((a, b) => a.name.localeCompare(b.name, "tr"));

  return (
    <SiteChrome>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }}
      />

      <div className={styles.page}>
        {/* ---------------- Hero ---------------- */}
        <section className={styles.hero}>
          <div className={styles.container}>
            <nav className={styles.breadcrumb} aria-label="Sayfa yolu">
              {breadcrumb.map((entry, index) =>
                index < breadcrumb.length - 1 ? (
                  <span key={entry.name}>
                    <Link href={entry.item.replace(SITE_URL, "") || "/"}>{entry.name}</Link>
                    <i aria-hidden="true">/</i>
                  </span>
                ) : (
                  <span key={entry.name} aria-current="page">{entry.name}</span>
                ),
              )}
            </nav>

            <div className={styles.heroGrid}>
              <div className={styles.heroCopy}>
                <span className={styles.eyebrow}>
                  <b className={styles.pulse} aria-hidden="true" />
                  Uğur Bey Spot Nakliye
                </span>
                <h1>{copy.h1}</h1>
                <p className={styles.lead}>
                  {service
                    ? service.intro
                    : district
                      ? `${district.name} içinde ya da ${placeSuffix(district.name, "abl")} Konya'nın her yerine ev ve parça eşya taşıyoruz. Eşyalarını seç; araç, ekip ve süre anında çıksın.`
                      : "Evini, tek bir parçayı ya da ofisini taşı. Eşyalarını seç; kaç m³, hangi araç, kaç kişi ve kaç saat sürer anında gör. Fiyatı da ekibimiz netleştirsin."}
                </p>
                <div className={styles.heroActions}>
                  <a className={styles.primary} href="#planla">
                    Taşınmamı planla
                    <span aria-hidden="true">↓</span>
                  </a>
                  <a className={styles.secondary} href={phoneUrl}>
                    Hemen ara · {contact.phone}
                  </a>
                </div>
                <ul className={styles.badges}>
                  <li>Ücretsiz fiyat</li>
                  <li>31 ilçe + şehirler arası</li>
                  <li>Fazla eşyayı satın alırız</li>
                </ul>
              </div>

              <RouteArt
                from="Karatay"
                to={district && district.slug !== "karatay" ? district.name : service?.id === "sehirlerarasi" ? "Ankara" : "Selçuklu"}
              />
            </div>
          </div>
        </section>

        {/* ---------------- Planlayıcı ---------------- */}
        <section id="planla" className={styles.plannerSection}>
          <div className={styles.container}>
            <header className={styles.sectionHeader}>
              <span className={styles.eyebrowDark}>NAKLİYE HESAPLAYICI</span>
              <h2>Taşınmanı 1 dakikada planla</h2>
              <p>Seçtikçe sağdaki kamyon dolar; hacim, araç, ekip ve süre anında güncellenir.</p>
            </header>
            <MovingPlanner
              initialService={service?.id}
              initialDistrict={district?.slug}
              sourcePage={copy.path}
            />
          </div>
        </section>

        {/* ---------------- İlçe bilgisi ---------------- */}
        {district && (
          <section className={styles.section}>
            <div className={styles.container}>
              <div className={styles.districtGrid}>
                <div>
                  <span className={styles.eyebrowDark}>{district.name.toLocaleUpperCase("tr-TR")}</span>
                  <h2>{placeSuffix(district.name, "loc")} taşınırken</h2>
                  <p className={styles.bodyText}>{district.note}</p>
                  <p className={styles.bodyText}>
                    {district.central
                      ? `${district.name} içi ve ${placeSuffix(district.name, "abl")} Konya'nın diğer merkez ilçelerine taşımalarda araç ve ekip aynı gün planlanabilir. Parça eşya taşımaları için de geliyoruz.`
                      : `${district.name}, mağazamızın bulunduğu Karatay'a yaklaşık ${district.km} km. ${district.name} ile Konya merkez arasında ya da ${district.name} içinde evden eve nakliyat ve parça eşya taşıma yapıyoruz.`}
                  </p>
                </div>
                <dl className={styles.districtFacts}>
                  <div>
                    <dt>Mağazaya uzaklık</dt>
                    <dd>{district.central ? "Şehir içi" : `~${district.km} km`}</dd>
                  </div>
                  <div>
                    <dt>Yol süresi</dt>
                    <dd>{driveMinutes ? `~${driveMinutes} dk` : "15–30 dk"}</dd>
                  </div>
                  <div>
                    <dt>Planlama</dt>
                    <dd>{district.km <= 60 ? "Aynı gün mümkün" : "Tarihli plan"}</dd>
                  </div>
                </dl>
              </div>
              {district.neighborhoods && (
                <div className={styles.neighborhoods}>
                  <h3>{placeSuffix(district.name, "loc")} sık taşındığımız mahalleler</h3>
                  <ul>
                    {district.neighborhoods.map((name) => (
                      <li key={name}>{name}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>
        )}

        {/* ---------------- Hizmet maddeleri ---------------- */}
        {service && (
          <section className={styles.section}>
            <div className={styles.container}>
              <header className={styles.sectionHeader}>
                <span className={styles.eyebrowDark}>{service.name.toLocaleUpperCase("tr-TR")}</span>
                <h2>Bu hizmette neler var?</h2>
              </header>
              <ul className={styles.pointList}>
                {service.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* ---------------- Nasıl işler ---------------- */}
        <section className={styles.section}>
          <div className={styles.container}>
            <header className={styles.sectionHeader}>
              <span className={styles.eyebrowDark}>NASIL İŞLER</span>
              <h2>Dört adımda yeni evindesin</h2>
            </header>
            <ol className={styles.steps}>
              {STEPS.map((item, index) => (
                <li key={item.title}>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ---------------- Neden biz ---------------- */}
        <section className={styles.darkSection}>
          <div className={styles.container}>
            <header className={styles.sectionHeader}>
              <span className={styles.eyebrow}>NEDEN UĞUR BEY SPOT</span>
              <h2>Taşınırken eşyanın değerini bilen ekip</h2>
            </header>
            <div className={styles.reasons}>
              {REASONS.map((item) => (
                <article key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </article>
              ))}
            </div>
            <Link className={styles.sellLink} href="/esyani-sat">
              Götürmeyeceğin eşyalar için teklif al →
            </Link>
          </div>
        </section>

        {/* ---------------- Hizmetler ---------------- */}
        <section className={styles.section}>
          <div className={styles.container}>
            <header className={styles.sectionHeader}>
              <span className={styles.eyebrowDark}>HİZMETLER</span>
              <h2>{service ? "Diğer nakliye hizmetlerimiz" : "Ne taşımak istiyorsun?"}</h2>
            </header>
            <div className={styles.serviceLinks}>
              {otherServices.map((item) => (
                <Link key={item.id} href={servicePath(item)}>
                  <strong>{item.name}</strong>
                  <span>{item.short}</span>
                  <em aria-hidden="true">→</em>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* ---------------- İlçeler ---------------- */}
        <section className={styles.section}>
          <div className={styles.container}>
            <header className={styles.sectionHeader}>
              <span className={styles.eyebrowDark}>HİZMET BÖLGELERİ</span>
              <h2>Konya&apos;nın 31 ilçesinde nakliyat</h2>
            </header>
            <div className={styles.districtLinks}>
              {[...central, ...others].map((item) => (
                <Link
                  key={item.slug}
                  href={districtPath(item)}
                  data-central={item.central}
                  aria-current={item.slug === district?.slug ? "page" : undefined}
                >
                  {item.name}
                  {!item.central && <small>{item.km} km</small>}
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* ---------------- SSS ---------------- */}
        <section className={styles.section}>
          <div className={styles.container}>
            <header className={styles.sectionHeader}>
              <span className={styles.eyebrowDark}>SIKÇA SORULAN SORULAR</span>
              <h2>Nakliye hakkında merak edilenler</h2>
            </header>
            <div className={styles.faq}>
              {faq.map((item, index) => (
                <details key={item.q} open={index === 0}>
                  <summary>
                    {item.q}
                    <i aria-hidden="true">+</i>
                  </summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ---------------- CTA ---------------- */}
        <section className={styles.ctaSection}>
          <div className={styles.container}>
            <div className={styles.cta}>
              <div>
                <h2>Taşınma günün belli mi?</h2>
                <p>Takvimi erkenden ayıralım. Ara ya da WhatsApp&apos;tan yaz, 1 dakikada konuşalım.</p>
              </div>
              <div className={styles.ctaActions}>
                <a className={styles.primary} href={phoneUrl}>Hemen ara</a>
                <a className={styles.whatsapp} href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                  WhatsApp
                </a>
              </div>
            </div>
          </div>
        </section>
      </div>
    </SiteChrome>
  );
}

/** Hero görseli: iki nokta arasında yolda giden kamyon. */
function RouteArt({ from, to }: { from: string; to: string }) {
  return (
    <div className={styles.routeArt} aria-hidden="true">
      <svg viewBox="0 0 420 300" className={styles.routeSvg}>
        <defs>
          <path id="nakliye-rota" d="M60 230 C 130 230, 120 120, 210 130 S 300 60, 360 70" />
        </defs>
        <use href="#nakliye-rota" className={styles.routeShadow} />
        <use href="#nakliye-rota" className={styles.routeLine} />
        <g className={styles.pin} transform="translate(60 230)">
          <circle r="16" className={styles.pinHalo} />
          <circle r="8" fill="#181817" />
        </g>
        <g className={styles.pin} transform="translate(360 70)">
          <circle r="16" className={styles.pinHaloGold} />
          <circle r="8" fill="#e2b100" />
        </g>
        <g className={styles.miniTruck}>
          <rect x="-22" y="-14" width="28" height="20" rx="3" fill="#fff" stroke="#181817" strokeWidth="2.5" />
          <path d="M6 -8h9l7 7v7H6z" fill="#181817" />
          <circle cx="-13" cy="8" r="4" fill="#181817" />
          <circle cx="13" cy="8" r="4" fill="#181817" />
          <animateMotion dur="6s" repeatCount="indefinite" rotate="auto" keyPoints="0;1;1" keyTimes="0;0.8;1" calcMode="spline" keySplines=".45 0 .25 1;0 0 1 1">
            <mpath href="#nakliye-rota" />
          </animateMotion>
        </g>
      </svg>
      <span className={styles.fromLabel}>{from}</span>
      <span className={styles.toLabel}>{to}</span>
      <div className={styles.artCard}>
        <small>Örnek plan · 2+1</small>
        <strong>~20 m³ · Kamyon · 4 kişi</strong>
      </div>
    </div>
  );
}
