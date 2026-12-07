"use client";

/**
 * İçerik ve ayar editörleri için ortak parçalar:
 * bölüm dizini (masaüstü yan menü / telefonda seçici), yapışkan kaydet
 * çubuğu, kaydedilmemiş değişiklik koruması, grup kartı, karakter sayacı,
 * Google sonuç önizlemesi, görsel önizlemeli alan ve tekrarlanan öğe kartı.
 *
 * Kullanan sayfalar: Site ayarları, Ana sayfa, Hakkımızda, SEO, Yasal metinler.
 */

import { useRouter } from "next/navigation";
import {
  type ReactNode,
  useEffect,
  useId,
  useState,
} from "react";

import { Skeleton } from "@/components/admin/ui";
import Icon from "@/components/ui/icon";

import styles from "./editor-kit.module.css";

/* ─────────────────────────────────────────────
 * Kaydedilmemiş değişiklik koruması
 * ───────────────────────────────────────────── */

type ConfirmFn = (options: {
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "default" | "danger";
}) => Promise<boolean>;

export const DISCARD_CONFIRM = {
  title: "Kaydedilmemiş değişiklikler var",
  description:
    "Bu sayfada kaydetmediğin düzenlemeler var. Devam edersen bu değişiklikler kaybolur.",
  confirmLabel: "Değişiklikleri at",
  cancelLabel: "Sayfada kal",
  tone: "danger" as const,
};

/**
 * `dirty` iken sekme kapatma/yenilemede tarayıcı uyarısı verir ve
 * admin içindeki bağlantı tıklamalarını yakalayıp onay ister.
 * `confirm`, useConfirm() kancasından gelir.
 */
export function useUnsavedChangesGuard(
  dirty: boolean,
  confirm: ConfirmFn,
): void {
  const router = useRouter();

  useEffect(() => {
    if (!dirty) return;

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }

    function handleClick(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;
      if (!(target instanceof Element)) return;

      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (
        url.pathname === window.location.pathname &&
        url.search === window.location.search
      ) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      void confirm(DISCARD_CONFIRM).then((ok) => {
        if (!ok) return;
        window.removeEventListener("beforeunload", handleBeforeUnload);
        document.removeEventListener("click", handleClick, true);
        router.push(`${url.pathname}${url.search}${url.hash}`);
      });
    }

    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("click", handleClick, true);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("click", handleClick, true);
    };
  }, [dirty, confirm, router]);
}

/* ─────────────────────────────────────────────
 * Bölüm dizini + yerleşim
 * ───────────────────────────────────────────── */

export interface SectionNavItem<V extends string> {
  value: V;
  label: string;
  description?: string;
  icon?: string;
  badge?: ReactNode;
  /** Bu bölümde kaydedilmemiş değişiklik var (sarı nokta). */
  dirty?: boolean;
}

function ChevronIcon({ direction }: { direction: "up" | "down" | "left" | "right" }) {
  const paths = {
    up: "m6 15 6-6 6 6",
    down: "m6 9 6 6 6-6",
    left: "m15 6-6 6 6 6",
    right: "m9 6 6 6-6 6",
  } as const;

  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[direction]} />
    </svg>
  );
}

/**
 * Uzun formlar için bölümlü yerleşim. Masaüstünde solda yapışkan dizin,
 * 1023px ve altında üstte tam genişlik bölüm seçici + önceki/sonraki.
 */
