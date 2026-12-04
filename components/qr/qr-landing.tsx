"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";

import { trackGa4Event } from "@/lib/analytics";
import { BRAND_ASSETS } from "@/lib/branding";
import { DEFAULT_SITE_SETTINGS } from "@/lib/default-content";
import {
  GOOGLE_DIRECTIONS_URL,
  GOOGLE_REVIEW_URL,
  INSTAGRAM_URL,
  INSTAGRAM_USERNAME,
} from "@/lib/qr-links";
import { buildTelUrl, buildWhatsappUrl } from "@/lib/utils";

import styles from "./qr-landing.module.css";

const DONE_KEY = "ugurbey_qr_done_v1";

type Done = { review: boolean; instagram: boolean };

const STAR_LABELS = ["", "Kötü", "İdare eder", "İyi", "Çok iyi", "Mükemmel"];

// Yorum yazmayı kolaylaştıran hazır cümleler. Müşteri istediğini seçer, metni
// dilediği gibi değiştirir; puanı her durumda Google'da kendisi verir.
const HIGHLIGHTS = [
  { id: "ilgi", label: "Güler yüzlü ilgi", text: "Güler yüzlü ve ilgili bir ekip." },
  { id: "fiyat", label: "Uygun fiyat", text: "Fiyatlar gayet uygun." },
  { id: "temiz", label: "Temiz ürünler", text: "Ürünler temiz ve bakımlı." },
  { id: "teslimat", label: "Hızlı teslimat", text: "Teslimat hızlı ve sorunsuzdu." },
  { id: "alim", label: "Eşyamı değerinde aldılar", text: "Eşyamı değerinde, hemen aldılar." },
  { id: "guven", label: "Güvenilir", text: "Dürüst ve güvenilir bir esnaf." },
  { id: "cesit", label: "Çok çeşit var", text: "Beyaz eşyadan mobilyaya çok çeşit var." },
  { id: "tavsiye", label: "Tavsiye ederim", text: "Gönül rahatlığıyla tavsiye ederim." },
] as const;

const DONE_EVENT = "ugurbey:qr-done";

function readDoneRaw(): string {
  try {
    return window.localStorage.getItem(DONE_KEY) || "";
  } catch {
    return "";
  }
}

function parseDone(raw: string): Done {
  try {
    const parsed = raw ? (JSON.parse(raw) as Partial<Done>) : {};
    return { review: Boolean(parsed.review), instagram: Boolean(parsed.instagram) };
  } catch {
    return { review: false, instagram: false };
  }
}

