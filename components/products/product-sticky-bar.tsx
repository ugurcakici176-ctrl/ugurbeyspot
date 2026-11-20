"use client";

import { type RefObject, useEffect, useState } from "react";

import Icon from "@/components/ui/icon";
import { trackPhoneClick, trackWhatsAppClick } from "@/lib/analytics";
import { ROUTES } from "@/lib/constants";
import { DEFAULT_SITE_SETTINGS } from "@/lib/default-content";
import { absoluteUrl } from "@/lib/site-url";
import type { Product } from "@/lib/types";
import { buildTelUrl, buildWhatsappUrl, formatCurrency } from "@/lib/utils";

import styles from "./product-sticky-bar.module.css";

const BODY_CLASS = "has-product-bar";
const MOBILE_QUERY = "(max-width: 820px)";

/**
 * Mobilde (≤820px) ana butonlar ekrandan çıkınca alttan kayan çubuk:
 * fiyat + Ara + WhatsApp. Satılmış üründe "Benzerini sor" gösterir.
 */
export default function ProductStickyBar({
  product,
  soldOut,
  phone,
  whatsapp,
  targetRef,
}: {
  product: Product;
  soldOut: boolean;
  phone?: string;
  whatsapp?: string;
  targetRef: RefObject<HTMLElement | null>;
}) {
  const [pastTarget, setPastTarget] = useState(false);
  const [mobile, setMobile] = useState(false);
  const visible = pastTarget && mobile;

  const phoneNumber = phone?.trim() || DEFAULT_SITE_SETTINGS.contact.phone;
  const whatsappNumber = whatsapp?.trim() || DEFAULT_SITE_SETTINGS.contact.whatsapp;
  const url = absoluteUrl(ROUTES.product(product.slug));

  const message = soldOut
    ? `Merhaba, sitenizdeki ${product.title} ürünü satılmış görünüyor. Benzer bir ürününüz var mı?\nÜrün linki: ${url}`
    : `Merhaba, ${product.title} ürünü hakkında bilgi almak istiyorum.\nÜrün linki: ${url}\nFiyat: ${formatCurrency(product.price)}`;

  const whatsappHref = whatsappNumber ? buildWhatsappUrl(whatsappNumber, message) : "";
  const telHref = phoneNumber ? buildTelUrl(phoneNumber) : "";

  useEffect(() => {
    const query = window.matchMedia(MOBILE_QUERY);
    const update = () => setMobile(query.matches);
    const timeoutId = window.setTimeout(update, 0);

    query.addEventListener("change", update);
    return () => {
      window.clearTimeout(timeoutId);
      query.removeEventListener("change", update);
    };
  }, []);

  useEffect(() => {
    const target = targetRef.current;
    if (!target || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        // Sadece buton yukarı doğru çıktığında göster (sayfa başında değil).
        setPastTarget(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      // Kök alana aşağı doğru dev bir pay eklenir: buton ekranın altında
      // beklerken "görünür" sayılır, hızlı kaydırmada da geçiş kaçmaz.
      { threshold: 0, rootMargin: "0px 0px 100000px 0px" },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [targetRef]);

  useEffect(() => {
    const body = document.body;
    body.classList.toggle(BODY_CLASS, visible);

    return () => body.classList.remove(BODY_CLASS);
  }, [visible]);

  if (!telHref && !whatsappHref) {
    return null;
  }

  return (
    <div
      className={`${styles.bar} ${visible ? styles.isVisible : ""}`}
      aria-hidden={!visible}
      inert={!visible}
    >
      <div className={styles.price}>
        <small>{product.title}</small>
        {soldOut ? (
          <strong className={styles.sold}>Satıldı</strong>
        ) : (
          <strong>{formatCurrency(product.price)}</strong>
        )}
      </div>

      <div className={styles.actions}>
        {telHref && (
          <a
            className={`${styles.button} ${styles.call}`}
            href={telHref}
            onClick={() => trackPhoneClick(phoneNumber)}
          >
            <Icon name="phone" size={18} />
            Ara
          </a>
        )}
        {whatsappHref && (
          <a
            className={`${styles.button} ${styles.whatsapp}`}
            href={whatsappHref}
            target="_blank"
            rel="noreferrer"
            onClick={() => trackWhatsAppClick(whatsappNumber)}
          >
            <Icon name="message-circle" size={18} />
            {soldOut ? "Benzerini sor" : "WhatsApp"}
          </a>
        )}
      </div>
    </div>
  );
}
