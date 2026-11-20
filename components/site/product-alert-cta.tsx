"use client";

import { useState } from "react";

import ProductAlertModal from "@/components/site/product-alert-modal";
import Icon from "@/components/ui/icon";

import styles from "./product-alert-cta.module.css";

/**
 * "Aradığınızı bulamadınız mı?" çağrısı. Ürün talebi penceresini açar.
 * inline: boş arama sonucunun altında; banner: ürün listesinin sonunda.
 */
export default function ProductAlertCta({
  variant = "banner",
  defaultCategory,
  defaultQuery,
}: {
  variant?: "inline" | "banner";
  defaultCategory?: string;
  defaultQuery?: string;
}) {
  const [open, setOpen] = useState(false);
  const query = defaultQuery?.trim();

  return (
    <>
      <aside className={styles.cta} data-variant={variant}>
        <span className={styles.icon} aria-hidden="true">
          <Icon name="bell" size={22} />
        </span>
        <div className={styles.text}>
          <h2>
            Aradığınızı <em>bulamadınız mı?</em>
          </h2>
          <p>
            {variant === "inline" && query
              ? `“${query}” gelince ilk size haber verelim; her gün yeni ürün giriyor.`
              : "Ne aradığınızı bırakın, uygun ürün mağazaya girince sizi ilk biz arayalım."}
          </p>
        </div>
        <button
          type="button"
          className={styles.button}
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
        >
          <Icon name="bell" size={18} />
          Haber ver
        </button>
      </aside>

      <ProductAlertModal
        open={open}
        onClose={() => setOpen(false)}
        initialCategory={defaultCategory}
        initialQuery={query}
      />
    </>
  );
}