function subscribeDone(callback: () => void) {
  window.addEventListener(DONE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(DONE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function writeDone(done: Done) {
  try {
    window.localStorage.setItem(DONE_KEY, JSON.stringify(done));
  } catch {
    /* gizli sekme vb. — sorun değil */
  }
  window.dispatchEvent(new Event(DONE_EVENT));
}

// Konfeti için sabit tohumlu sözde rastgele sayı (render saf kalsın diye).
function seeded(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

function buzz(ms = 12) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* desteklenmiyor */
  }
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export default function QrLanding({ source }: { source: string }) {
  const contact = DEFAULT_SITE_SETTINGS.contact;
  const doneRaw = useSyncExternalStore(subscribeDone, readDoneRaw, () => "");
  const done = useMemo(() => parseDone(doneRaw), [doneRaw]);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [customText, setCustomText] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [burst, setBurst] = useState(0);
  const toastTimer = useRef<number | null>(null);
  const pending = useRef<"review" | "instagram" | null>(null);

  const completed = Number(done.review) + Number(done.instagram);
  const allDone = completed === 2;

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 3200);
  }, []);

  useEffect(() => {
    trackGa4Event("qr_open", { qr_source: source || "genel" });
  }, [source]);

  // Google/Instagram'dan geri dönünce teşekkür et.
  useEffect(() => {
    function onReturn() {
      if (document.visibilityState !== "visible" || !pending.current) return;
      const which = pending.current;
      pending.current = null;
      showToast(
        which === "review"
          ? "Yorumun için çok teşekkürler! 🙏"
          : "Aramıza hoş geldin! Yeni ürünler ilk sende 📦",
      );
      setBurst((value) => value + 1);
    }
    document.addEventListener("visibilitychange", onReturn);
    return () => document.removeEventListener("visibilitychange", onReturn);
  }, [showToast]);

  // Seçilen cümlelerden yorum taslağı (müşteri elle değiştirdiyse onunki geçerli).
  const text =
    customText ??
    HIGHLIGHTS.filter((item) => picked.includes(item.id))
      .map((item) => item.text)
      .join(" ");

  const markDone = useCallback(
    (key: keyof Done) => {
      const next = { ...done, [key]: true };
      writeDone(next);
      if (next.review && next.instagram && !(done.review && done.instagram)) {
        setBurst((value) => value + 1);
      }
    },
    [done],
  );

  function chooseRating(value: number) {
    buzz(value >= 4 ? 18 : 10);
    setRating(value);
  }

  function togglePick(id: string) {
    buzz(8);
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function goReview() {
    const draft = text.trim();
    let copied = false;
    if (draft) copied = await copyText(draft);
    trackGa4Event("qr_review_click", {
      qr_source: source || "genel",
      rating: rating || undefined,
      highlights: picked.length,
      has_text: Boolean(draft),
    });
    pending.current = "review";
    markDone("review");
    if (copied) showToast("Yorumun kopyalandı — Google'da yapıştırman yeterli");
    window.setTimeout(
      () => window.open(GOOGLE_REVIEW_URL, "_blank", "noopener,noreferrer"),
      copied ? 650 : 0,
    );
  }

  function goInstagram() {
    trackGa4Event("qr_instagram_click", { qr_source: source || "genel" });
    pending.current = "instagram";
    markDone("instagram");
  }

  async function share() {
    const url = `${window.location.origin}/?utm_source=qr_paylas`;
    const data = {
      title: "Uğurbey Spot",
      text: "Konya'da ikinci el eşya için Uğurbey Spot'a bir bak:",
      url,
    };
    trackGa4Event("qr_share", { qr_source: source || "genel" });
    try {
      if (navigator.share) {
        await navigator.share(data);
        return;
      }
    } catch {
      return; // kullanıcı vazgeçti
    }
    if (await copyText(url)) showToast("Bağlantı kopyalandı");
  }

  const whatsappUrl = buildWhatsappUrl(
    contact.whatsapp,
    "Merhaba, mağazanızdaki QR koddan ulaşıyorum.",
  );
  const telUrl = buildTelUrl(contact.phone);
  const shownRating = hover || rating;

  const confetti = useMemo(
    () =>
      Array.from({ length: 34 }, (_, i) => ({
        id: `${burst}-${i}`,
        x: Math.round(seeded(burst * 97 + i) * 100),
        d: (seeded(burst * 131 + i * 7) * 0.5).toFixed(2),
        r: Math.round(seeded(burst * 17 + i * 3) * 360),
        s: (0.7 + seeded(burst * 53 + i * 11) * 0.7).toFixed(2),
        c: i % 4,
      })),
    [burst],
  );

  return (
    <div className={styles.page}>
      <div className={styles.glow} aria-hidden="true" />

      {burst > 0 && (
        <div key={burst} className={styles.confetti} aria-hidden="true">
          {confetti.map((p) => (
            <i
              key={p.id}
              data-c={p.c}
              style={
                {
                  "--x": `${p.x}%`,
                  "--d": `${p.d}s`,
                  "--r": `${p.r}deg`,
                  "--s": p.s,
                } as CSSProperties
              }
            />
          ))}
        </div>
      )}

      <main className={styles.wrap}>
        <header className={styles.hero}>
          <div className={styles.markRing}>
            <div className={styles.mark}>
              <Image src={BRAND_ASSETS.mark} alt="Uğurbey Spot" width={64} height={64} priority />
            </div>
          </div>
          <p className={styles.kicker}>Uğurbey Spot · Konya</p>
          <h1 className={styles.title}>
            Bizi tercih ettiğin için <span>teşekkürler</span>
          </h1>
          <p className={styles.lead}>
            Esnafın en büyük reklamı senin sözün. İki küçük dokunuşla bize çok büyük destek olursun.
          </p>

          <div className={styles.progress} role="status" aria-live="polite">
            <div className={styles.progressBar}>
              <span style={{ width: `${(completed / 2) * 100}%` }} />
            </div>
            <span>
              {allDone ? "Harikasın, ikisi de tamam!" : `${completed}/2 adım tamamlandı`}
            </span>
          </div>
        </header>

        {/* Google yorumu */}
        <section
          className={`${styles.card} ${styles.googleCard}`}
          data-done={done.review}
          aria-labelledby="qr-google"
        >
          <div className={styles.cardHead}>
            <span className={styles.brandIcon} aria-hidden="true">
              <GoogleIcon />
            </span>
            <div>
              <h2 id="qr-google">Google&apos;da değerlendir</h2>
              <p>Yorumun, bizi arayan Konyalılara yol gösterir.</p>
            </div>
            {done.review && <DoneBadge />}
          </div>

          <div
            className={styles.stars}
            role="radiogroup"
            aria-label="Deneyimini puanla"
            onMouseLeave={() => setHover(0)}
          >
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={rating === value}
                aria-label={`${value} yıldız`}
                className={styles.star}
                data-on={value <= shownRating}
                data-pop={rating === value}
                style={{ "--i": value } as CSSProperties}
                onMouseEnter={() => setHover(value)}
                onClick={() => chooseRating(value)}
              >
                <StarIcon />
              </button>
            ))}
          </div>
          <p className={styles.starLabel} aria-live="polite">
            {shownRating ? STAR_LABELS[shownRating] : "Yıldızlara dokunarak başla"}
          </p>

          <div className={styles.composer} data-open={rating > 0}>
            <div className={styles.composerInner}>
              <p className={styles.composerTitle}>Neyi beğendin? Seç, yorumun hazır olsun:</p>
              <div className={styles.chips}>
                {HIGHLIGHTS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={picked.includes(item.id)}
                    onClick={() => togglePick(item.id)}
                    tabIndex={rating > 0 ? 0 : -1}
                  >
                    {picked.includes(item.id) ? "✓ " : "+ "}
                    {item.label}
                  </button>
                ))}
              </div>
              <label className={styles.draft}>
                <span>Yorum taslağın (istediğin gibi değiştir)</span>
                <textarea
                  value={text}
                  rows={3}
                  maxLength={600}
                  placeholder="Birkaç kelime yeter…"
                  tabIndex={rating > 0 ? 0 : -1}
                  onChange={(event) => {
                    setCustomText(event.target.value);
                  }}
                />
              </label>
              {rating > 0 && rating <= 3 && (
                <p className={styles.softNote}>
                  Bir aksilik mi oldu? Google&apos;a yazmanın yanında{" "}
                  <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                    WhatsApp&apos;tan da bize yaz
                  </a>
                  , hemen ilgilenelim.
                </p>
              )}
            </div>
          </div>

          <button type="button" className={styles.primary} onClick={goReview}>
            <GoogleIcon mono />
            {text.trim() ? "Kopyala, Google'ı aç" : "Google'da yorum yaz"}
            <ArrowIcon />
          </button>
          {rating > 0 && (
            <p className={styles.hint}>
              Açılan sayfada {rating} yıldızı seçip
              {text.trim() ? " metni yapıştırman yeterli." : " birkaç kelime yazman yeterli."}
            </p>
          )}
        </section>

        {/* Instagram */}
        <section
          className={`${styles.card} ${styles.igCard}`}
          data-done={done.instagram}
          aria-labelledby="qr-ig"
        >
          <div className={styles.igTop}>
            <div className={styles.igAvatar}>
              <Image src={BRAND_ASSETS.mark} alt="" width={44} height={44} />
            </div>
            <div className={styles.igText}>
              <h2 id="qr-ig">@{INSTAGRAM_USERNAME}</h2>
              <p>Yeni gelen ürünleri herkesten önce gör, fırsatları kaçırma.</p>
            </div>
            {done.instagram && <DoneBadge />}
          </div>
          <ul className={styles.igPerks}>
            <li>📦 Her gün yeni gelenler</li>
            <li>⚡ Hikâyede ilk duyuru</li>
            <li>💬 DM&apos;den hızlı fiyat</li>
          </ul>
          <a
            className={styles.igButton}
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={goInstagram}
          >
            <InstagramIcon />
            {done.instagram ? "Instagram'da aç" : "Takip et"}
            <ArrowIcon />
          </a>
        </section>

        {/* Hızlı işlemler */}
        <section className={styles.quick} aria-label="Hızlı işlemler">
          <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
            <span data-tone="wa"><WhatsAppIcon /></span>
            WhatsApp
          </a>
          <a href={telUrl}>
            <span data-tone="call"><PhoneIcon /></span>
            Hemen ara
          </a>
          <a href={GOOGLE_DIRECTIONS_URL} target="_blank" rel="noopener noreferrer">
            <span data-tone="map"><PinIcon /></span>
            Yol tarifi
          </a>
          <a href="/qr/rehber" onClick={() => trackGa4Event("qr_vcard", { qr_source: source || "genel" })}>
            <span data-tone="card"><ContactIcon /></span>
            Rehbere ekle
          </a>
          <Link href="/urunler?utm_source=qr">
            <span data-tone="shop"><GridIcon /></span>
            Ürünlere bak
          </Link>
          <Link href="/esyani-sat?utm_source=qr">
            <span data-tone="sell"><TagIcon /></span>
            Eşyanı sat
          </Link>
        </section>

        <button type="button" className={styles.share} onClick={share}>
          <ShareIcon />
          Bir arkadaşına öner
        </button>

        <footer className={styles.footer}>
          <p>{contact.address}, {contact.district}/{contact.city}</p>
          <p>Pazartesi–Cumartesi 08:00–19:00 · {contact.phone}</p>
          <Link href="/">ugurbeyspot.com</Link>
        </footer>
      </main>

      <div className={styles.toast} data-show={Boolean(toast)} role="status" aria-live="polite">
        {toast}
      </div>
    </div>
  );
}