export function SectionedEditor<V extends string>({
  title = "Bölümler",
  items,
  value,
  onChange,
  children,
}: {
  title?: string;
  items: SectionNavItem<V>[];
  value: V;
  onChange: (value: V) => void;
  children: ReactNode;
}) {
  const contentId = useId();
  const index = Math.max(
    0,
    items.findIndex((item) => item.value === value),
  );
  const current = items[index];
  const previous = index > 0 ? items[index - 1] : null;
  const next = index < items.length - 1 ? items[index + 1] : null;

  function go(nextValue: V) {
    if (nextValue === value) return;
    onChange(nextValue);

    const content = document.getElementById(contentId);
    if (content && content.getBoundingClientRect().top < 0) {
      content.scrollIntoView({ block: "start" });
    }
  }

  return (
    <div className={styles.layout}>
      <nav className={styles.sideNav} aria-label={title}>
        <span className={styles.sideNavTitle}>{title}</span>
        {items.map((item) => (
          <button
            key={item.value}
            type="button"
            className={styles.sideNavItem}
            aria-current={item.value === value ? "true" : undefined}
            aria-controls={contentId}
            onClick={() => go(item.value)}
          >
            <span className={styles.sideNavIcon} aria-hidden="true">
              <Icon name={item.icon ?? "file-text"} size={16} />
            </span>
            <span className={styles.sideNavText}>
              <strong>{item.label}</strong>
              {item.description && <small>{item.description}</small>}
            </span>
            {item.dirty ? (
              <span
                className={styles.dirtyDot}
                title="Kaydedilmemiş değişiklik"
              />
            ) : item.badge !== undefined ? (
              <span className={styles.sideNavBadge}>{item.badge}</span>
            ) : null}
          </button>
        ))}
      </nav>

      <div className={styles.mobileNav}>
        <label className={styles.mobileSelect}>
          <span className={styles.mobileSelectIcon} aria-hidden="true">
            <Icon name={current?.icon ?? "file-text"} size={18} />
          </span>
          <span className={styles.mobileSelectText}>
            <small>
              {title} · {index + 1}/{items.length}
            </small>
            <strong>{current?.label}</strong>
          </span>
          <span className={styles.mobileSelectChevron}>
            <ChevronIcon direction="down" />
          </span>
          <select
            className={styles.mobileSelectNative}
            aria-label={title}
            value={value}
            onChange={(event) => go(event.target.value as V)}
          >
            {items.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
                {item.dirty ? " •" : ""}
              </option>
            ))}
          </select>
        </label>
        <div className={styles.mobileSteps}>
          <button
            type="button"
            className={styles.mobileStep}
            disabled={!previous}
            onClick={() => previous && go(previous.value)}
          >
            <ChevronIcon direction="left" />
            <span>{previous ? previous.label : "Önceki"}</span>
          </button>
          <button
            type="button"
            className={styles.mobileStep}
            disabled={!next}
            onClick={() => next && go(next.value)}
          >
            <span>{next ? next.label : "Sonraki"}</span>
            <ChevronIcon direction="right" />
          </button>
        </div>
      </div>

      <div id={contentId} className={styles.content}>
        {children}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────
 * Kaydet çubuğu
 * ───────────────────────────────────────────── */

