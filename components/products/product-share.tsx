"use client";

import { useEffect, useId, useRef, useState } from "react";

import Icon from "@/components/ui/icon";
import { trackGa4Event } from "@/lib/analytics";
import { ROUTES } from "@/lib/constants";
import { absoluteUrl } from "@/lib/site-url";
import type { Product } from "@/lib/types";

import styles from "./product-share.module.css";

type ShareMethod = "native" | "whatsapp" | "copy_link" | "facebook";

async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Aşağıdaki eski yönteme düş.
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

/**
 * Paylaş butonu: destekleyen cihazlarda sistem paylaşım sayfasını açar,
 * diğerlerinde WhatsApp / bağlantı kopyalama / Facebook seçenekli küçük menü.
 */
export default function ProductShare({
  product,
}: {
  product: Pick<Product, "id" | "slug" | "title" | "shortDescription">;
}) {
  const [open, setOpen] = useState(false);
  const [alignLeft, setAlignLeft] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "done" | "fail">("idle");
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  const url = absoluteUrl(ROUTES.product(product.slug));
  const text = product.shortDescription || product.title;
  const whatsappHref = `https://wa.me/?${new URLSearchParams({
    text: `${product.title}\n${url}`,
  }).toString()}`;
  const facebookHref = `https://www.facebook.com/sharer/sharer.php?${new URLSearchParams({
    u: url,
  }).toString()}`;

  function track(method: ShareMethod): void {
    trackGa4Event("share", {
      method,
      content_type: "product",
      item_id: product.id,
    });
  }

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent): void {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }

    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (copyState === "idle") return;
    const timeoutId = window.setTimeout(() => setCopyState("idle"), 2200);
    return () => window.clearTimeout(timeoutId);
  }, [copyState]);

  async function handleTrigger(): Promise<void> {
    const data: ShareData = { title: product.title, text, url };

    if (typeof navigator.share === "function" && (!navigator.canShare || navigator.canShare(data))) {
      try {
        await navigator.share(data);
        track("native");
        return;
      } catch (reason: unknown) {
        // Kullanıcı vazgeçti: menüyü açma.
        if (reason instanceof DOMException && reason.name === "AbortError") return;
      }
    }

    // Menü sağa hizalı açılır; solda yer yoksa sola hizalanır (mobilde taşmasın).
    const rect = triggerRef.current?.getBoundingClientRect();
    setAlignLeft(rect ? rect.right - 250 < 8 : false);
    setOpen((value) => !value);
  }

  async function handleCopy(): Promise<void> {
    const ok = await copyText(url);
    setCopyState(ok ? "done" : "fail");
    if (ok) track("copy_link");
  }

  return (
    <div className={styles.root} ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => void handleTrigger()}
      >
        <Icon name="share" size={18} />
        <span>Paylaş</span>
      </button>

      {open && (
        <div
          className={`${styles.popover} ${alignLeft ? styles.popoverLeft : ""}`}
          id={menuId} role="menu" aria-label="Ürünü paylaş">
          <a
            role="menuitem"
            className={styles.option}
            href={whatsappHref}
            target="_blank"
            rel="noreferrer"
            onClick={() => {
              track("whatsapp");
              setOpen(false);
            }}
          >
            <span className={`${styles.optionIcon} ${styles.optionIconWa}`}>
              <Icon name="message-circle" size={17} />
            </span>
            WhatsApp&apos;ta paylaş
          </a>

          <button
            role="menuitem"
            type="button"
            className={styles.option}
            onClick={() => void handleCopy()}
          >
            <span className={styles.optionIcon}>
              <Icon name={copyState === "done" ? "check" : "link"} size={17} />
            </span>
            <span aria-live="polite">{copyState === "done"
                ? "Kopyalandı"
                : copyState === "fail"
                  ? "Kopyalanamadı"
                  : "Bağlantıyı kopyala"}</span>
          </button>

          <a
            role="menuitem"
            className={styles.option}
            href={facebookHref}
            target="_blank"
            rel="noreferrer"
            onClick={() => {
              track("facebook");
              setOpen(false);
            }}
          >
            <span className={`${styles.optionIcon} ${styles.optionIconFb}`}>
              <Icon name="facebook" size={17} />
            </span>
            Facebook&apos;ta paylaş
          </a>
        </div>
      )}
    </div>
  );
}