function DoneBadge() {
  return (
    <span className={styles.doneBadge}>
      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
        <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Teşekkürler
    </span>
  );
}

function StarIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.8l2.83 5.73 6.32.92-4.57 4.46 1.08 6.3L12 17.24l-5.66 2.97 1.08-6.3L2.85 9.45l6.32-.92z" />
    </svg>
  );
}

function GoogleIcon({ mono = false }: { mono?: boolean }) {
  if (mono) {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path fill="currentColor" d="M21.6 12.23c0-.68-.06-1.36-.18-2.02H12v3.83h5.39a4.6 4.6 0 01-2 3.02v2.5h3.23c1.9-1.75 2.98-4.33 2.98-7.33zM12 22c2.7 0 4.96-.9 6.62-2.43l-3.23-2.5c-.9.6-2.04.95-3.39.95-2.6 0-4.81-1.76-5.6-4.12H3.07v2.59A10 10 0 0012 22zm-5.6-8.1a6 6 0 010-3.8V7.51H3.07a10 10 0 000 8.98zM12 5.98c1.47 0 2.79.5 3.83 1.5l2.86-2.87A9.6 9.6 0 0012 2a10 10 0 00-8.93 5.51L6.4 10.1C7.19 7.74 9.4 5.98 12 5.98z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
      <path fill="#4285F4" d="M21.6 12.23c0-.68-.06-1.36-.18-2.02H12v3.83h5.39a4.6 4.6 0 01-2 3.02v2.5h3.23c1.9-1.75 2.98-4.33 2.98-7.33z" />
      <path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.62-2.43l-3.23-2.5c-.9.6-2.04.95-3.39.95-2.6 0-4.81-1.76-5.6-4.12H3.07v2.59A10 10 0 0012 22z" />
      <path fill="#FBBC05" d="M6.4 13.9a6 6 0 010-3.8V7.51H3.07a10 10 0 000 8.98z" />
      <path fill="#EA4335" d="M12 5.98c1.47 0 2.79.5 3.83 1.5l2.86-2.87A9.6 9.6 0 0012 2a10 10 0 00-8.93 5.51L6.4 10.1C7.19 7.74 9.4 5.98 12 5.98z" />
    </svg>
  );
}

