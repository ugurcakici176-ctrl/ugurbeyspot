"use client";

/**
 * Talep sayfaları (hızlı teklif, satış, nakliye, ürün talebi) için ortak
 * "gelen kutusu / CRM" parçaları. Yalnız bu dört sayfa kullanır; genel
 * bileşenler components/admin/ui altında.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";

import { buildAdminWhatsappHref } from "@/components/admin/admin-form-utils";
import { useAdminBadges } from "@/components/admin/shell/badges";
import { getStatusMeta, useToast, type StatusKind } from "@/components/admin/ui";
import Icon from "@/components/ui/icon";
import { ROUTES } from "@/lib/constants";
import type { AttributionData, LeadAttribution } from "@/lib/types";
import { buildTelUrl } from "@/lib/utils";

import styles from "./lead-kit.module.css";

/* ---------------------------------------------------------
   Yardımcılar
--------------------------------------------------------- */

export function getErrorMessage(reason: unknown, fallback: string): string {
  return reason instanceof Error && reason.message ? reason.message : fallback;
}

export function normalizeSearch(value: string | undefined | null): string {
  return (value || "").trim().toLocaleLowerCase("tr-TR");
}

export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] || fullName.trim();
}

export function initials(fullName: string): string {
  return (
    fullName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.slice(0, 1).toLocaleUpperCase("tr-TR"))
      .join("") || "MT"
  );
}

/** wa.me bağlantısı; numara geçersizse boş döner. */
export function whatsappLink(phone: string, text?: string): string {
  const base = buildAdminWhatsappHref(phone);
  if (!base) return "";
  return text ? `${base}?${new URLSearchParams({ text }).toString()}` : base;
}

const dateTime = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatDateTime(iso: string | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) || date.getTime() === 0 ? "—" : dateTime.format(date);
}

/* Zaman: render içinde Date.now() yok → dakikalık dış depo */
function subscribeMinute(onChange: () => void) {
  const id = window.setInterval(onChange, 30_000);
  return () => window.clearInterval(id);
}
const getMinute = () => Math.floor(Date.now() / 60_000);
const getServerMinute = () => 0;

/** Şu anki zaman (ms), dakikada bir güncellenir; sunucuda 0. */
export function useNowMs(): number {
  return useSyncExternalStore(subscribeMinute, getMinute, getServerMinute) * 60_000;
}

export function relativeTime(iso: string | undefined, nowMs: number): string {
  if (!iso) return "";
  const time = new Date(iso).getTime();
  if (!nowMs || Number.isNaN(time) || time === 0) return "";
  const minutes = Math.max(0, Math.round((nowMs - time) / 60_000));
  if (minutes < 1) return "şimdi";
  if (minutes < 60) return `${minutes} dk önce`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} sa önce`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} gün önce`;
  return new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short" }).format(new Date(time));
}

/* ---------------------------------------------------------
   Veri yükleme
--------------------------------------------------------- */

/** ?id=<kayıt> ile gelinirse o kaydı açmak için (yalnız istemcide, olay/söz içinde okunur). */
function readRequestedId(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("id");
}

/**
 * Firestore listesini yükler. setState yalnız söz (promise) geri çağrılarında
 * çalışır; efekt gövdesinde senkron setState yok.
 */
export function useRequestList<T extends { id: string }>(fetcher: () => Promise<T[]>, errorText: string) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const run = useCallback(
    () =>
      fetcher().then(
        (next) => {
          setItems(next);
          setError(null);
          setLoading(false);
          return next;
        },
        (reason: unknown) => {
          console.error(errorText, reason);
          setError(getErrorMessage(reason, errorText));
          setLoading(false);
          return null;
        },
      ),
    [fetcher, errorText],
  );

  useEffect(() => {
    let active = true;
    void run().then((next) => {
      if (!active || !next) return;
      const wanted = readRequestedId();
      if (wanted && next.some((item) => item.id === wanted)) setOpenId(wanted);
    });
    return () => {
      active = false;
    };
  }, [run]);

  /** silent: tabloyu iskelete çevirmeden arka planda yenile (kaydet sonrası). */
  const reload = useCallback(
    (silent = false) => {
      if (!silent) setLoading(true);
      return run();
    },
    [run],
  );

  /** Kaydı yeniden çekmeden yerinde günceller (kaydet sonrası anında görünüm). */
  const patch = useCallback((id: string, changes: Partial<T>) => {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...changes } : item)));
  }, []);

  const removeLocal = useCallback((id: string) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const open = items.find((item) => item.id === openId) ?? null;

  return { items, loading, error, reload, patch, removeLocal, open, openId, setOpenId };
}

