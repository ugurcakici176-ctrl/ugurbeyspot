"use client";

/**
 * Mobil menü (tam ekran çekmece).
 * - Üstte marka + canlı "Açık / Kapalı" durumu + kapat
 * - Arama çubuğu, hızlı eylemler (WhatsApp, Ara, Çek-Gönder, Yol tarifi)
 * - İkonlu, açıklamalı bağlantılar; sırayla beliren animasyon; aktif sayfa vurgusu
 * - Bölge kısayolları, favori/sepet sayaçları, teklif + hesap alanı (slot)
 * - Sağa kaydırarak kapatma, odak tuzağı, kapanınca odağı geri verme, azaltılmış hareket desteği
 */

import Image from "next/image";
import Link from "next/link";
import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useSyncExternalStore,
} from "react";

import Icon from "@/components/ui/icon";
import type { ContactSettings, WorkingHour } from "@/lib/types";
import { buildTelUrl, buildWhatsappUrl } from "@/lib/utils";

import styles from "./mobile-menu.module.css";

export interface MobileMenuItem {
  href: string;
  label: string;
}

interface MobileMenuProps {
  open: boolean;
  onClose: () => void;
  pathname: string;
  items: MobileMenuItem[];
  siteName: string;
  logoUrl: string;
  logoAlt: string;
  contact: ContactSettings;
  favoriteCount: number;
  cartCount: number;
  onSearch: () => void;
  ctaLabel?: string;
  onCta?: () => void;
  /** Giriş / hesap alanı (başlıktan gelir) */
  accountSlot?: ReactNode;
}

/* ------------------------------------------------------------------ */
/* Bağlantı ikonları ve alt satırları                                  */
/* ------------------------------------------------------------------ */

const ITEM_META: Record<string, { icon: string; hint: string }> = {
  "/": { icon: "home", hint: "Vitrin, fırsatlar, yeni gelenler" },
  "/urunler": { icon: "grid", hint: "Stoktaki ikinci el eşyalar" },
  "/konya-spot": { icon: "store", hint: "Konya'nın spotçusu" },
  "/esyani-sat": { icon: "tag", hint: "Fotoğraf gönder, teklif al" },
  "/nakliye": { icon: "truck", hint: "Evden eve, parça eşya taşıma" },
  "/hakkimizda": { icon: "heart-handshake", hint: "Biz kimiz" },
  "/iletisim": { icon: "map-pin", hint: "Adres, saatler, yol tarifi" },
};

const REGIONS = [
  { href: "/spot/selcuklu", label: "Selçuklu" },
  { href: "/spot/meram", label: "Meram" },
  { href: "/spot/karatay", label: "Karatay" },
  { href: "/bolgeler", label: "Tüm bölgeler" },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/* ------------------------------------------------------------------ */
/* Canlı saat (dakikada bir) — render sırasında Date.now kullanmadan   */
/* ------------------------------------------------------------------ */

function subscribeMinute(callback: () => void): () => void {
  const id = window.setInterval(callback, 30_000);
  document.addEventListener("visibilitychange", callback);
  return () => {
    window.clearInterval(id);
    document.removeEventListener("visibilitychange", callback);
  };
}

/** Dakika hassasiyetinde anlık değer (aynı dakikada aynı sayı → gereksiz render yok). */
function minuteSnapshot(): number {
  return Math.floor(Date.now() / 60_000);
}

function serverSnapshot(): number | null {
  return null;
}

/* ------------------------------------------------------------------ */
/* Çalışma saatleri → açık / kapalı                                    */
/* ------------------------------------------------------------------ */

const DAY_NAMES = ["pazar", "pazartesi", "salı", "çarşamba", "perşembe", "cuma", "cumartesi"];
const DAY_SHORT = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];

type DayHours = { open: number; close: number } | null;

/** Varsayılan: Pzt–Cmt 08:00–19:00, Pazar kapalı */
const DEFAULT_WEEK: DayHours[] = [null, ...Array.from({ length: 6 }, () => ({ open: 480, close: 1140 }))];