export function SaveBar({
  dirty,
  saving,
  disabled,
  saveLabel = "Kaydet",
  dirtyText = "Kaydedilmemiş değişiklikler var",
  dirtyHint = "Yayına almak için kaydet.",
  cleanText = "Tüm değişiklikler kaydedildi",
  cleanHint = "Sitede görünen içerik güncel.",
  onDiscard,
  extra,
}: {
  dirty: boolean;
  saving: boolean;
  disabled?: boolean;
  saveLabel?: string;
  dirtyText?: string;
  dirtyHint?: string;
  cleanText?: string;
  cleanHint?: string;
  /** Verilirse kirli durumda "Geri al" düğmesi görünür. */
  onDiscard?: () => void;
  extra?: ReactNode;
}) {
  return (
    <div
      className={styles.saveBar}
      data-dirty={dirty ? "true" : "false"}
      role="region"
      aria-label="Kaydetme"
    >
      <div className={styles.saveStatus} aria-live="polite">
        <span className={styles.saveDot} aria-hidden="true" />
        <div>
          <strong>
            <span className={styles.long}>
              {saving ? "Kaydediliyor…" : dirty ? dirtyText : cleanText}
            </span>
            <span className={styles.short}>
              {saving ? "Kaydediliyor…" : dirty ? "Kaydedilmedi" : "Kaydedildi"}
            </span>
          </strong>
          <small>{dirty ? dirtyHint : cleanHint}</small>
        </div>
      </div>
      <div className={styles.saveActions}>
        {extra}
        {dirty && onDiscard && (
          <button
            type="button"
            className="admin-secondary-button"
            disabled={saving}
            onClick={onDiscard}
          >
            Geri al
          </button>
        )}
        <button
          type="submit"
          className="admin-primary-button"
          disabled={saving || disabled || !dirty}
        >
          <Icon name="save" size={17} />
          <span className={styles.long}>{saving ? "Kaydediliyor…" : saveLabel}</span>
          <span className={styles.short}>{saving ? "…" : "Kaydet"}</span>
        </button>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────
 * Grup kartı
 * ───────────────────────────────────────────── */

export function EditorCard({
  title,
  description,
  actions,
  children,
  as: Heading = "h2",
  id,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  as?: "h2" | "h3";
  id?: string;
}) {
  return (
    <section className={styles.card} id={id}>
      <div className={styles.cardHeader}>
        <div>
          <Heading>{title}</Heading>
          {description && <p>{description}</p>}
        </div>
        {actions && <div className={styles.cardActions}>{actions}</div>}
      </div>
      <div className={styles.cardBody}>{children}</div>
    </section>
  );
}

export function FieldGrid({
  columns = 2,
  children,
}: {
  columns?: 2 | 3;
  children: ReactNode;
}) {
  return (
    <div className={columns === 3 ? styles.grid3 : styles.grid2}>
      {children}
    </div>
  );
}

/** Önizlemeyi dar tutan kutu (ör. paylaşım görseli). */
export function NarrowBox({ children }: { children: ReactNode }) {
  return <div className={styles.narrow}>{children}</div>;
}

export function FieldHint({ children }: { children: ReactNode }) {
  return <small className={styles.hint}>{children}</small>;
}

export function Callout({
  tone = "info",
  children,
}: {
  tone?: "info" | "warn";
  children: ReactNode;
}) {
  return (
    <div className={styles.callout} data-tone={tone}>
      <Icon name="alert-circle" size={17} />
      <p>{children}</p>
    </div>
  );
}

/* ─────────────────────────────────────────────
 * Karakter sayacı
 * ───────────────────────────────────────────── */

function counterTone(length: number, min: number, max: number) {
  if (length === 0) return "empty";
  if (length > max) return "over";
  if (length < min) return "warn";
  return "good";
}

/** Alan etiketi + sağda karakter sayacı. `.admin-field` içindeki ilk span yerine. */
export function LabelWithCounter({
  label,
  value,
  min = 0,
  max,
}: {
  label: ReactNode;
  value: string;
  min?: number;
  max: number;
}) {
  const length = value.trim().length;
  const tone = counterTone(length, min, max);

  return (
    <span className={styles.labelRow}>
      <span>{label}</span>
      <span className={styles.counter} data-tone={tone}>
        {length} / {max}
      </span>
    </span>
  );
}

/** İnce doluluk çubuğu (SEO uzunluk göstergesi). */
export function LengthMeter({
  value,
  min,
  max,
}: {
  value: string;
  min: number;
  max: number;
}) {
  const length = value.trim().length;
  const tone = counterTone(length, min, max);
  const width = Math.min(100, Math.round((length / max) * 100));

  return (
    <span className={styles.meter} data-tone={tone} aria-hidden="true">
      <span style={{ width: `${width}%` }} />
    </span>
  );
}

/* ─────────────────────────────────────────────
 * Google arama sonucu önizlemesi
 * ───────────────────────────────────────────── */

function truncate(value: string, max: number) {
  const clean = value.trim().replace(/\s+/g, " ");
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

export function SerpPreview({
  title,
  description,
  siteName,
  url,
}: {
  title: string;
  description: string;
  siteName: string;
  url: string;
}) {
  const shownUrl = url.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const [host, ...rest] = shownUrl.split("/");
  const breadcrumb = [`https://${host}`, ...rest.filter(Boolean)].join(" › ");

  return (
    <div className={styles.serp} aria-label="Google arama sonucu önizlemesi">
      <div className={styles.serpSite}>
        <span className={styles.serpFavicon} aria-hidden="true">
          UB
        </span>
        <div>
          <strong>{siteName}</strong>
          <small>{breadcrumb}</small>
        </div>
      </div>
      <p className={styles.serpTitle}>
        {title.trim() ? (
          truncate(title, 64)
        ) : (
          <span className={styles.serpEmpty}>SEO başlığı girilmedi</span>
        )}
      </p>
      <p className={styles.serpDescription}>
        {description.trim() ? (
          truncate(description, 165)
        ) : (
          <span className={styles.serpEmpty}>
            Açıklama girilmedi; Google sayfadan kendi seçtiği bir metni gösterir.
          </span>
        )}
      </p>
    </div>
  );
}

export function SerpCaption({ children }: { children: ReactNode }) {
  return <div className={styles.serpCaption}>{children}</div>;
}

/* ─────────────────────────────────────────────
 * Görsel önizleme
 * ───────────────────────────────────────────── */

export function ImagePreview({
  url,
  alt,
  ratio = "standard",
  emptyText = "Görsel adresi girildiğinde önizleme burada görünür.",
}: {
  url?: string;
  alt?: string;
  ratio?: "standard" | "wide";
  emptyText?: string;
}) {
  const normalized = url?.trim() ?? "";
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const failed = Boolean(normalized) && failedUrl === normalized;

  return (
    <div className={styles.preview} data-ratio={ratio}>
      {normalized && !failed ? (
        <img
          key={normalized}
          src={normalized}
          alt={alt?.trim() || "Görsel önizlemesi"}
          loading="lazy"
          decoding="async"
          onError={() => setFailedUrl(normalized)}
        />
      ) : (
        <div className={styles.previewEmpty} data-error={failed ? "true" : "false"}>
          <Icon name={failed ? "alert-circle" : "image"} size={22} />
          <span>
            {failed ? "Görsel açılamadı. Adresi kontrol et." : emptyText}
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * Görsel adresi + alternatif metin + önizleme.
 * Görsel nesnesi yoksa (undefined) boş alanlar gösterilir.
 */
export function ImageUrlField({
  label = "Görsel adresi",
  url,
  alt,
  onUrlChange,
  onAltChange,
  onRemove,
  hint,
  ratio,
  layout = "side",
  required,
}: {
  label?: string;
  url: string;
  alt: string;
  onUrlChange: (value: string) => void;
  onAltChange: (value: string) => void;
  onRemove?: () => void;
  hint?: ReactNode;
  ratio?: "standard" | "wide";
  layout?: "side" | "stacked";
  required?: boolean;
}) {
  return (
    <div className={styles.imageField} data-layout={layout}>
      <ImagePreview url={url} alt={alt} ratio={ratio} />
      <div className={styles.imageFields}>
        <label className="admin-field">
          <span>
            {label}
            {required ? " *" : ""}
          </span>
          <input
            type="text"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            value={url}
            placeholder="https://… ya da /images/…"
            required={required}
            onChange={(event) => onUrlChange(event.target.value)}
          />
          {hint && <FieldHint>{hint}</FieldHint>}
        </label>
        <label className="admin-field">
          <span>Alternatif metin</span>
          <input
            value={alt}
            maxLength={180}
            placeholder="Görselde ne var? (erişilebilirlik ve SEO için)"
            onChange={(event) => onAltChange(event.target.value)}
          />
        </label>
        {onRemove && url.trim() && (
          <div>
            <button
              type="button"
              className="admin-secondary-button"
              onClick={onRemove}
            >
              <Icon name="trash" size={15} />
              Görseli kaldır
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────
 * Tekrarlanan öğe kartı
 * ───────────────────────────────────────────── */

export function RepeatableList({ children }: { children: ReactNode }) {
  return <div className={styles.itemList}>{children}</div>;
}

export function RepeatableItem({
  index,
  total,
  kind,
  title,
  muted,
  onMove,
  onRemove,
  removeLabel = "Kaldır",
  headerExtra,
  children,
}: {
  index: number;
  total: number;
  /** Küçük üst etiket, ör. "Güven maddesi" */
  kind: string;
  title: string;
  /** Pasif öğe (soluk arka plan) */
  muted?: boolean;
  onMove: (direction: -1 | 1) => void;
  onRemove?: () => void;
  removeLabel?: string;
  headerExtra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <article className={styles.item} data-muted={muted ? "true" : "false"}>
      <div className={styles.itemHeader}>
        <span className={styles.itemIndex}>{index + 1}</span>
        <div className={styles.itemTitle}>
          <small>{kind}</small>
          <strong>{title}</strong>
        </div>
        <div className={styles.itemActions}>
          {headerExtra}
          <button
            type="button"
            className={styles.iconButton}
            disabled={index === 0}
            aria-label={`${title}: yukarı taşı`}
            title="Yukarı taşı"
            onClick={() => onMove(-1)}
          >
            <ChevronIcon direction="up" />
          </button>
          <button
            type="button"
            className={styles.iconButton}
            disabled={index >= total - 1}
            aria-label={`${title}: aşağı taşı`}
            title="Aşağı taşı"
            onClick={() => onMove(1)}
          >
            <ChevronIcon direction="down" />
          </button>
          {onRemove && (
            <button
              type="button"
              className={styles.iconButton}
              data-tone="danger"
              aria-label={`${title}: ${removeLabel.toLocaleLowerCase("tr-TR")}`}
              title={removeLabel}
              onClick={onRemove}
            >
              <Icon name="trash" size={15} />
            </button>
          )}
        </div>
      </div>
      {children}
    </article>
  );
}

export function AddItemButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className={styles.addButton} onClick={onClick}>
      <Icon name="plus" size={16} />
      {label}
    </button>
  );
}

/* ─────────────────────────────────────────────
 * Aktif / pasif anahtarı
 * ───────────────────────────────────────────── */

export function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className={styles.toggleRow}>
      <div>
        <strong>{label}</strong>
        {description && <small>{description}</small>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={styles.toggle}
        onClick={() => onChange(!checked)}
      />
    </div>
  );
}

/** Tekrarlanan kart başlığında küçük anahtar. */
export function InlineToggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={checked ? "Sitede görünüyor" : "Gizli"}
      className={styles.toggle}
      onClick={() => onChange(!checked)}
    />
  );
}

/* ─────────────────────────────────────────────
 * İkon seçici
 * ───────────────────────────────────────────── */

export const ICON_OPTIONS: readonly { value: string; label: string }[] = [
  { value: "store", label: "Mağaza" },
  { value: "package", label: "Paket / ürün" },
  { value: "badge-percent", label: "İndirim" },
  { value: "shield-check", label: "Güven / garanti" },
  { value: "heart-handshake", label: "Anlaşma" },
  { value: "truck", label: "Nakliye" },
  { value: "sparkles", label: "Parıltı" },
  { value: "star", label: "Yıldız" },
  { value: "heart", label: "Kalp" },
  { value: "users", label: "Müşteriler" },
  { value: "phone", label: "Telefon" },
  { value: "message-circle", label: "Mesaj" },
  { value: "map-pin", label: "Konum" },
  { value: "clock", label: "Saat" },
  { value: "tag", label: "Etiket" },
  { value: "layers", label: "Katmanlar" },
  { value: "check", label: "Onay" },
  { value: "trending-up", label: "Yükseliş" },
  { value: "home", label: "Ev" },
  { value: "sofa", label: "Koltuk" },
  { value: "bed", label: "Yatak" },
  { value: "fridge", label: "Buzdolabı" },
  { value: "washer", label: "Çamaşır makinesi" },
  { value: "tv", label: "Televizyon" },
  { value: "plug", label: "Elektronik" },
  { value: "camera", label: "Kamera" },
  { value: "shopping-bag", label: "Alışveriş" },
];

export function IconSelect({
  value,
  onChange,
  label = "İkon",
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  const known = ICON_OPTIONS.some((option) => option.value === value);

  return (
    <label className="admin-field">
      <span>{label}</span>
      <span className={styles.iconSelect}>
        <span className={styles.iconSelectPreview} aria-hidden="true">
          <Icon name={value || "sparkles"} size={18} />
        </span>
        <select value={value} onChange={(event) => onChange(event.target.value)}>
          {!known && <option value={value}>{value || "Seç"}</option>}
          {ICON_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </span>
    </label>
  );
}

/* ─────────────────────────────────────────────
 * Küçük yardımcılar
 * ───────────────────────────────────────────── */

export function moveArrayItem<T>(items: readonly T[], from: number, to: number): T[] {
  if (from < 0 || to < 0 || from >= items.length || to >= items.length || from === to) {
    return [...items];
  }
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/** Sıralı liste: sortOrder'a göre sıralar. */
export function bySortOrder<T extends { sortOrder: number }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.sortOrder - b.sortOrder);
}

/** sortOrder alanlarını dizideki sıraya göre yeniden yazar. */
export function withSortOrder<T extends { sortOrder: number }>(
  items: readonly T[],
  start = 0,
): T[] {
  return items.map((item, index) => ({ ...item, sortOrder: index + start }));
}

export function createEditorId(prefix: string): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return `${prefix}-${globalThis.crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function EditorLoading({ label }: { label: string }) {
  return (
    <div className={styles.loading} aria-busy="true" aria-label={label}>
      {[0, 1, 2].map((key) => (
        <div key={key} className={styles.card}>
          <Skeleton width="40%" height={18} />
          <Skeleton width="100%" height={40} />
          <Skeleton width="100%" height={40} />
        </div>
      ))}
    </div>
  );
}
