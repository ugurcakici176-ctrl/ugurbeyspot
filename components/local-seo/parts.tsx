import Link from "next/link";
import { Fragment } from "react";

import ProductCard from "@/components/products/product-card";
import {
  DIRECTIONS_URL,
  STORE,
  STORE_ADDRESS_LINE,
  whatsappLink,
} from "@/lib/local-seo/data";
import { formatDateTr } from "@/lib/local-seo/live";
import { ldScript, type Faq } from "@/lib/local-seo/schema";
import type { Product } from "@/lib/types";

import styles from "./local-seo.module.css";

export function JsonLd({ graph }: { graph: unknown[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldScript(graph) }} />;
}

export function Breadcrumb({ items }: { items: { name: string; path: string }[] }) {
  return (
    <nav className={styles.breadcrumb} aria-label="Sayfa yolu">
      {items.map((item, index) => {
        const last = index === items.length - 1;
        return (
          <Fragment key={item.path}>
            {index > 0 && <span aria-hidden="true">/</span>}
            {last ? <span aria-current="page">{item.name}</span> : <Link href={item.path}>{item.name}</Link>}
          </Fragment>
        );
      })}
    </nav>
  );
}

export function FaqSection({ title, items, lead }: { title: string; items: Faq[]; lead?: string }) {
  return (
    <section className={styles.section} aria-labelledby="sss">
      <div className={styles.container}>
        <header className={styles.faqHeader}>
          <span className={styles.eyebrow}>SIKÇA SORULAN SORULAR</span>
          <h2 id="sss">{title}</h2>
          {lead && <p>{lead}</p>}
        </header>
        <div className={styles.faqList}>
          {items.map((item, index) => (
            <details className={styles.faqItem} key={item.q}>
              <summary>
                <span>{String(index + 1).padStart(2, "0")}</span>
                {item.q}
                <i aria-hidden="true">+</i>
              </summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function ProductGrid({ products }: { products: Product[] }) {
  return (
    <div className={`product-grid ${styles.products}`}>
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}

/** Ad-adres-telefon, saatler, WhatsApp ve yol tarifi + son güncelleme. */
export function NapBlock({
  topic,
  lastUpdated,
  note,
}: {
  topic: string;
  lastUpdated: string;
  note: string;
}) {
  return (
    <section className={`${styles.section} ${styles.softSection}`} aria-label="Mağaza bilgileri">
      <div className={styles.container}>
        <div className={styles.nap}>
          <div className={styles.napCard}>
            <span className={styles.eyebrow}>MAĞAZA</span>
            <strong className={styles.napName}>{STORE.name}</strong>
            <address>{STORE_ADDRESS_LINE}</address>
            <p>{STORE.hoursText}</p>
            <div className={styles.napLinks}>
              <a href={`tel:${STORE.phoneE164}`}>{STORE.phoneDisplay}</a>
              <a
                href={whatsappLink(`Merhaba, ${topic} hakkında bilgi almak istiyorum.`)}
                target="_blank"
                rel="noopener noreferrer"
              >
                WhatsApp
              </a>
              <a href={DIRECTIONS_URL} target="_blank" rel="noopener noreferrer">
                Yol tarifi al →
              </a>
              <a href={STORE.instagram} target="_blank" rel="noopener noreferrer">
                Instagram {STORE.instagramHandle}
              </a>
            </div>
          </div>
          <div className={styles.copy}>
            <p className={styles.napNote}>{note}</p>
            <p className={styles.napNote}>
              Stok bilgisi mağaza kayıtlarından otomatik alınır. Son güncelleme:{" "}
              <time dateTime={lastUpdated}>{formatDateTr(lastUpdated)}</time>.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
