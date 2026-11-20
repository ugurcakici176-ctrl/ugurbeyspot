"use client";

import Link from "next/link";
import { useEffect, useMemo, useSyncExternalStore } from "react";

import Icon from "@/components/ui/icon";
import { ROUTES } from "@/lib/constants";
import {
  getServerRecentlyViewed,
  readRecentlyViewed,
  recordRecentlyViewed,
  subscribeRecentlyViewed,
} from "@/lib/recently-viewed";
import type { Product } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";

import styles from "./recently-viewed.module.css";

/**
 * Ürün sayfası açıldığında ürünü "son bakılanlar"a yazar ve mevcut ürün hariç
 * listeyi yatay şerit olarak gösterir. Liste boşsa hiçbir şey çizmez.
 */
export default function RecentlyViewed({ product }: { product: Product }) {
  const items = useSyncExternalStore(
    subscribeRecentlyViewed,
    readRecentlyViewed,
    getServerRecentlyViewed,
  );

  useEffect(() => {
    recordRecentlyViewed(product);
  }, [product]);

  const visible = useMemo(
    () => items.filter((item) => item.id !== product.id),
    [items, product.id],
  );

  if (visible.length === 0) {
    return null;
  }

  return (
    <section className={styles.section} aria-labelledby="recently-viewed-title">
      <div className={styles.head}>
        <div>
          <span className="eyebrow">GEÇMİŞİNİZ</span>
          <h2 id="recently-viewed-title">
            Son <em>baktığınız</em> ürünler
          </h2>
        </div>
        <span className={styles.count}>{visible.length} ürün</span>
      </div>

      <ul className={styles.track}>
        {visible.map((item) => (
          <li key={item.id} className={styles.item}>
            <Link href={ROUTES.product(item.slug)} className={styles.card}>
              <span className={styles.media}>
                {item.image ? (
                  <img src={item.image} alt={item.title} loading="lazy" decoding="async" />
                ) : (
                  <Icon name="package" size={30} />
                )}
              </span>
              <span className={styles.title}>{item.title}</span>
              <span className={styles.price}>{formatCurrency(item.price)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
