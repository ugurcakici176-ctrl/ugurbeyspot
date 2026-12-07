"use client";

/* =========================================================
   Canlı ekran (tam ekran pano) — mağazadaki TV / ikinci ekran için.
   Tarkan Bisiklet'teki canlı ekranın Uğur Bey Spot uyarlaması:
   büyük saat, sayarak gelen bugünkü talepler + aylık hedef halkası,
   kutular (ziyaretçi / teklif / eşya alım / mesaj), saat saat bugün,
   canlı akış, dönen spot (mesaja hızlı yanıt, yorum onayı, aranacaklar),
   yeni olayda konfeti + zil, altta kayan şerit.
   Esc ya da ✕ ile çıkılır. Stiller: ./tv-mode.css (tüm sınıflar tv-).
========================================================= */

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type FormEvent,
} from "react";
import { createPortal } from "react-dom";

import { useStoredBoolean } from "@/components/admin/ui/hooks";
import { useIsClient } from "@/components/admin/ui/layer";
import Icon from "@/components/ui/icon";
import { useAdminSession } from "@/hooks/use-admin-session";
import { ROUTES } from "@/lib/constants";
import type { LiveAnalyticsSummary } from "@/lib/live-analytics";
import { observeContactMessages, replyToContactMessage } from "@/lib/messages";
import { districtLabel, getMovingService } from "@/lib/moving-data";
import { getMovingRequests, type MovingRequest } from "@/lib/moving-requests";
import { getProductAlerts, type ProductAlert } from "@/lib/product-alerts";
import { getProductReviews, updateProductReviewStatus } from "@/lib/product-reviews";
import { getProducts } from "@/lib/products";
import { getQuickQuoteRequests } from "@/lib/quote-requests";
import { getSellRequests } from "@/lib/sell-requests";
import type { ContactMessage, Product, ProductReview, QuoteRequest, SellRequest } from "@/lib/types";

import "./tv-mode.css";

/* ---------------------------------------------------------
   Yardımcılar
--------------------------------------------------------- */
const TZ = "Europe/Istanbul";
const DAY_MS = 86_400_000;
const SOUND_KEY = "ugurbey-tv-ses";
const TARGET_KEY = "ugurbey-tv-hedef";
const DEFAULT_TARGET = 120;

const dayKey = (ms: number) => new Date(ms).toLocaleDateString("sv-SE", { timeZone: TZ });
const msOf = (iso: string | undefined) => {
  const value = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(value) ? 0 : value;
};
const hourOf = (ms: number) =>
  Number(new Date(ms).toLocaleString("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }));
const intFmt = new Intl.NumberFormat("tr-TR");
const tl = (value: number) =>
  new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 }).format(value);
const firstName = (name: string | undefined) => (name || "").trim().split(/\s+/)[0] || "Müşteri";

/** Telefonu wa.me biçimine çevirir (0555… / 555… / +90555… → 90555…). */
function waNumber(phone: string): string {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10) digits = `90${digits}`;
  return digits;
}

/* Saniyelik saat: render içinde Date.now() yok → dış depo */
function subscribeSecond(onChange: () => void) {
  const id = window.setInterval(onChange, 1000);
  return () => window.clearInterval(id);
}
const getSecond = () => Math.floor(Date.now() / 1000);
const getServerSecond = () => 0;

/* Aylık talep hedefi (localStorage, bu cihazda) */
const TARGET_EVENT = "ugurbey-tv-hedef";
function subscribeTarget(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(TARGET_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(TARGET_EVENT, onChange);
  };
}
function readTarget(): number {
  try {
    const value = Number(window.localStorage.getItem(TARGET_KEY));
    return Number.isFinite(value) && value > 0 ? Math.round(value) : DEFAULT_TARGET;
  } catch {
    return DEFAULT_TARGET;
  }
}
function writeTarget(value: number) {
  try {
    window.localStorage.setItem(TARGET_KEY, String(Math.round(value)));
  } catch {
    /* gizli mod: yoksay */
  }
  window.dispatchEvent(new Event(TARGET_EVENT));
}

/* Tam ekran durumu */
function subscribeFullscreen(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}
const getFullscreen = () => Boolean(document.fullscreenElement);
const getServerFullscreen = () => false;

/* Hareket azaltma */
function subscribeReducedMotion(onChange: () => void) {
  const list = window.matchMedia("(prefers-reduced-motion: reduce)");
  list.addEventListener("change", onChange);
  return () => list.removeEventListener("change", onChange);
}

/* ---------------------------------------------------------
   Veri
--------------------------------------------------------- */
type LeadKind = "quote" | "sell" | "moving" | "alert";

interface Lead {
  key: string;
  id: string;
  kind: LeadKind;
  name: string;
  phone: string;
  title: string;
  detail: string;
  at: number;
  isNew: boolean;
  amount: string | null;
  href: string;
}

const LEAD_META: Record<LeadKind, { label: string; icon: string; color: string }> = {
  quote: { label: "Teklif", icon: "sparkles", color: "#e2b100" },
  sell: { label: "Eşya alım", icon: "camera", color: "#fb923c" },
  moving: { label: "Nakliye", icon: "truck", color: "#a3b8ff" },
  alert: { label: "Ürün talebi", icon: "bell", color: "#f0abfc" },
};
const MSG_COLOR = "#5eead4";
const REVIEW_COLOR = "#86efac";
const VISIT_COLOR = "#7dd3fc";

interface TvData {
  quotes: QuoteRequest[] | null;
  sells: SellRequest[] | null;
  moving: MovingRequest[] | null;
  alerts: ProductAlert[] | null;
  reviews: ProductReview[] | null;
  products: Product[] | null;
}

const EMPTY: TvData = { quotes: null, sells: null, moving: null, alerts: null, reviews: null, products: null };