function toMinutes(value?: string): number | null {
  const match = /^(\d{1,2})[:.](\d{2})/.exec(value?.trim() ?? "");
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function dayIndex(label: string): number[] {
  const text = label.toLocaleLowerCase("tr-TR").trim();
  const exact = DAY_NAMES.indexOf(text);
  if (exact >= 0) return [exact];
  // "Pazartesi - Cumartesi" gibi aralıklar
  const parts = text.split(/\s*[-–—]\s*/);
  if (parts.length === 2) {
    const from = DAY_NAMES.indexOf(parts[0]);
    const to = DAY_NAMES.indexOf(parts[1]);
    if (from >= 0 && to >= 0) {
      const out: number[] = [];
      for (let d = from; ; d = (d + 1) % 7) {
        out.push(d);
        if (d === to) break;
      }
      return out;
    }
  }
  return [];
}

function buildWeek(hours: WorkingHour[] | undefined): DayHours[] {
  if (!hours?.length) return DEFAULT_WEEK;
  const week: (DayHours | undefined)[] = Array(7).fill(undefined);
  for (const row of hours) {
    const days = dayIndex(row.dayLabel ?? "");
    const open = toMinutes(row.openingTime);
    const close = toMinutes(row.closingTime);
    for (const d of days) {
      week[d] = row.isClosed || open === null || close === null ? null : { open, close };
    }
  }
  // Hiç gün eşleşmediyse varsayılana dön
  if (week.every((d) => d === undefined)) return DEFAULT_WEEK;
  return week.map((d, i) => (d === undefined ? DEFAULT_WEEK[i] : d));
}

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

function storeStatus(week: DayHours[], minute: number): { open: boolean; text: string } {
  // Türkiye saati (UTC+3, yaz saati yok)
  const local = new Date(minute * 60_000 + 3 * 3600_000);
  const day = local.getUTCDay();
  const now = local.getUTCHours() * 60 + local.getUTCMinutes();
  const today = week[day];

  if (today && now >= today.open && now < today.close) {
    const left = today.close - now;
    return {
      open: true,
      text: left <= 60 ? `Açık · ${left} dk sonra kapanıyor` : `Açık · ${hhmm(today.close)}'a kadar`,
    };
  }
  if (today && now < today.open) {
    return { open: false, text: `Kapalı · bugün ${hhmm(today.open)}'de açılır` };
  }
  for (let i = 1; i <= 7; i++) {
    const d = (day + i) % 7;
    const next = week[d];
    if (next) {
      return { open: false, text: `Kapalı · ${i === 1 ? "yarın" : DAY_SHORT[d]} ${hhmm(next.open)}'de açılır` };
    }
  }
  return { open: false, text: "Kapalı" };
}

/* ------------------------------------------------------------------ */

export default function MobileMenu({
  open,
  onClose,
  pathname,
  items,
  siteName,
  logoUrl,
  logoAlt,
  contact,
  favoriteCount,
  cartCount,
  onSearch,
  ctaLabel,
  onCta,
  accountSlot,
}: MobileMenuProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const dragRef = useRef<{ x: number; y: number; t: number; active: boolean; locked: boolean } | null>(null);

  const minute = useSyncExternalStore(subscribeMinute, minuteSnapshot, serverSnapshot);
  const status = minute === null ? null : storeStatus(buildWeek(contact.workingHours), minute);

  const whatsappUrl = buildWhatsappUrl(contact.whatsapp || contact.phone, "Merhaba, sitenizden yazıyorum.");
  const telUrl = contact.phone ? buildTelUrl(contact.phone) : "";
  const mapsUrl =
    contact.googleMapsUrl?.trim() ||
    "https://www.google.com/maps/search/?api=1&query=U%C4%9Fur%20Bey%20Spot%20Konya";

  /* Odak: açılınca kapat düğmesine, kapanınca açan öğeye */
  useEffect(() => {
    if (!open) return;
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    const id = window.setTimeout(() => closeRef.current?.focus({ preventScroll: true }), 60);
    return () => {
      window.clearTimeout(id);
      const el = returnFocusRef.current;
      if (el && document.contains(el)) el.focus({ preventScroll: true });
    };
  }, [open]);

  /* Odak tuzağı */
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Tab" || !sheetRef.current) return;
      const focusables = sheetRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  /* Sağa kaydırarak kapatma (dikey kaydırmayı bozmadan) */
  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse") return;
    dragRef.current = { x: event.clientX, y: event.clientY, t: event.timeStamp, active: false, locked: false };
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    const sheet = sheetRef.current;
    if (!drag || !sheet || drag.locked) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.active) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        drag.locked = true; // dikey kaydırma: dokunma
        return;
      }
      if (dx > 12 && dx > Math.abs(dy) * 1.4) {
        drag.active = true;
        sheet.dataset.dragging = "true";
      } else {
        return;
      }
    }
    const offset = Math.max(0, dx);
    sheet.style.setProperty("--drag", `${offset}px`);
    sheet.style.setProperty("--drag-p", String(Math.min(1, offset / sheet.clientWidth)));
  }

  function endDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    const sheet = sheetRef.current;
    dragRef.current = null;
    if (!drag || !sheet || !drag.active) return;
    const dx = event.clientX - drag.x;
    const velocity = dx / Math.max(1, event.timeStamp - drag.t);
    delete sheet.dataset.dragging;
    sheet.style.removeProperty("--drag");
    sheet.style.removeProperty("--drag-p");
    if (dx > sheet.clientWidth * 0.32 || velocity > 0.6) {
      if (navigator.vibrate) navigator.vibrate(8);
      onClose();
    }
  }

  return (
    <div
      id="mobile-site-menu"
      className={styles.root}
      data-open={open ? "true" : undefined}
      aria-hidden={!open}
      inert={!open}
    >
      <div className={styles.scrim} onClick={onClose} aria-hidden="true" />

      <div
        ref={sheetRef}
        className={styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-label="Site menüsü"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div className={styles.glow} aria-hidden="true" />

        {/* Üst şerit */}
        <div className={styles.top}>
          <Link href="/" prefetch={false} className={styles.brand} onClick={onClose}>
            <span className={styles.logo}>
              <Image src={logoUrl} alt={logoAlt} width={40} height={40} />
            </span>
            <span className={styles.brandText}>
              <strong>{siteName}</strong>
              {status ? (
                <small className={styles.status} data-open={status.open ? "true" : undefined}>
                  <i aria-hidden="true" />
                  {status.text}
                </small>
              ) : (
                <small className={styles.status}>Konya spot eşya</small>
              )}
            </span>
          </Link>

          <button ref={closeRef} type="button" className={styles.close} onClick={onClose} aria-label="Menüyü kapat">
            <Icon name="x" size={20} />
          </button>
        </div>

        <div className={styles.scroll}>
          {/* Arama */}
          <button
            type="button"
            className={`${styles.search} ${styles.reveal}`}
            style={{ "--i": 0 } as CSSProperties}
            onClick={onSearch}
          >
            <Icon name="search" size={18} />
            <span>Buzdolabı, koltuk, televizyon ara…</span>
          </button>

          {/* Hızlı eylemler */}
          <div className={`${styles.quick} ${styles.reveal}`} style={{ "--i": 1 } as CSSProperties}>
            {whatsappUrl && (
              <a href={whatsappUrl} target="_blank" rel="noopener" className={styles.quickItem} data-tone="wa">
                <span className={styles.quickIcon}>
                  <Icon name="message-circle" size={20} />
                </span>
                WhatsApp
              </a>
            )}
            {telUrl && (
              <a href={telUrl} className={styles.quickItem} data-tone="call">
                <span className={styles.quickIcon}>
                  <Icon name="phone" size={19} />
                </span>
                Ara
              </a>
            )}
            <Link href="/#cek-gonder" prefetch={false} className={styles.quickItem} data-tone="snap" onClick={onClose}>
              <span className={styles.quickIcon}>
                <Icon name="camera" size={19} />
              </span>
              Çek-Gönder
            </Link>
            <a href={mapsUrl} target="_blank" rel="noopener" className={styles.quickItem} data-tone="map">
              <span className={styles.quickIcon}>
                <Icon name="map-pin" size={19} />
              </span>
              Yol tarifi
            </a>
          </div>

          {/* Bağlantılar */}
          <nav aria-label="Mobil menü" className={styles.nav}>
            {items.map((item, index) => {
              const meta = ITEM_META[item.href] ?? { icon: "arrow-right", hint: "" };
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  className={`${styles.link} ${styles.reveal}`}
                  style={{ "--i": index + 2 } as CSSProperties}
                  aria-current={active ? "page" : undefined}
                  onClick={onClose}
                >
                  <span className={styles.linkIcon}>
                    <Icon name={meta.icon} size={19} />
                  </span>
                  <span className={styles.linkText}>
                    <strong>{item.label}</strong>
                    {meta.hint && <small>{meta.hint}</small>}
                  </span>
                  <span className={styles.linkArrow} aria-hidden="true">
                    <Icon name="arrow-right" size={17} />
                  </span>
                </Link>
              );
            })}
          </nav>

          {/* Bölgeler */}
          <div className={`${styles.regions} ${styles.reveal}`} style={{ "--i": items.length + 2 } as CSSProperties}>
            <span className={styles.label}>Bölgeler</span>
            <div className={styles.chips}>
              {REGIONS.map((region) => (
                <Link
                  key={region.href}
                  href={region.href}
                  prefetch={false}
                  className={styles.chip}
                  aria-current={isActive(pathname, region.href) ? "page" : undefined}
                  onClick={onClose}
                >
                  {region.label}
                </Link>
              ))}
            </div>
          </div>

          {/* Favori / sepet */}
          <div className={`${styles.pair} ${styles.reveal}`} style={{ "--i": items.length + 3 } as CSSProperties}>
            <Link href="/favoriler" prefetch={false} className={styles.pairItem} onClick={onClose}>
              <Icon name="heart" size={18} />
              Favorilerim
              {favoriteCount > 0 && <b key={favoriteCount}>{favoriteCount}</b>}
            </Link>
            <Link href="/sepet" prefetch={false} className={styles.pairItem} onClick={onClose}>
              <Icon name="shopping-bag" size={18} />
              Sepet
              {cartCount > 0 && <b key={cartCount}>{cartCount}</b>}
            </Link>
          </div>

          {ctaLabel && onCta && (
            <button
              type="button"
              className={`${styles.cta} ${styles.reveal}`}
              style={{ "--i": items.length + 4 } as CSSProperties}
              onClick={onCta}
            >
              <span>{ctaLabel}</span>
              <Icon name="arrow-right" size={18} />
            </button>
          )}

          {accountSlot && (
            <div className={`${styles.account} ${styles.reveal}`} style={{ "--i": items.length + 5 } as CSSProperties}>
              {accountSlot}
            </div>
          )}

          <p className={styles.hint} aria-hidden="true">
            Kapatmak için sağa kaydırın
          </p>
        </div>
      </div>
    </div>
  );
}