/** Kaydet / sil sonrası: rozetleri yenile + bildirim. */
export function useLeadFeedback() {
  const toast = useToast();
  const { refresh } = useAdminBadges();
  return { toast, refreshBadges: refresh };
}

/* ---------------------------------------------------------
   Talepler arası gezinme (gelen kutusu sekmeleri)
--------------------------------------------------------- */

const REQUEST_LINKS = [
  { href: ROUTES.adminQuoteRequests, label: "Hızlı teklif", icon: "sparkles", badge: "quotes" },
  { href: ROUTES.adminSellRequests, label: "Satış", icon: "camera", badge: "sell" },
  { href: ROUTES.adminMovingRequests, label: "Nakliye", icon: "truck", badge: "moving" },
  { href: ROUTES.adminProductAlerts, label: "Ürün talebi", icon: "bell", badge: "alerts" },
] as const;

export function RequestsNav() {
  const pathname = usePathname();
  const { counts } = useAdminBadges();
  return (
    <nav className={styles.reqNav} aria-label="Talep türleri">
      {REQUEST_LINKS.map((link) => {
        const active = pathname === link.href;
        const count = counts[link.badge] ?? 0;
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`${styles.reqNavItem}${active ? ` ${styles.reqNavActive}` : ""}`}
            aria-current={active ? "page" : undefined}
          >
            <Icon name={link.icon} size={16} />
            <span>{link.label}</span>
            {count > 0 && (
              <b className={styles.reqNavCount} aria-label={`${count} yeni`}>
                {count}
              </b>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

/* ---------------------------------------------------------
   Liste hücreleri
--------------------------------------------------------- */

export function LeadCell({
  name,
  sub,
  isNew,
  thumb,
  icon,
}: {
  name: string;
  sub?: ReactNode;
  isNew?: boolean;
  thumb?: string;
  icon?: string;
}) {
  return (
    <span className={styles.leadCell}>
      {thumb ? (
        <img className={styles.leadThumb} src={thumb} alt="" loading="lazy" />
      ) : icon ? (
        <span className={`${styles.leadAvatar} ${styles.leadAvatarIcon}`} aria-hidden="true">
          <Icon name={icon} size={18} />
        </span>
      ) : (
        <span className={styles.leadAvatar} aria-hidden="true">
          {initials(name)}
        </span>
      )}
      <span className={styles.leadText}>
        <strong>
          {isNew && <i className={styles.newDot} aria-label="Yeni" />}
          {name || "İsimsiz"}
        </strong>
        {sub && <small>{sub}</small>}
      </span>
    </span>
  );
}

export function TimeCell({ iso, nowMs }: { iso: string; nowMs: number }) {
  return (
    <span className={styles.timeCell} title={formatDateTime(iso)}>
      {relativeTime(iso, nowMs) || formatDateTime(iso)}
    </span>
  );
}

/* ---------------------------------------------------------
   Detay parçaları
--------------------------------------------------------- */

export function ContactBar({
  phone,
  email,
  emailSubject,
  whatsappText,
}: {
  phone: string;
  email?: string;
  emailSubject?: string;
  whatsappText?: string;
}) {
  const toast = useToast();
  const wa = whatsappLink(phone, whatsappText);
  const tel = phone ? buildTelUrl(phone) : "";

  async function copy() {
    try {
      await navigator.clipboard.writeText(phone);
      toast.success("Telefon kopyalandı");
    } catch {
      toast.error("Kopyalanamadı");
    }
  }

  return (
    <div className={styles.contactBar}>
      {tel && (
        <a className={`${styles.contactBtn} ${styles.contactCall}`} href={tel}>
          <Icon name="phone" size={18} />
          <span>Ara</span>
        </a>
      )}
      {wa && (
        <a className={`${styles.contactBtn} ${styles.contactWa}`} href={wa} target="_blank" rel="noreferrer">
          <Icon name="message-circle" size={18} />
          <span>WhatsApp</span>
        </a>
      )}
      {email && (
        <a
          className={styles.contactBtn}
          href={`mailto:${email}${emailSubject ? `?subject=${encodeURIComponent(emailSubject)}` : ""}`}
        >
          <Icon name="mail" size={18} />
          <span>E-posta</span>
        </a>
      )}
      {phone && (
        <button type="button" className={styles.contactBtn} onClick={() => void copy()}>
          <Icon name="file-text" size={18} />
          <span>Kopyala</span>
        </button>
      )}
    </div>
  );
}

export function Section({
  title,
  meta,
  icon,
  children,
}: {
  title: string;
  meta?: ReactNode;
  icon?: string;
  children: ReactNode;
}) {
  return (
    <section className={styles.section}>
      <header className={styles.sectionHead}>
        <h3>
          {icon && <Icon name={icon} size={15} />}
          {title}
        </h3>
        {meta && <small>{meta}</small>}
      </header>
      {children}
    </section>
  );
}

export function Facts({ items }: { items: { label: string; value: ReactNode; wide?: boolean }[] }) {
  return (
    <dl className={styles.facts}>
      {items.map((item) => (
        <div key={item.label} className={item.wide ? styles.factWide : undefined}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Quote({ children }: { children: ReactNode }) {
  return <p className={styles.quote}>{children}</p>;
}

/**
 * Durum hattı: ana akış adımları + yan durumlar (kapatıldı, iptal…).
 * Tıklamak taslak durumu değiştirir; "Kaydet" ile yazılır.
 */
export function StatusPipeline<S extends string>({
  kind,
  flow,
  side = [],
  value,
  saved,
  onChange,
  disabled,
  labels,
}: {
  kind: StatusKind;
  flow: readonly S[];
  side?: readonly S[];
  value: S;
  saved: S;
  onChange: (status: S) => void;
  disabled?: boolean;
  /** STATUS_META'da olmayan durumlar için yerel etiket. */
  labels?: Partial<Record<S, string>>;
}) {
  const label = (status: S) => labels?.[status] ?? getStatusMeta(kind, status).label;
  const index = flow.indexOf(value);
  return (
    <div className={styles.pipeline}>
      <ol className={styles.pipeFlow} aria-label="Süreç adımları">
        {flow.map((status, i) => {
          const state = index < 0 ? "todo" : i < index ? "done" : i === index ? "current" : "todo";
          return (
            <li key={status} className={styles.pipeStep} data-state={state}>
              <button
                type="button"
                className={styles.pipeBtn}
                aria-pressed={value === status}
                disabled={disabled}
                onClick={() => onChange(status)}
              >
                <span className={styles.pipeDot} aria-hidden="true">
                  {state === "done" ? <Icon name="check" size={12} /> : i + 1}
                </span>
                <span className={styles.pipeLabel}>{label(status)}</span>
              </button>
            </li>
          );
        })}
      </ol>
      {side.length > 0 && (
        <div className={styles.pipeSide}>
          {side.map((status) => (
            <button
              key={status}
              type="button"
              className={styles.pipeSideBtn}
              data-tone={getStatusMeta(kind, status).tone}
              aria-pressed={value === status}
              disabled={disabled}
              onClick={() => onChange(value === status ? flow[0] : status)}
            >
              {label(status)}
            </button>
          ))}
        </div>
      )}
      {value !== saved && (
        <p className={styles.pipeDirty} role="status">
          <Icon name="alert-circle" size={14} /> Durum “{label(value)}” olacak — kaydetmeyi unutma.
        </p>
      )}
    </div>
  );
}

export interface TimelineEvent {
  label: string;
  at?: string;
  /** at yerine serbest metin (örn. "Cumartesi 09:00"). */
  text?: string;
  detail?: ReactNode;
  tone?: "default" | "gold" | "success" | "danger" | "info";
}

export function Timeline({ events, nowMs }: { events: TimelineEvent[]; nowMs: number }) {
  const shown = events.filter((event) => event.at || event.text);
  if (shown.length === 0) return null;
  return (
    <ol className={styles.timeline}>
      {shown.map((event, index) => (
        <li key={`${event.label}-${index}`} className={styles.tlItem} data-tone={event.tone ?? "default"}>
          <span className={styles.tlDot} aria-hidden="true" />
          <div className={styles.tlBody}>
            <strong>{event.label}</strong>
            <small>
              {event.at ? (
                <>
                  {formatDateTime(event.at)}
                  {relativeTime(event.at, nowMs) ? ` · ${relativeTime(event.at, nowMs)}` : ""}
                </>
              ) : (
                event.text
              )}
            </small>
            {event.detail && <p>{event.detail}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ---------------------------------------------------------
   Kaynak (reklam / UTM)
--------------------------------------------------------- */

export interface SourceSummary {
  label: string;
  tone: "ads" | "utm" | "ref" | "direct";
}

function touchOf(tracking: LeadAttribution | undefined): AttributionData | undefined {
  return tracking?.lastTouch ?? tracking?.firstTouch;
}

function referrerHost(value: string | undefined): string {
  if (!value) return "";
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return value;
  }
}

function summarizeTouch(touch: AttributionData | undefined): SourceSummary {
  if (!touch) return { label: "Doğrudan", tone: "direct" };
  if (touch.gclid || touch.gbraid || touch.wbraid) return { label: "Google Ads", tone: "ads" };
  if (touch.utmSource) {
    return {
      label: [touch.utmSource, touch.utmMedium].filter(Boolean).join(" / "),
      tone: /cpc|ppc|paid|ads/i.test(touch.utmMedium || "") ? "ads" : "utm",
    };
  }
  const host = referrerHost(touch.referrer);
  if (host) return { label: host, tone: "ref" };
  return { label: "Doğrudan", tone: "direct" };
}

function hasAdClick(touch: AttributionData | undefined): boolean {
  return Boolean(touch?.gclid || touch?.gbraid || touch?.wbraid);
}

/** Genel kaynak: herhangi bir temasta Google tıklama kimliği varsa "Google Ads". */
export function summarizeSource(tracking: LeadAttribution | undefined): SourceSummary {
  if (hasAdClick(tracking?.lastTouch) || hasAdClick(tracking?.firstTouch)) {
    return { label: "Google Ads", tone: "ads" };
  }
  return summarizeTouch(touchOf(tracking));
}

export function SourceTag({ tracking }: { tracking: LeadAttribution | undefined }) {
  const summary = summarizeSource(tracking);
  return (
    <span className={styles.sourceTag} data-tone={summary.tone}>
      {summary.tone === "ads" && <Icon name="megaphone" size={12} />}
      {summary.label}
    </span>
  );
}

function TouchRows({ touch }: { touch: AttributionData }) {
  const rows: { label: string; value?: string }[] = [
    { label: "Kaynak / ortam", value: [touch.utmSource, touch.utmMedium].filter(Boolean).join(" / ") },
    { label: "Kampanya", value: touch.utmCampaign },
    { label: "Anahtar kelime", value: touch.utmTerm },
    { label: "İçerik", value: touch.utmContent },
    {
      label: "Google tıklama",
      value: touch.gclid ? "gclid ✓" : touch.gbraid ? "gbraid ✓" : touch.wbraid ? "wbraid ✓" : undefined,
    },
    { label: "Giriş sayfası", value: touch.landingPage },
    { label: "Yönlendiren", value: referrerHost(touch.referrer) },
    { label: "Zaman", value: touch.capturedAt ? formatDateTime(touch.capturedAt) : undefined },
  ];
  return (
    <dl className={styles.facts}>
      {rows
        .filter((row) => row.value)
        .map((row) => (
          <div key={row.label} className={row.label === "Giriş sayfası" ? styles.factWide : undefined}>
            <dt>{row.label}</dt>
            <dd className={styles.breakAll}>{row.value}</dd>
          </div>
        ))}
    </dl>
  );
}

export function AttributionPanel({
  tracking,
  sourcePage,
}: {
  tracking: LeadAttribution | undefined;
  sourcePage?: string;
}) {
  const last = tracking?.lastTouch;
  const first = tracking?.firstTouch;
  const summary = summarizeSource(tracking);
  const showFirst =
    first && last && JSON.stringify(first) !== JSON.stringify(last) ? first : undefined;
  const single = last ?? first;

  return (
    <div className={styles.source}>
      <div className={styles.sourceHead}>
        <span className={styles.sourceBig} data-tone={summary.tone}>
          <Icon name={summary.tone === "ads" ? "megaphone" : summary.tone === "direct" ? "home" : "link"} size={16} />
          {summary.label}
        </span>
        {sourcePage && (
          <span className={styles.sourcePage}>
            Form: <code>{sourcePage}</code>
          </span>
        )}
      </div>
      {single ? (
        <>
          {showFirst && <p className={styles.sourceCaption}>Son temas</p>}
          <TouchRows touch={single} />
          {showFirst && (
            <>
              <p className={styles.sourceCaption}>İlk temas · {summarizeTouch(showFirst).label}</p>
              <TouchRows touch={showFirst} />
            </>
          )}
        </>
      ) : (
        <p className={styles.muted}>Reklam ya da kampanya bilgisi yok; ziyaretçi siteye doğrudan gelmiş.</p>
      )}
    </div>
  );
}

/* ---------------------------------------------------------
   Sayfa iskeleti
--------------------------------------------------------- */

export function LeadPage({ children }: { children: ReactNode }) {
  return <div className={styles.page}>{children}</div>;
}

export function ErrorBanner({ message, onRetry }: { message: string | null; onRetry: () => void }) {
  if (!message) return null;
  return (
    <div className={`admin-notice admin-notice--error ${styles.errorBanner}`} role="alert">
      <span>{message}</span>
      <button type="button" className="admin-secondary-button" onClick={onRetry}>
        Tekrar dene
      </button>
    </div>
  );
}

export function SheetFooter({ children, start }: { children: ReactNode; start?: ReactNode }) {
  return (
    <div className={styles.footer}>
      {start && <div className={styles.footerStart}>{start}</div>}
      <div className={styles.footerEnd}>{children}</div>
    </div>
  );
}

export { styles as leadStyles };