function useTvData() {
  const { session } = useAdminSession();
  const [data, setData] = useState<TvData>(EMPTY);
  const [messages, setMessages] = useState<ContactMessage[] | null>(null);
  const [analytics, setAnalytics] = useState<LiveAnalyticsSummary | null>(null);
  const [tick, setTick] = useState(0);

  /* Talepler, yorumlar, ürünler: 30 sn'de bir (lib'lerde canlı dinleyici yok) */
  useEffect(() => {
    let active = true;
    const keep = <T,>(result: PromiseSettledResult<T>, previous: T | null): T | null =>
      result.status === "fulfilled" ? result.value : previous;

    const load = () =>
      Promise.allSettled([
        getQuickQuoteRequests(),
        getSellRequests(),
        getMovingRequests(),
        getProductAlerts(),
        getProductReviews("pending"),
        getProducts({ includePassive: true }),
      ]).then(([quotes, sells, moving, alerts, reviews, products]) => {
        if (!active) return;
        setData((previous) => ({
          quotes: keep(quotes, previous.quotes) ?? [],
          sells: keep(sells, previous.sells) ?? [],
          moving: keep(moving, previous.moving) ?? [],
          alerts: keep(alerts, previous.alerts) ?? [],
          reviews: keep(reviews, previous.reviews) ?? [],
          products: keep(products, previous.products) ?? [],
        }));
      });

    void load();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 30_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [tick]);

  /* Mesajlar: canlı (onSnapshot) */
  useEffect(() => {
    const unsubscribe = observeContactMessages(
      (items) => setMessages(items),
      (reason) => {
        console.error("Canlı ekran: mesajlar dinlenemedi", reason);
        setMessages((previous) => previous ?? []);
      },
    );
    return unsubscribe;
  }, []);

  /* Analitik: 30 sn'de bir */
  useEffect(() => {
    if (!session?.user) return;
    let active = true;
    const user = session.user;
    const load = async () => {
      try {
        const token = await user.getIdToken();
        const response = await fetch("/api/admin/analytics", {
          headers: { authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (!response.ok) throw new Error(`Analytics ${response.status}`);
        const payload = (await response.json()) as LiveAnalyticsSummary;
        if (active) setAnalytics(payload);
      } catch (reason) {
        console.error("Canlı ekran: analitik alınamadı", reason);
      }
    };
    void load();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 30_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [session]);

  const refresh = useCallback(() => setTick((value) => value + 1), []);

  return { data, messages, analytics, refresh, staff: session?.admin.displayName || "" };
}

function toLeads(data: TvData): Lead[] {
  const out: Lead[] = [];
  for (const item of data.quotes ?? []) {
    const products = item.selectedProducts ?? [];
    out.push({
      key: `quote:${item.id}`,
      id: item.id,
      kind: "quote",
      name: item.fullName,
      phone: item.phone,
      title: products.length > 0 ? `${products[0].title}${products.length > 1 ? ` +${products.length - 1}` : ""}` : item.answers?.need || "Hızlı teklif",
      detail: item.answers?.budgetRange ? `Bütçe ${item.answers.budgetRange}` : "Hızlı teklif",
      at: msOf(item.createdAt),
      isNew: item.status === "new",
      amount: item.estimate ? `${tl(item.estimate.min)}+` : null,
      href: ROUTES.adminQuoteRequests,
    });
  }
  for (const item of data.sells ?? []) {
    out.push({
      key: `sell:${item.id}`,
      id: item.id,
      kind: "sell",
      name: item.fullName,
      phone: item.phone,
      title: item.brandModel || item.category,
      detail: `Satmak istiyor${item.district ? ` · ${item.district}` : ""}`,
      at: msOf(item.createdAt),
      isNew: item.status === "new",
      amount: item.expectedPrice ? tl(item.expectedPrice) : null,
      href: ROUTES.adminSellRequests,
    });
  }
  for (const item of data.moving ?? []) {
    const from = item.from ? districtLabel(item.from) : "?";
    const to = item.to ? districtLabel(item.to) : "?";
    out.push({
      key: `moving:${item.id}`,
      id: item.id,
      kind: "moving",
      name: item.fullName,
      phone: item.phone,
      title: `${from} → ${to}`,
      detail: getMovingService(item.service)?.name || "Nakliye",
      at: msOf(item.createdAt),
      isNew: item.status === "new",
      amount: item.quotedPrice ? tl(item.quotedPrice) : null,
      href: ROUTES.adminMovingRequests,
    });
  }
  for (const item of data.alerts ?? []) {
    out.push({
      key: `alert:${item.id}`,
      id: item.id,
      kind: "alert",
      name: item.fullName,
      phone: item.phone,
      title: item.description,
      detail: `Arıyor · ${item.category}`,
      at: msOf(item.createdAt),
      isNew: item.status === "new",
      amount: item.maxBudget ? `≤ ${tl(item.maxBudget)}` : null,
      href: ROUTES.adminProductAlerts,
    });
  }
  return out.sort((a, b) => b.at - a.at);
}

/** Cevap bekleyen sohbet: yeni ya da müşteri son yazmış ve yanıtlanmamış. */
const isWaiting = (item: ContactMessage) =>
  item.status === "new" || (item.status === "read" && item.lastSender === "customer");
const messageAt = (item: ContactMessage) => msOf(item.lastMessageAt || item.createdAt);

/* ---------------------------------------------------------
   Dış bileşen
--------------------------------------------------------- */
export interface TvModeProps {
  onClose: () => void;
  /** Kendi adresinde (/admin/canli) açıldı: tam ekrandan çıkınca kapanmaz */
  standalone?: boolean;
}

export default function TvMode(props: TvModeProps) {
  const isClient = useIsClient();
  if (!isClient) return null;
  return createPortal(<Screen {...props} />, document.body);
}

type Spot = "msg" | "onay" | "ara" | "top" | "todo";
type EventKind = "lead" | "msg" | "review";
interface TvEvent {
  id: string;
  kind: EventKind;
  icon: string;
  title: string;
  sub: string;
  chatId?: string;
}

const QUICK_REPLIES = [
  "Merhaba, ürün hâlâ satışta 👍",
  "Hemen kontrol edip dönüyorum",
  "Mağazamıza bekleriz 🙂",
  "Sizi arayalım mı?",
];

function Screen({ onClose, standalone = false }: TvModeProps) {
  const { data, messages, analytics, refresh, staff } = useTvData();
  const second = useSyncExternalStore(subscribeSecond, getSecond, getServerSecond);
  const now = second * 1000;
  const today = dayKey(now);
  const target = useSyncExternalStore(subscribeTarget, readTarget, () => DEFAULT_TARGET);
  const isFullscreen = useSyncExternalStore(subscribeFullscreen, getFullscreen, getServerFullscreen);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
  const [sound, setSound] = useStoredBoolean(SOUND_KEY, false);

  /* ---- kapatma / tam ekran / Esc ---- */
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  const wasFullscreen = useRef(false);
  useEffect(() => {
    const root = document.documentElement;
    if (!document.fullscreenElement) root.requestFullscreen?.().catch(() => {});
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.fullscreenElement) close.current();
    };
    const onFullscreen = () => {
      if (document.fullscreenElement) {
        wasFullscreen.current = true;
        return;
      }
      // panelden açıldıysa tarayıcı tam ekranından (Esc) çıkınca canlı ekran da kapanır
      if (wasFullscreen.current && !standalone) close.current();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFullscreen);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.body.style.overflow = previousOverflow;
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, [standalone]);

  const enterFullscreen = () => {
    document.documentElement.requestFullscreen?.().catch(() => {});
  };

  /* ---- dönen spot ---- */
  const [spotIndex, setSpotIndex] = useState(0);
  const [hold, setHold] = useState(false);
  const holdRef = useRef(false);
  useEffect(() => {
    holdRef.current = hold;
  }, [hold]);
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!holdRef.current) setSpotIndex((value) => value + 1);
    }, 9000);
    return () => window.clearInterval(id);
  }, []);

  /* ---- türetilmiş veri ---- */
  const leads = useMemo(() => toLeads(data), [data]);
  const leadsReady = data.quotes !== null;

  const days14 = useMemo(() => Array.from({ length: 14 }, (_, index) => dayKey(now - (13 - index) * DAY_MS)), [now]);
  // dayKey'ler ancak gün değişince değişir; dizi kimliği her saniye yenilenmesin
  const days14Key = days14.join(",");

  const perDay = useMemo(() => {
    const keys = days14Key.split(",");
    const base = () => ({ total: 0, quote: 0, sell: 0, moving: 0, alert: 0, msg: 0 });
    const map = new Map(keys.map((key) => [key, base()]));
    for (const lead of leads) {
      const row = map.get(dayKey(lead.at));
      if (!row) continue;
      row.total += 1;
      row[lead.kind] += 1;
    }
    for (const item of messages ?? []) {
      const row = map.get(dayKey(msOf(item.createdAt)));
      if (row) row.msg += 1;
    }
    return keys.map((key) => ({ d: key, ...(map.get(key) ?? base()) }));
  }, [leads, messages, days14Key]);

  const todayRow = perDay[perDay.length - 1];
  const yesterdayRow = perDay[perDay.length - 2];
  const avg7 = (pick: (row: (typeof perDay)[number]) => number) =>
    perDay.slice(-8, -1).reduce((sum, row) => sum + pick(row), 0) / 7;

  const month = today.slice(0, 7);
  const monthLeads = leads.filter((lead) => dayKey(lead.at).startsWith(month)).length;
  const weekLeads = perDay.slice(-7).reduce((sum, row) => sum + row.total, 0);
  const goalP = Math.min(1, monthLeads / Math.max(1, target));
  const leadDelta =
    yesterdayRow && yesterdayRow.total > 0
      ? Math.round(((todayRow.total - yesterdayRow.total) / yesterdayRow.total) * 100)
      : null;

  const waiting = useMemo(
    () => (messages ?? []).filter(isWaiting).sort((a, b) => messageAt(b) - messageAt(a)),
    [messages],
  );
  const pendingReviews = useMemo(() => data.reviews ?? [], [data.reviews]);
  const openLeads = useMemo(() => leads.filter((lead) => lead.isNew), [leads]);

  /* saat saat (08–21): talep + mesaj */
  const H0 = 8;
  const H1 = 21;
  const hourNow = hourOf(now);
  const hours = useMemo(() => {
    const rows = Array.from({ length: H1 - H0 + 1 }, (_, index) => ({ h: H0 + index, v: 0 }));
    const add = (ms: number) => {
      if (dayKey(ms) !== today) return;
      const slot = rows[Math.min(rows.length - 1, Math.max(0, hourOf(ms) - H0))];
      slot.v += 1;
    };
    for (const lead of leads) add(lead.at);
    for (const item of messages ?? []) add(msOf(item.createdAt));
    return rows;
  }, [leads, messages, today]);
  const hourMax = Math.max(1, ...hours.map((row) => row.v));
  const bestHour = hours.reduce((best, row) => (row.v > best.v ? row : best), hours[0]);

  /* akış: talepler + mesajlar + yorumlar */
  type FeedItem = { key: string; icon: string; color: string; title: string; sub: string; right: string; at: number; href: string };
  const feed = useMemo<FeedItem[]>(() => {
    const items: FeedItem[] = leads.slice(0, 20).map((lead) => ({
      key: lead.key,
      icon: LEAD_META[lead.kind].icon,
      color: LEAD_META[lead.kind].color,
      title: `${firstName(lead.name)} · ${lead.title}`,
      sub: `${LEAD_META[lead.kind].label} · ${lead.detail}`,
      right: lead.amount ?? LEAD_META[lead.kind].label,
      at: lead.at,
      href: lead.href,
    }));
    for (const item of (messages ?? []).slice(0, 12)) {
      items.push({
        key: `msg:${item.id}`,
        icon: "message-circle",
        color: MSG_COLOR,
        title: `${firstName(item.fullName)} · ${item.subject || "Mesaj"}`,
        sub: item.lastMessage || item.message || "",
        right: isWaiting(item) ? "Bekliyor" : "Mesaj",
        at: messageAt(item),
        href: ROUTES.adminMessages,
      });
    }
    for (const item of pendingReviews.slice(0, 8)) {
      items.push({
        key: `review:${item.id}`,
        icon: "star",
        color: REVIEW_COLOR,
        title: `${firstName(item.fullName)} · ${"★".repeat(Math.max(0, Math.min(5, item.rating)))}`,
        sub: `${item.productTitle} · ${item.comment}`,
        right: "Yorum",
        at: msOf(item.createdAt),
        href: ROUTES.adminReviews,
      });
    }
    return items.sort((a, b) => b.at - a.at);
  }, [leads, messages, pendingReviews]);
  const feedToday = feed.filter((item) => dayKey(item.at) === today);
  const showToday = feedToday.length > 0;
  const feedList = showToday ? feedToday.slice(0, 6) : feed.slice(0, 4);
  const fmtWhen = (ms: number) =>
    dayKey(ms) === today
      ? new Date(ms).toLocaleTimeString("tr-TR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" })
      : new Date(ms).toLocaleDateString("tr-TR", { timeZone: TZ, day: "numeric", month: "short" });

  /* ---- yeni olaylar: ilk yüklemeden sonra görülen yeni kimlikler ---- */
  const [events, setEvents] = useState<TvEvent[]>([]);
  const [focus, setFocus] = useState<{ spot: Spot; until: number } | null>(null);
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!leadsReady || messages === null || data.reviews === null) return;
    const msgKey = (item: ContactMessage) => `c:${item.id}:${item.lastMessageAt || item.createdAt}`;
    const ids = [
      ...leads.map((lead) => lead.key),
      ...waiting.map(msgKey),
      ...pendingReviews.map((item) => `r:${item.id}`),
    ];
    if (!seen.current) {
      seen.current = new Set(ids); // ilk açılışta mevcutlar duyurulmaz
      return;
    }
    const known = seen.current;
    const fresh: TvEvent[] = [];
    for (const lead of leads) {
      if (known.has(lead.key)) continue;
      fresh.push({
        id: lead.key,
        kind: "lead",
        icon: LEAD_META[lead.kind].icon,
        title: `Yeni ${LEAD_META[lead.kind].label.toLocaleLowerCase("tr-TR")} talebi · ${firstName(lead.name)}`,
        sub: lead.title,
      });
    }
    for (const item of waiting) {
      const key = msgKey(item);
      if (known.has(key)) continue;
      fresh.push({ id: key, kind: "msg", icon: "message-circle", title: `Yeni mesaj · ${firstName(item.fullName)}`, sub: item.lastMessage || item.message || "", chatId: item.id });
    }
    for (const item of pendingReviews) {
      const key = `r:${item.id}`;
      if (known.has(key)) continue;
      fresh.push({ id: key, kind: "review", icon: "star", title: `Yeni yorum · ${"★".repeat(Math.max(0, Math.min(5, item.rating)))}`, sub: `${firstName(item.fullName)} · ${item.productTitle}` });
    }
    ids.forEach((id) => known.add(id));
    if (!fresh.length) return;
    const act: Spot | null = fresh.some((item) => item.kind === "msg")
      ? "msg"
      : fresh.some((item) => item.kind === "review")
        ? "onay"
        : "ara";
    const timer = window.setTimeout(() => {
      setEvents((list) => [...list, ...fresh].slice(-3));
      setFocus({ spot: act, until: Date.now() + 20_000 });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [leads, waiting, pendingReviews, leadsReady, messages, data.reviews]);
  useEffect(() => {
    if (!events.length) return;
    const timer = window.setTimeout(() => setEvents((list) => list.slice(1)), 6500);
    return () => window.clearTimeout(timer);
  }, [events]);
  const ev = events[0];

  /* olay sesi: kısa zil (WebAudio, dosya yok); varsayılan kapalı */
  useEffect(() => {
    if (!ev || !sound) return;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ac = new Ctx();
      const notes = ev.kind === "msg" ? [1046.5, 784, 1046.5] : ev.kind === "review" ? [784, 988, 1175] : [880, 1318.5];
      notes.forEach((freq, index) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        const t0 = ac.currentTime + index * 0.16;
        gain.gain.setValueAtTime(0, t0);
        gain.gain.linearRampToValueAtTime(0.18, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.5);
        osc.connect(gain).connect(ac.destination);
        osc.start(t0);
        osc.stop(t0 + 0.55);
      });
      window.setTimeout(() => void ac.close().catch(() => {}), 1500);
    } catch {
      /* ses desteklenmiyor */
    }
  }, [ev, sound]);

  /* ---- spot seçimi ---- */
  const topPaths = analytics?.topPaths ?? [];
  const spots = (["msg", "onay", "ara", "top", "todo"] as Spot[]).filter(
    (spot) =>
      (spot !== "msg" || waiting.length > 0) &&
      (spot !== "onay" || pendingReviews.length > 0) &&
      (spot !== "ara" || openLeads.length > 0) &&
      (spot !== "top" || topPaths.length > 0),
  );
  const [pinned, setPinned] = useState<string | null>(null);
  const [arm, setArm] = useState<string | null>(null);
  const focused = focus && focus.until > now && spots.includes(focus.spot) ? focus.spot : null;
  const cur: Spot =
    hold && arm && spots.includes("onay")
      ? "onay"
      : hold && pinned !== null && spots.includes("msg")
        ? "msg"
        : (focused ?? spots[spotIndex % spots.length] ?? "todo");
  const chat = waiting.find((item) => item.id === pinned) ?? waiting[0] ?? null;

  /* ---- mesaja hızlı yanıt (mevcut replyToContactMessage) ---- */
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "err" | "msg" } | null>(null);
  const showToast = (text: string, tone: "ok" | "err" | "msg") => {
    setToast({ text, tone });
    window.setTimeout(() => setToast(null), 3200);
  };
  const sendReply = async (text: string) => {
    const clean = text.trim();
    if (!clean || !chat || sending) return;
    setSending(true);
    try {
      await replyToContactMessage(chat.id, clean);
      setReply("");
      showToast(`✓ ${firstName(chat.fullName)} kişisine yanıt gönderildi`, "msg");
      setPinned(null);
      setHold(false);
    } catch (reason) {
      showToast(`Gönderilemedi: ${reason instanceof Error ? reason.message : "tekrar dene"}`, "err");
    } finally {
      setSending(false);
    }
  };
  const openChat = (id: string) => {
    setPinned(id);
    setHold(true);
  };

  /* ---- yorum onayı (çift dokunuş) ---- */
  const [busyId, setBusyId] = useState<string | null>(null);
  const approve = async (review: ProductReview) => {
    if (arm !== review.id) {
      setArm(review.id);
      setHold(true);
      return;
    }
    setBusyId(review.id);
    try {
      await updateProductReviewStatus(review.id, "approved", review.adminNote);
      showToast(`✓ ${firstName(review.fullName)} yorumu onaylandı, sitede yayında`, "ok");
      refresh();
    } catch (reason) {
      showToast(`Onaylanamadı: ${reason instanceof Error ? reason.message : "tekrar dene"}`, "err");
    } finally {
      setBusyId(null);
      setArm(null);
      setHold(false);
    }
  };

  /* ---- hedef düzenleme ---- */
  const [editTarget, setEditTarget] = useState(false);
  const saveTarget = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = Number(new FormData(event.currentTarget).get("hedef"));
    if (Number.isFinite(value) && value > 0) writeTarget(value);
    setEditTarget(false);
  };

  /* ---- kutular ---- */
  const trend = analytics?.trend ?? [];
  const visitorsY = trend.length > 1 ? trend[trend.length - 2].visitors : null;
  const visitorsAvg = trend.length > 1 ? trend.slice(-8, -1).reduce((sum, row) => sum + row.visitors, 0) / Math.max(1, trend.slice(-8, -1).length) : 0;
  const todayMessages = todayRow?.msg ?? 0;
  const tiles = [
    {
      key: "visit",
      icon: "users",
      label: "Ziyaretçi",
      value: analytics?.todayVisitors ?? 0,
      y: visitorsY,
      sub: analytics ? `dün ${visitorsY ?? 0} · 7 gün ort. ${intFmt.format(Math.round(visitorsAvg))}` : "analitik yükleniyor…",
      color: VISIT_COLOR,
      series: trend.map((row) => row.visitors),
    },
    {
      key: "quote",
      icon: "sparkles",
      label: "Teklif",
      value: todayRow?.quote ?? 0,
      y: yesterdayRow?.quote ?? 0,
      sub: `dün ${yesterdayRow?.quote ?? 0} · 7 gün ort. ${avg7((row) => row.quote).toLocaleString("tr-TR", { maximumFractionDigits: 1 })}`,
      color: LEAD_META.quote.color,
      series: perDay.map((row) => row.quote),
    },
    {
      key: "sell",
      icon: "camera",
      label: "Eşya alım",
      value: todayRow?.sell ?? 0,
      y: yesterdayRow?.sell ?? 0,
      sub: `dün ${yesterdayRow?.sell ?? 0} · 7 gün ort. ${avg7((row) => row.sell).toLocaleString("tr-TR", { maximumFractionDigits: 1 })}`,
      color: LEAD_META.sell.color,
      series: perDay.map((row) => row.sell),
    },
    {
      key: "msg",
      icon: "message-circle",
      label: "Mesaj",
      value: todayMessages,
      y: yesterdayRow?.msg ?? 0,
      sub: waiting.length ? `${waiting.length} cevap bekliyor` : `dün ${yesterdayRow?.msg ?? 0} · hepsi yanıtlandı`,
      color: MSG_COLOR,
      series: perDay.map((row) => row.msg),
    },
  ];

  /* ---- alt şerit: son ilanlar + satılanlar ---- */
  const products = data.products ?? [];
  const latest = products
    .filter((item) => item.status === "active")
    .sort((a, b) => msOf(b.createdAt) - msOf(a.createdAt))
    .slice(0, 5);
  const sold = products
    .filter((item) => item.status === "sold_out")
    .sort((a, b) => msOf(b.updatedAt) - msOf(a.updatedAt))
    .slice(0, 4);
  const activeCount = products.filter((item) => item.status === "active").length;
  const ticker = [
    `Bu ay ${monthLeads} talep · hedefin %${Math.round(goalP * 100)}'i`,
    ...latest.map((item) => `Yeni ilan: ${item.title}${item.price ? ` · ${tl(item.price)}` : ""}`),
    ...sold.map((item) => `Satıldı: ${item.title}`),
    `Sitede şu an ${analytics?.activeNow ?? 0} ziyaretçi`,
    activeCount ? `${activeCount} ürün yayında` : null,
    openLeads.length ? `${openLeads.length} talep dönüş bekliyor` : "Bekleyen talep yok, her şey yolunda",
  ].filter(Boolean) as string[];

  const time = new Date(now).toLocaleTimeString("tr-TR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
  const sec = String(second % 60).padStart(2, "0");
  const dateLabel = new Date(now).toLocaleDateString("tr-TR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
  const spotColor: Record<Spot, string> = { msg: MSG_COLOR, onay: REVIEW_COLOR, ara: "#e2b100", top: VISIT_COLOR, todo: "#c4b5fd" };
  const todos = [
    { label: "Teklif", value: openLeads.filter((lead) => lead.kind === "quote").length, href: ROUTES.adminQuoteRequests },
    { label: "Eşya alım", value: openLeads.filter((lead) => lead.kind === "sell").length, href: ROUTES.adminSellRequests },
    { label: "Nakliye", value: openLeads.filter((lead) => lead.kind === "moving").length, href: ROUTES.adminMovingRequests },
    { label: "Ürün talebi", value: openLeads.filter((lead) => lead.kind === "alert").length, href: ROUTES.adminProductAlerts },
    { label: "Mesaj", value: waiting.length, href: ROUTES.adminMessages },
    { label: "Yorum", value: pendingReviews.length, href: ROUTES.adminReviews },
  ].filter((item) => item.value > 0);
  const todoTotal = todos.reduce((sum, item) => sum + item.value, 0);
  const topMax = Math.max(1, ...topPaths.map((item) => item.views));

  return (
    <div className="tv" role="dialog" aria-modal="true" aria-label="Canlı ekran">
      <span className="tv-aurora" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span className="tv-grid" aria-hidden="true" />
      <span className="tv-noise" aria-hidden="true" />
      {!reducedMotion && (
        <span className="tv-parts" aria-hidden="true">
          {Array.from({ length: 22 }, (_, index) => (
            <i
              key={index}
              style={
                {
                  "--x": `${(index * 37) % 100}%`,
                  "--d": `${12 + ((index * 7) % 14)}s`,
                  "--w": `${-((index * 3.3) % 20)}s`,
                  "--s": `${0.4 + ((index * 13) % 10) / 10}`,
                } as CSSProperties
              }
            />
          ))}
        </span>
      )}

      <div className="tv-wrap">
        {/* ---- üst çubuk ---- */}
        <header className="tv-top">
          <span className="tv-logo">
            UĞURBEY<b>SPOT</b>
          </span>
          <span className="tv-live">
            <span className="tv-dot" /> <span className="tv-hide-sm">CANLI</span>
          </span>
          <span className="tv-date">{dateLabel}</span>
          <span className="tv-radar" title="Sitede şu an">
            <span className="tv-radar-rings" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <Icon name="eye" className="tv-radar-ico" />
            <b className="tv-display tv-tabular">{analytics?.activeNow ?? 0}</b>
            <span className="tv-hide-sm">sitede</span>
          </span>
          <span className="tv-clock tv-display tv-tabular">
            <span className="tv-clock-hm">{time}</span>
            <span className="tv-clock-s">{sec}</span>
          </span>
          {!isFullscreen && (
            <button type="button" onClick={enterFullscreen} className="tv-x" aria-label="Tam ekran yap" title="Tam ekran">
              <svg viewBox="0 0 24 24" className="tv-x-ico" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
              </svg>
            </button>
          )}
          <button
            type="button"
            onClick={() => setSound(!sound)}
            className="tv-x"
            aria-pressed={sound}
            aria-label={sound ? "Olay sesini kapat" : "Olay sesini aç"}
            title={sound ? "Ses açık" : "Ses kapalı"}
          >
            <svg viewBox="0 0 24 24" className="tv-x-ico" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
              {sound ? <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /> : <path d="m16 9.5 5 5m0-5-5 5" />}
            </svg>
          </button>
          <button type="button" onClick={onClose} className="tv-x tv-x--close" aria-label="Canlı ekrandan çık (Esc)">
            <Icon name="x" className="tv-x-ico" />
          </button>
        </header>

        {/* ---- üst blok: talepler + 2×2 kutular ---- */}
        <section className="tv-row tv-row--top">
          <div className="tv-card tv-hero" style={{ "--c": "var(--tv-gold)" } as CSSProperties}>
            <div className="tv-hero-head">
              <div className="tv-hero-main">
                <p className="tv-k">Bugünkü talepler</p>
                <p className="tv-big tv-display tv-tabular">
                  <CountUp value={todayRow?.total ?? 0} ms={1400} />
                </p>
                <div className="tv-chips">
                  {leadDelta != null ? (
                    <span className={`tv-chip ${leadDelta >= 0 ? "is-up" : "is-down"}`}>
                      {leadDelta >= 0 ? "▲" : "▼"} %{Math.abs(leadDelta)} dünden
                    </span>
                  ) : (
                    <span className="tv-chip">Merhaba {firstName(staff) === "Müşteri" ? "" : firstName(staff)} · bol satışlar</span>
                  )}
                  <span className="tv-chip">7 gün {weekLeads}</span>
                  <span className="tv-chip">Ay {monthLeads}</span>
                  <span className="tv-chip tv-chip--soft">teklif + eşya alım + nakliye + ürün talebi</span>
                </div>
              </div>
              <div className="tv-goal" style={{ "--p": goalP } as CSSProperties}>
                {editTarget ? (
                  <form className="tv-goal-edit" onSubmit={saveTarget}>
                    <label htmlFor="tv-hedef">Aylık hedef</label>
                    <input id="tv-hedef" name="hedef" type="number" min={1} max={100000} defaultValue={target} autoFocus />
                    <span>
                      <button type="submit">Kaydet</button>
                      <button type="button" onClick={() => setEditTarget(false)}>
                        Vazgeç
                      </button>
                    </span>
                  </form>
                ) : (
                  <button type="button" className="tv-goal-btn" onClick={() => setEditTarget(true)} title={`Aylık hedef ${target} talep · değiştirmek için dokun`}>
                    <svg viewBox="0 0 100 100" aria-hidden="true">
                      <circle cx="50" cy="50" r="42" className="tv-goal-bg" />
                      <circle cx="50" cy="50" r="42" className="tv-goal-fg" pathLength={100} />
                    </svg>
                    <span className="tv-goal-t">
                      <b className="tv-display tv-tabular">%{Math.round(goalP * 100)}</b>
                      <span>
                        {monthLeads}/{target} talep
                      </span>
                    </span>
                  </button>
                )}
              </div>
            </div>
            <div className="tv-hero-foot">
              <Spark values={perDay.map((row) => row.total)} color="#e2b100" className="tv-hero-spark" />
              <div className="tv-spark-axis">
                <span>14 gün önce</span>
                <span>bugün</span>
              </div>
            </div>
          </div>

          <div className="tv-tiles">
            {tiles.map((tile, index) => {
              const diff = tile.y == null ? null : tile.value - tile.y;
              return (
                <div key={tile.key} className="tv-card tv-tile" style={{ "--c": tile.color, "--i": index } as CSSProperties}>
                  <div className="tv-tile-head">
                    <span className="tv-ico">
                      <Icon name={tile.icon} />
                    </span>
                    <p className="tv-k tv-truncate">
                      {tile.label}
                      <span className="tv-hide-md"> · bugün</span>
                    </p>
                    {diff != null && diff !== 0 && (
                      <span className={`tv-chip ${diff > 0 ? "is-up" : "is-down"}`}>{diff > 0 ? `+${diff}` : diff}</span>
                    )}
                  </div>
                  <div className="tv-tile-foot">
                    <div className="tv-tile-val">
                      <p className="tv-num tv-display tv-tabular">
                        <CountUp value={tile.value} ms={1200} />
                      </p>
                      <p className="tv-tile-sub">{tile.sub}</p>
                    </div>
                    {tile.series.some((value) => value > 0) && <Spark values={tile.series} color={tile.color} className="tv-mini-spark" />}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ---- alt blok: saat saat · akış · spot ---- */}
        <section className="tv-row tv-row--bottom">
          {/* saat saat */}
          <div className="tv-card" style={{ "--c": "#e2b100", "--i": 1 } as CSSProperties}>
            <p className="tv-k tv-k-row">
              <Icon name="bar-chart" className="tv-k-ico" /> Saat saat bugün
              {bestHour.v > 0 && <span className="tv-k-aside">en yoğun {String(bestHour.h).padStart(2, "0")}:00</span>}
            </p>
            <div className="tv-hours">
              {hours.map((row, index) => (
                <div
                  key={row.h}
                  className={`tv-hour ${row.h === hourNow ? "is-now" : ""} ${row.h > hourNow ? "is-future" : ""}`}
                  style={{ "--i": index } as CSSProperties}
                >
                  <span className="tv-hour-bar" style={{ "--h": `${row.v ? Math.max(6, (row.v / hourMax) * 100) : 3}%` } as CSSProperties}>
                    {row.v > 0 && <em>{row.v}</em>}
                  </span>
                  <span className="tv-hour-l">{row.h % 2 === 0 ? row.h : ""}</span>
                </div>
              ))}
            </div>
            <p className="tv-foot-note">talep + mesaj, saat başına</p>
          </div>

          {/* akış */}
          <div className="tv-card tv-feed-card" style={{ "--c": "#e2b100", "--i": 2 } as CSSProperties}>
            <p className="tv-k tv-k-row">
              <Icon name="inbox" className="tv-k-ico tv-gold" /> {showToday ? `Bugün gelenler · ${feedToday.length}` : "Son gelenler"}
            </p>
            {feed.length === 0 ? (
              <div className="tv-empty">
                <TruckArt />
                <p>İlk talep bekleniyor</p>
              </div>
            ) : (
              <>
                {!showToday && (
                  <div className="tv-wait">
                    <TruckArt small />
                    <span>
                      <b>Bugünün ilk talebi bekleniyor</b>
                      <span>{yesterdayRow ? `Dün ${yesterdayRow.total} talep · ${yesterdayRow.msg} mesaj` : "Kamyon hazır, yol açık"}</span>
                    </span>
                  </div>
                )}
                <ul className="tv-feed">
                  {feedList.map((item, index) => (
                    <li key={item.key} className={`tv-sale ${showToday ? "" : "is-old"}`} style={{ "--i": index, "--c": item.color } as CSSProperties}>
                      <span className="tv-sale-ico">
                        <Icon name={item.icon} />
                      </span>
                      <span className="tv-sale-text">
                        <b>{item.title}</b>
                        <span>
                          {fmtWhen(item.at)} · {item.sub}
                        </span>
                      </span>
                      <span className="tv-amt tv-display tv-tabular">{item.right}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          {/* dönen spot */}
          <div key={`${cur}-${spotIndex}`} className="tv-card tv-spot" style={{ "--c": spotColor[cur] } as CSSProperties}>
            {cur === "msg" && chat && (
              <>
                <p className="tv-k tv-k-row">
                  <Icon name="message-circle" className="tv-k-ico" /> Cevap bekleyen mesaj · {waiting.length}
                  {hold ? (
                    <button type="button" onClick={() => (setHold(false), setPinned(null))} className="tv-k-aside tv-k-btn">
                      devam ▸
                    </button>
                  ) : (
                    <Link href={ROUTES.adminMessages} className="tv-k-aside tv-k-btn">
                      Mesaja git ↗
                    </Link>
                  )}
                </p>
                {waiting.length > 1 && (
                  <div className="tv-chat-tabs">
                    {waiting.slice(0, 4).map((item) => (
                      <button key={item.id} type="button" onClick={() => openChat(item.id)} data-on={item.id === chat.id ? "1" : undefined}>
                        {firstName(item.fullName)}
                        {item.status === "new" && <i />}
                      </button>
                    ))}
                  </div>
                )}
                <div className="tv-bubble">
                  <b>
                    {chat.fullName || "Ziyaretçi"}
                    {chat.subject ? ` · ${chat.subject}` : ""}
                  </b>
                  <p>{chat.lastMessage || chat.message}</p>
                </div>
                <div className="tv-quick">
                  {QUICK_REPLIES.map((text) => (
                    <button key={text} type="button" disabled={sending} onClick={() => void sendReply(text)}>
                      {text}
                    </button>
                  ))}
                </div>
                <form
                  className="tv-reply"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void sendReply(reply);
                  }}
                >
                  <input
                    value={reply}
                    onChange={(event) => {
                      setReply(event.target.value);
                      setHold(true);
                      setPinned(chat.id);
                    }}
                    onFocus={() => {
                      setHold(true);
                      setPinned(chat.id);
                    }}
                    placeholder={`${firstName(chat.fullName)} kişisine yaz…`}
                    aria-label="Yanıt yaz"
                    enterKeyHint="send"
                    maxLength={2000}
                  />
                  <button type="submit" disabled={sending || !reply.trim()} aria-label="Gönder">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M21 3 10 14M21 3l-7 18-4-7-7-4 18-7Z" />
                    </svg>
                  </button>
                </form>
              </>
            )}

            {cur === "onay" && (
              <>
                <p className="tv-k tv-k-row">
                  <Icon name="star" className="tv-k-ico" /> Onay bekleyen yorum · {pendingReviews.length}
                  {hold && arm && (
                    <button type="button" onClick={() => (setArm(null), setHold(false))} className="tv-k-aside tv-k-btn">
                      vazgeç
                    </button>
                  )}
                </p>
                <ul className="tv-list">
                  {pendingReviews.slice(0, 3).map((review, index) => (
                    <li key={review.id} className="tv-pend" style={{ "--i": index } as CSSProperties}>
                      <span className="tv-pend-ico">{Math.max(0, Math.min(5, review.rating))}★</span>
                      <span className="tv-pend-text">
                        <b>“{review.comment}”</b>
                        <span>
                          {firstName(review.fullName)} · {review.productTitle}
                        </span>
                      </span>
                      <button type="button" disabled={busyId === review.id} onClick={() => void approve(review)} className={`tv-ok ${arm === review.id ? "is-arm" : ""}`}>
                        {busyId === review.id ? "…" : arm === review.id ? "Emin misin?" : "Onayla"}
                      </button>
                    </li>
                  ))}
                </ul>
                {pendingReviews.length > 3 && <p className="tv-more">+{pendingReviews.length - 3} yorum daha · panelden</p>}
              </>
            )}

            {cur === "ara" && (
              <>
                <p className="tv-k tv-k-row">
                  <Icon name="phone" className="tv-k-ico" /> Aranacak yeni talepler · {openLeads.length}
                </p>
                <ul className="tv-list">
                  {openLeads.slice(0, 4).map((lead, index) => (
                    <li key={lead.key} className="tv-call" style={{ "--i": index, "--c2": LEAD_META[lead.kind].color } as CSSProperties}>
                      <span className="tv-call-text">
                        <b>
                          {lead.name} · <em>{LEAD_META[lead.kind].label}</em>
                        </b>
                        <span>
                          {fmtWhen(lead.at)} · {lead.title}
                        </span>
                      </span>
                      {lead.phone && (
                        <span className="tv-call-acts">
                          <a href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`} aria-label={`${lead.name} kişisini ara`}>
                            <Icon name="phone" />
                          </a>
                          <a href={`https://wa.me/${waNumber(lead.phone)}`} target="_blank" rel="noopener noreferrer" aria-label={`${lead.name} kişisine WhatsApp`} className="is-wa">
                            WA
                          </a>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}

            {cur === "top" && (
              <>
                <p className="tv-k tv-k-row">
                  <Icon name="eye" className="tv-k-ico" /> Bugün en çok bakılanlar
                </p>
                <ul className="tv-list tv-list--bars">
                  {topPaths.slice(0, 5).map((item, index) => (
                    <li key={item.path}>
                      <div className="tv-bar-row">
                        <span className="tv-truncate">
                          <span className={`tv-rank r${index + 1}`}>{index + 1}</span>
                          {item.path}
                        </span>
                        <b className="tv-display tv-tabular">{intFmt.format(item.views)}</b>
                      </div>
                      <div className="tv-track">
                        <span style={{ "--w": `${(item.views / topMax) * 100}%`, "--i": index } as CSSProperties} />
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {cur === "todo" && (
              <>
                <p className="tv-k tv-k-row">
                  <Icon name="clock" className="tv-k-ico" /> Bekleyen işler · {todoTotal}
                </p>
                {todos.length ? (
                  <ul className="tv-list tv-todo-grid">
                    {todos.map((item, index) => (
                      <li key={item.label} className="tv-todo" style={{ "--i": index } as CSSProperties}>
                        <b className="tv-display tv-tabular">{item.value}</b>
                        <span>{item.label}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="tv-allgood">Her şey yolunda ✓</p>
                )}
              </>
            )}

            <div className="tv-dots" aria-hidden="true">
              {spots.map((spot) => (
                <span key={spot} data-on={spot === cur ? "1" : undefined} />
              ))}
            </div>
          </div>
        </section>

        <div className="tv-ticker" aria-hidden="true">
          <div className="tv-ticker-in">
            {[...ticker, ...ticker].map((text, index) => (
              <span key={index}>
                <i /> {text}
              </span>
            ))}
          </div>
        </div>
      </div>

      {toast && (
        <p className={`tv-sent is-${toast.tone}`} role="status">
          {toast.text}
        </p>
      )}

      {ev && (
        <div
          key={ev.id}
          className={`tv-event is-${ev.kind}`}
          role="status"
          aria-live="polite"
          onClick={() => {
            if (ev.chatId) openChat(ev.chatId);
            else setFocus({ spot: ev.kind === "review" ? "onay" : "ara", until: Date.now() + 30_000 });
            setEvents((list) => list.slice(1));
          }}
        >
          {!reducedMotion && (
            <span className="tv-confetti" aria-hidden="true">
              {Array.from({ length: 18 }, (_, index) => (
                <i key={index} style={{ "--k": index } as CSSProperties} />
              ))}
            </span>
          )}
          <span className="tv-event-ico">
            <Icon name={ev.icon} />
          </span>
          <span className="tv-event-text">
            <b className="tv-display">{ev.title}</b>
            <span>{ev.sub}</span>
          </span>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------
   Sayı sayacı: değer değişince yumuşakça sayar (ilk görünüşte 0'dan).
   Metin span'e doğrudan yazılır; hareket azaltılmışsa doğrudan yazar.
--------------------------------------------------------- */
const easeOut = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));

function CountUp({ value, ms = 900 }: { value: number; ms?: number }) {
  const el = useRef<HTMLSpanElement>(null);
  const from = useRef(0);
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const start = from.current;
    const end = value;
    from.current = end;
    const write = (n: number) => {
      node.textContent = intFmt.format(Math.round(n));
    };
    if (start === end || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      write(end);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = easeOut((t - t0) / ms);
      write(start + (end - start) * k);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      write(end);
    };
  }, [value, ms]);
  return <span ref={el}>{intFmt.format(value)}</span>;
}

/* ---------------------------------------------------------
   Kendiliğinden çizilen alan grafiği (SVG)
--------------------------------------------------------- */
function Spark({ values, color, className = "" }: { values: number[]; color: string; className?: string }) {
  const id = `tvsp${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  if (values.length < 2) return null;
  const max = Math.max(1, ...values);
  const W = 100;
  const H = 40;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * W, H - 4 - (v / max) * (H - 8)] as const);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i += 1) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    d += ` Q${x0},${y0} ${(x0 + x1) / 2},${(y0 + y1) / 2}`;
  }
  const [lx, ly] = pts[pts.length - 1];
  d += ` T${lx},${ly}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={`tv-spark ${className}`} style={{ "--sc": color } as CSSProperties} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.45" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L${W},${H} L0,${H} Z`} fill={`url(#${id})`} className="tv-spark-fill" />
      <path d={d} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" pathLength={100} className="tv-spark-line" />
      <path d={`M${lx},${ly} l0.01,0`} stroke={color} strokeWidth="9" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="tv-spark-dot" />
    </svg>
  );
}

/* ---------------------------------------------------------
   Boş akış: yolda giden nakliye kamyonu (dönen tekerlekler, akan yol)
--------------------------------------------------------- */
function TruckArt({ small = false }: { small?: boolean }) {
  const wheel = (cx: number) => (
    <g className="tv-wheel" style={{ transformOrigin: `${cx}px 70px` }}>
      <circle cx={cx} cy="70" r="9" fill="#14130f" stroke="currentColor" strokeWidth="3" />
      <path d={`M${cx - 6} 70h12M${cx} 64v12`} stroke="currentColor" strokeWidth="1.4" opacity="0.6" />
    </g>
  );
  return (
    <svg viewBox="0 0 160 96" className={`tv-ride ${small ? "is-small" : ""}`} aria-hidden="true">
      <g className="tv-bob">
        <rect x="18" y="26" width="78" height="40" rx="4" fill="none" stroke="currentColor" strokeWidth="3.2" />
        <path d="M96 38h22l14 14v14H96z" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinejoin="round" />
        <path d="M102 44h13l8 8h-21z" fill="currentColor" opacity="0.35" />
        <path d="M30 40h20M30 50h34" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" opacity="0.6" />
        {wheel(40)}
        {wheel(114)}
      </g>
      <g className="tv-road">
        {Array.from({ length: 8 }, (_, i) => (
          <rect key={i} x={i * 24} y="86" width="12" height="2.5" rx="1.2" fill="currentColor" opacity="0.35" />
        ))}
      </g>
    </svg>
  );
}
