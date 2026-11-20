"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import ProductCard from "@/components/products/product-card";
import SiteChrome from "@/components/site/site-chrome";
import Icon from "@/components/ui/icon";
import { useCart } from "@/hooks/use-cart";
import { useFavorites } from "@/hooks/use-favorites";
import { useSiteSettings } from "@/hooks/use-site-settings";
import { ROUTES } from "@/lib/constants";
import { getProducts } from "@/lib/products";
import { absoluteUrl } from "@/lib/site-url";
import type { Product } from "@/lib/types";
import { buildWhatsappUrl, formatCurrency } from "@/lib/utils";

import styles from "./favorites-page.module.css";

export default function FavoritesPageClient() {
  const { items, ready, remove } = useFavorites();
  const { settings } = useSiteSettings();
  const { addItem } = useCart();
  const [live, setLive] = useState<Product[] | null>(null);
  const [added, setAdded] = useState(false);

  // Güncel fiyat ve satış durumu canlı veriden okunur.
  useEffect(() => {
    let active = true;
    getProducts({ includePassive: true })
      .then((products) => {
        if (active) setLive(products);
      })
      .catch(() => {
        if (active) setLive([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const products = useMemo(() => {
    if (!live) return [];
    const byId = new Map(live.map((product) => [product.id, product]));
    return items
      .map((item) => byId.get(item.productId))
      .filter((product): product is Product => Boolean(product) && product?.status !== "passive");
  }, [items, live]);

  // Silinmiş/yayından kalkmış ürünler listeden sessizce düşer.
  const missing = live ? items.filter((item) => !products.some((p) => p.id === item.productId)) : [];
  const available = products.filter(
    (product) => product.status === "active" && product.stockStatus !== "out_of_stock",
  );
  const total = available.reduce((sum, product) => sum + product.price, 0);

  const whatsappUrl = buildWhatsappUrl(
    settings.contact.whatsapp,
    [
      "Merhaba, favorilerimdeki şu ürünler hakkında bilgi almak istiyorum:",
      ...available.map(
        (product) => `• ${product.title} (${formatCurrency(product.price)}) ${absoluteUrl(ROUTES.product(product.slug))}`,
      ),
    ].join("\n"),
  );

  function addAllToCart(): void {
    for (const product of available) {
      const image = [...product.images].sort((a, b) => a.sortOrder - b.sortOrder)[0];
      addItem({
        productId: product.id,
        slug: product.slug,
        title: product.title,
        price: product.price,
        imageUrl: image?.url,
      });
    }
    setAdded(true);
  }

  const loading = !ready || live === null;

  return (
    <SiteChrome>
      <section className={styles.page}>
        <div className="site-container">
          <header className={styles.hero}>
            <div>
              <h1>Favorilerim</h1>
              <p>
                Beğendiğiniz ürünler bu cihazda saklanır. İkinci el ürünler tek
                adet olduğu için ilgilendiklerinizi beklemeden sorun.
              </p>
            </div>

            {available.length > 0 && (
              <div className={styles.summary}>
                <span>{available.length} ürün · toplam</span>
                <strong>{formatCurrency(total)}</strong>
                <div className={styles.actions}>
                  {whatsappUrl && (
                    <a className={styles.primary} href={whatsappUrl} target="_blank" rel="noreferrer">
                      <Icon name="message-circle" size={18} />
                      Hepsini WhatsApp&apos;tan sor
                    </a>
                  )}
                  <button type="button" className={styles.secondary} onClick={addAllToCart} disabled={added}>
                    <Icon name={added ? "check" : "shopping-bag"} size={17} />
                    {added ? "Teklif sepetine eklendi" : "Hepsini teklif sepetine ekle"}
                  </button>
                </div>
              </div>
            )}
          </header>

          {loading && (
            <div className={styles.skeleton} aria-label="Yükleniyor">
              {[0, 1, 2].map((item) => (
                <span key={item} />
              ))}
            </div>
          )}

          {!loading && products.length === 0 && (
            <div className={styles.empty}>
              <span className={styles.emptyIcon}>
                <Icon name="heart" size={30} />
              </span>
              <h2>Henüz favoriniz yok</h2>
              <p>Ürünlerdeki kalbe dokunarak beğendiklerinizi buraya ekleyin.</p>
              <Link className={styles.primary} href={ROUTES.products}>
                Ürünleri keşfet
                <Icon name="arrow-right" size={18} />
              </Link>
            </div>
          )}

          {!loading && products.length > 0 && (
            <div className="product-grid">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}

          {!loading && missing.length > 0 && (
            <div className={styles.missing}>
              <p>
                {missing.length} favori ürün artık satışta değil.
              </p>
              <button type="button" onClick={() => missing.forEach((item) => remove(item.productId))}>
                Listeden temizle
              </button>
            </div>
          )}
        </div>
      </section>
    </SiteChrome>
  );
}