function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg className={styles.arrow} viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

const iconProps = {
  viewBox: "0 0 24 24",
  width: 22,
  height: 22,
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

function WhatsAppIcon() {
  return (
    <svg {...iconProps}>
      <path d="M3.5 20.5l1.3-4.2A8.5 8.5 0 1112 20.5a8.4 8.4 0 01-4.1-1.06z" />
      <path d="M9 8.6c.2-.5.5-.6.8-.6h.5c.2 0 .4.1.5.4l.7 1.6c.1.2 0 .5-.1.7l-.5.6c.6 1.1 1.4 1.9 2.5 2.5l.6-.5c.2-.2.5-.2.7-.1l1.6.7c.3.1.4.3.4.5v.5c0 .3-.1.6-.6.8-.6.3-1.7.4-3.3-.4a9.4 9.4 0 01-3.8-3.8c-.8-1.6-.6-2.7-.4-3.3z" fill="currentColor" stroke="none" />
    </svg>
  );
}
function PhoneIcon() {
  return (
    <svg {...iconProps}>
      <path d="M5 4h3.5l1.6 4-2.2 1.4a11 11 0 006.7 6.7l1.4-2.2 4 1.6V19a1.5 1.5 0 01-1.6 1.5A16 16 0 013.5 5.6 1.5 1.5 0 015 4z" />
    </svg>
  );
}
function PinIcon() {
  return (
    <svg {...iconProps}>
      <path d="M12 21s-7-6.1-7-11.5A7 7 0 0112 2.5a7 7 0 017 7C19 14.9 12 21 12 21z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </svg>
  );
}
function ContactIcon() {
  return (
    <svg {...iconProps}>
      <rect x="3.5" y="4" width="17" height="16" rx="3" />
      <circle cx="12" cy="10" r="2.6" />
      <path d="M7.5 17a4.8 4.8 0 019 0" />
    </svg>
  );
}
function GridIcon() {
  return (
    <svg {...iconProps}>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.6" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6" />
    </svg>
  );
}
function TagIcon() {
  return (
    <svg {...iconProps}>
      <path d="M3.5 12.3V4.5a1 1 0 011-1h7.8l8.2 8.2a1.4 1.4 0 010 2l-6.8 6.8a1.4 1.4 0 01-2 0z" />
      <circle cx="8" cy="8" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  );
}
function ShareIcon() {
  return (
    <svg {...iconProps} width={18} height={18}>
      <circle cx="18" cy="5.5" r="2.5" />
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="18.5" r="2.5" />
      <path d="M8.2 10.8l7.6-4M8.2 13.2l7.6 4" />
    </svg>
  );
}
