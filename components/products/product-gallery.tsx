"use client";

import { useRef, useState } from "react";

import FavoriteButton from "@/components/products/favorite-button";
import ProductLightbox from "@/components/products/product-lightbox";
import Icon from "@/components/ui/icon";
import type { ImageAsset, Product } from "@/lib/types";

import styles from "./product-gallery.module.css";

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Ürün galerisi. Masaüstünde büyük görsel + küçük resimler; mobilde (≤820px)
 * kaydırmalı karusel + noktalar. Görsele tıklayınca tam ekran görüntüleyici açılır.
 */
export default function ProductGallery({
  product,
  images,
  discount,
  soldOut,
}: {
  product: Product;
  images: ImageAsset[];
  discount: number;
  soldOut: boolean;
}) {
  const [selected, setSelected] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const count = images.length;
  const current = Math.min(selected, Math.max(0, count - 1));

  function isCarousel(track: HTMLDivElement): boolean {
    return track.scrollWidth > track.clientWidth + 1;
  }

  function scrollTrackTo(index: number, smooth: boolean): void {
    const track = trackRef.current;
    if (!track || !isCarousel(track)) return;

    track.scrollTo({
      left: index * track.clientWidth,
      behavior: smooth && !prefersReducedMotion() ? "smooth" : "instant",
    });
  }

  function select(index: number): void {
    const next = (index + count) % count;
    setSelected(next);
    scrollTrackTo(next, true);
  }

  function handleTrackScroll(): void {
    const track = trackRef.current;
    if (!track || !isCarousel(track)) return;

    const index = Math.round(track.scrollLeft / track.clientWidth);
    if (index !== current && index >= 0 && index < count) setSelected(index);
  }

  function handleLightboxClose(index: number): void {
    setLightboxIndex(null);
    setSelected(index);
    scrollTrackTo(index, false);
  }

  return (
    <div className={styles.gallery}>
      <div className={`${styles.stage} ${soldOut ? styles.isSoldOut : ""}`}>
        {count > 0 ? (
          <div
            ref={trackRef}
            className={styles.track}
            onScroll={handleTrackScroll}
          >
            {images.map((image, index) => (
              <button
                key={image.id}
                type="button"
                className={`${styles.slide} ${index === current ? styles.isActive : ""}`}
                onClick={() => setLightboxIndex(index)}
                aria-label={`Görseli büyüt (${index + 1} / ${count})`}
              >
                <img
                  src={image.url}
                  alt={image.alt || product.title}
                  width={image.width}
                  height={image.height}
                  loading={index === 0 ? "eager" : "lazy"}
                  fetchPriority={index === 0 ? "high" : undefined}
                  decoding="async"
                  draggable={false}
                />
              </button>
            ))}
          </div>
        ) : (
          <span className="product-placeholder product-placeholder--large">
            <Icon name="package" size={54} />
          </span>
        )}

        {soldOut ? (
          <span className={styles.ribbon} aria-label="Bu ürün satıldı">
            Satıldı
          </span>
        ) : (
          (product.isNew || discount > 0) && (
            <div className={`product-gallery__badges ${styles.badges}`}>
              {product.isNew && <span className="badge">Yeni</span>}
              {discount > 0 && (
                <span className="badge badge--accent">%{discount}</span>
              )}
            </div>
          )
        )}

        <div className={styles.favoriteSlot}>
          <FavoriteButton product={product} variant="floating" />
        </div>

        {count > 0 && (
          <span className={styles.zoomHint} aria-hidden="true">
            <Icon name="zoom-in" size={17} />
            <span>Büyütmek için tıklayın</span>
          </span>
        )}

        {count > 1 && (
          <>
            <button
              type="button"
              className={`${styles.arrow} ${styles.arrowPrev}`}
              onClick={() => select(current - 1)}
              aria-label="Önceki görsel"
            >
              <Icon name="chevron-left" size={22} />
            </button>
            <button
              type="button"
              className={`${styles.arrow} ${styles.arrowNext}`}
              onClick={() => select(current + 1)}
              aria-label="Sonraki görsel"
            >
              <Icon name="chevron-right" size={22} />
            </button>

            <div className={styles.dots} aria-hidden="true">
              {images.map((image, index) => (
                <span
                  key={image.id}
                  className={index === current ? styles.isActive : undefined}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {count > 1 && (
        <div className={styles.thumbs}>
          {images.map((image, index) => (
            <button
              type="button"
              key={image.id}
              className={index === current ? styles.isActive : undefined}
              onClick={() => select(index)}
              aria-label={`${index + 1}. görseli göster`}
              aria-current={index === current ? "true" : undefined}
            >
              <img
                src={image.url}
                alt={image.alt || product.title}
                loading="lazy"
                decoding="async"
                draggable={false}
              />
            </button>
          ))}
        </div>
      )}

      {lightboxIndex !== null && count > 0 && (
        <ProductLightbox
          images={images}
          startIndex={lightboxIndex}
          title={product.title}
          onClose={handleLightboxClose}
        />
      )}
    </div>
  );
}
