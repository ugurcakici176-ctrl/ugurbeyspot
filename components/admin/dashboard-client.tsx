"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";

import TrafficChart from "@/components/admin/dashboard/traffic-chart";
import TvMode from "@/components/admin/tv/tv-mode";
import {
  EmptyState,
  RequestStatusBadge,
  Skeleton,
  SkeletonRows,
  StatCard,
  StatGrid,
  type StatusKind,
} from "@/components/admin/ui";
import Icon from "@/components/ui/icon";
import { useAdminSession } from "@/hooks/use-admin-session";
import { ROUTES } from "@/lib/constants";
import type { LiveAnalyticsSummary } from "@/lib/live-analytics";
import { getContactMessages } from "@/lib/messages";
import { districtLabel, getMovingService } from "@/lib/moving-data";
import { getMovingRequests, type MovingRequest } from "@/lib/moving-requests";
import { getProductAlerts, type ProductAlert } from "@/lib/product-alerts";
import { getProductReviews } from "@/lib/product-reviews";
import { getProducts } from "@/lib/products";
import { getQuickQuoteRequests } from "@/lib/quote-requests";
import { getSellRequests } from "@/lib/sell-requests";
import type { ContactMessage, Product, ProductReview, QuoteRequest, SellRequest } from "@/lib/types";

/* ---------------------------------------------------------
   Zaman: render içinde Date.now() yok → dakikalık dış depo
--------------------------------------------------------- */
function subscribeMinute(onChange: () => void) {
  const id = window.setInterval(onChange, 30_000);
  return () => window.clearInterval(id);
}
const getMinute = () => Math.floor(Date.now() / 60_000);
const getServerMinute = () => 0;

function relativeTime(iso: string, nowMs: number): string {
  const time = new Date(iso).getTime();
  if (!nowMs || Number.isNaN(time)) return "";
  const minutes = Math.max(0, Math.round((nowMs - time) / 60_000));
  if (minutes < 1) return "şimdi";
  if (minutes < 60) return `${minutes} dk önce`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} sa önce`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} gün önce`;
  return new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short" }).format(new Date(time));
}

function greetingFor(hour: number): string {
  if (hour < 5) return "İyi geceler";
  if (hour < 12) return "Günaydın";
  if (hour < 18) return "İyi günler";
  return "İyi akşamlar";
}

const numberFormat = new Intl.NumberFormat("tr-TR");

/* ---------------------------------------------------------
   Veri
--------------------------------------------------------- */
interface DashboardData {
  products: Product[] | null;
  quotes: QuoteRequest[] | null;
  sells: SellRequest[] | null;
  moving: MovingRequest[] | null;
  messages: ContactMessage[] | null;
  reviews: ProductReview[] | null;
  alerts: ProductAlert[] | null;
}

const EMPTY_DATA: DashboardData = {
  products: null,
  quotes: null,
  sells: null,
  moving: null,
  messages: null,
  reviews: null,
  alerts: null,
};

function settled<T>(result: PromiseSettledResult<T>, label: string): T | null {
  if (result.status === "fulfilled") return result.value;
  console.error(`Dashboard: ${label} yüklenemedi`, result.reason);
  return null;
}

interface InboxItem {
  id: string;
  kind: StatusKind;
  icon: string;
  tone: string;
  title: string;
  detail: string;
  status: string;
  at: string;
  href: string;
}

export default function DashboardClient() {
  const { session } = useAdminSession();
  const [data, setData] = useState<DashboardData>(EMPTY_DATA);
  const [tvOpen, setTvOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [analytics, setAnalytics] = useState<LiveAnalyticsSummary | null>(null);
  const [analyticsState, setAnalyticsState] = useState<"loading" | "ready" | "error">("loading");

  const minute = useSyncExternalStore(subscribeMinute, getMinute, getServerMinute);
  const nowMs = minute * 60_000;

  /* İçerik verisi */
  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      getProducts({ includePassive: true }),
      getQuickQuoteRequests(),
      getSellRequests(),
      getMovingRequests(),
      getContactMessages(),
      getProductReviews("pending"),
      getProductAlerts(),
    ]).then((results) => {
      if (!active) return;
      const [products, quotes, sells, moving, messages, reviews, alerts] = results;
      const next: DashboardData = {
        products: settled(products, "ürünler"),
        quotes: settled(quotes, "teklifler"),
        sells: settled(sells, "satış talepleri"),
        moving: settled(moving, "nakliye talepleri"),
        messages: settled(messages, "mesajlar"),
        reviews: settled(reviews, "yorumlar"),
        alerts: settled(alerts, "ürün talepleri"),
      };
      setData(next);
      setFailed(Object.values(next).every((value) => value === null));
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  /* Canlı analitik (30 sn'de bir, sekme görünürken) */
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
        if (active) {
          setAnalytics(payload);
          setAnalyticsState("ready");
        }
      } catch (reason) {
        console.error("Analytics could not be loaded:", reason);
        if (active) setAnalyticsState((state) => (state === "ready" ? state : "error"));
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

  const retry = useCallback(() => {
    setLoading(true);
    setFailed(false);
    setReloadKey((value) => value + 1);
  }, []);

  /* Özetler */
  const summary = useMemo(() => {
    const products = data.products ?? [];
    const openQuotes = (data.quotes ?? []).filter((item) => item.status === "new");
    const openSells = (data.sells ?? []).filter((item) => item.status === "new");
    const openMoving = (data.moving ?? []).filter((item) => item.status === "new");
    const openAlerts = (data.alerts ?? []).filter((item) => item.status === "new");
    const unread = (data.messages ?? []).filter((item) => item.status === "new");
    const pendingReviews = data.reviews ?? [];

    return {
      active: products.filter((item) => item.status === "active").length,
      soldOut: products.filter((item) => item.status === "sold_out").length,
      passive: products.filter((item) => item.status === "passive").length,
      total: products.length,
      openQuotes,
      openSells,
      openMoving,
      openAlerts,
      unread,
      pendingReviews,
      openRequests: openQuotes.length + openSells.length + openMoving.length + openAlerts.length,
    };
  }, [data]);

  const inbox = useMemo<InboxItem[]>(() => {
    const items: InboxItem[] = [
      ...summary.openQuotes.map((item) => ({
        id: `q-${item.id}`,
        kind: "quote" as const,
        icon: "sparkles",
        tone: "quote",
        title: item.fullName,
        detail:
          item.selectedProducts?.length > 0
            ? `Teklif: ${item.selectedProducts.map((product) => product.title).join(", ")}`
            : `Teklif: ${item.answers?.need || "Hızlı teklif"}`,
        status: item.status,
        at: item.createdAt,
        href: ROUTES.adminQuoteRequests,
      })),
      ...summary.openSells.map((item) => ({
        id: `s-${item.id}`,
        kind: "sell" as const,
        icon: "camera",
        tone: "sell",
        title: item.fullName,
        detail: `Satmak istiyor: ${item.brandModel || item.category}`,
        status: item.status,
        at: item.createdAt,
        href: ROUTES.adminSellRequests,
      })),
      ...summary.openMoving.map((item) => ({
        id: `m-${item.id}`,
        kind: "moving" as const,
        icon: "truck",
        tone: "moving",
        title: item.fullName,
        detail: `${getMovingService(item.service)?.name || "Nakliye"}: ${item.from ? districtLabel(item.from) : "?"} → ${item.to ? districtLabel(item.to) : "?"}`,
        status: item.status,
        at: item.createdAt,
        href: ROUTES.adminMovingRequests,
      })),
      ...summary.unread.map((item) => ({
        id: `c-${item.id}`,
        kind: "message" as const,
        icon: "inbox",
        tone: "message",
        title: item.fullName,
        detail: item.lastMessage || item.message || item.subject,
        status: item.status,
        at: item.lastMessageAt || item.createdAt,
        href: ROUTES.adminMessages,
      })),
      ...summary.openAlerts.map((item) => ({
        id: `a-${item.id}`,
        kind: "alert" as const,
        icon: "bell",
        tone: "alert",
        title: item.fullName,
        detail: `Arıyor: ${item.description}`,
        status: item.status,
        at: item.createdAt,
        href: ROUTES.adminProductAlerts,
      })),
      ...summary.pendingReviews.map((item) => ({
        id: `r-${item.id}`,
        kind: "review" as const,
        icon: "star",
        tone: "review",
        title: `${item.fullName} · ${"★".repeat(Math.max(0, Math.min(5, item.rating)))}`,
        detail: item.comment,
        status: item.status,
        at: item.createdAt,
        href: ROUTES.adminReviews,
      })),
    ];
    return items.sort((a, b) => (b.at || "").localeCompare(a.at || "")).slice(0, 8);
  }, [summary]);

  /* Analitik türevleri */
  const trend = analytics?.trend ?? [];
  const yesterday = trend.length > 1 ? trend[trend.length - 2] : null;
  const weekVisitors = trend.slice(-7).reduce((total, point) => total + point.visitors, 0);
  const weekViews = trend.slice(-7).reduce((total, point) => total + point.pageViews, 0);

  function delta(today: number, previous: number | undefined) {
    if (previous === undefined) return undefined;
    if (previous === 0) return today > 0 ? { value: "yeni", direction: "up" as const, label: "düne göre" } : undefined;
    const change = Math.round(((today - previous) / previous) * 100);
    return {
      value: `%${Math.abs(change)}`,
      direction: change > 0 ? ("up" as const) : change < 0 ? ("down" as const) : ("flat" as const),
      label: "düne göre",
    };
  }

  const firstName = (session?.admin.displayName || "").split(/\s+/)[0];
  const now = nowMs ? new Date(nowMs) : null;
  const istanbulHour = now
    ? Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Europe/Istanbul" }).format(now))
    : 12;
  const dateLabel = now
    ? new Intl.DateTimeFormat("tr-TR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Istanbul" }).format(now)
    : "";

  const analyticsLoading = analyticsState === "loading";
  const topPathMax = Math.max(1, ...(analytics?.topPaths ?? []).map((item) => item.views));

  const queue: { label: string; icon: string; value: number | null; href: string }[] = [
    { label: "Hızlı teklif", icon: "sparkles", value: data.quotes ? summary.openQuotes.length : null, href: ROUTES.adminQuoteRequests },
    { label: "Satış talebi", icon: "camera", value: data.sells ? summary.openSells.length : null, href: ROUTES.adminSellRequests },
    { label: "Nakliye", icon: "truck", value: data.moving ? summary.openMoving.length : null, href: ROUTES.adminMovingRequests },
    { label: "Ürün talebi", icon: "bell", value: data.alerts ? summary.openAlerts.length : null, href: ROUTES.adminProductAlerts },
    { label: "Okunmamış mesaj", icon: "inbox", value: data.messages ? summary.unread.length : null, href: ROUTES.adminMessages },
    { label: "Onay bekleyen yorum", icon: "star", value: data.reviews ? summary.pendingReviews.length : null, href: ROUTES.adminReviews },
  ];

  const stockSegments = [
    { label: "Yayında", value: summary.active, color: "#1d7a4b" },
    { label: "Satıldı", value: summary.soldOut, color: "#e2b100" },
    { label: "Pasif", value: summary.passive, color: "#a19d93" },
  ];

  return (
    <div className="adash">
      {tvOpen && <TvMode onClose={() => setTvOpen(false)} />}
      {/* Karşılama */}
      <section className="adash-hero">
        <div>
          <span className="adash-hero__date">
            <span className="adash-hero__live" aria-hidden="true" />
            {dateLabel || "Bugün"}
          </span>
          <h1>
            {greetingFor(istanbulHour)}
            {firstName ? `, ${firstName}` : ""}
          </h1>
          <p>
            {loading
              ? "Mağazanın güncel durumu yükleniyor…"
              : inbox.length > 0
                ? `İlgilenmeni bekleyen ${summary.openRequests + summary.unread.length + summary.pendingReviews.length} iş var.`
                : "Bekleyen iş yok, her şey yolunda."}
          </p>
        </div>
        <div className="adash-hero__actions">
          <button type="button" className="admin-secondary-button" onClick={() => setTvOpen(true)}>
            <Icon name="tv" size={15} /> Canlı ekran
          </button>
          <Link href={ROUTES.adminNewProduct} className="admin-primary-button">
            <Icon name="plus" size={16} /> Yeni ürün
          </Link>
          <a href="/" target="_blank" rel="noopener noreferrer" className="admin-secondary-button">
            <Icon name="external-link" size={15} /> Siteyi aç
          </a>
        </div>
      </section>

      {failed && (
        <div className="admin-panel">
          <EmptyState
            tone="error"
            icon="alert-circle"
            title="Veriler yüklenemedi"
            description="Bağlantınızı kontrol edin. Sorun sürerse sayfayı yenileyin."
            action={
              <button type="button" className="admin-secondary-button" onClick={retry}>
                <Icon name="refresh" size={15} /> Tekrar dene
              </button>
            }
          />
        </div>
      )}

      {/* KPI */}
      <StatGrid>
        <StatCard
          tone="ink"
          icon="users"
          label="Bugünkü ziyaretçi"
          loading={analyticsLoading}
          value={analyticsState === "error" ? "—" : numberFormat.format(analytics?.todayVisitors ?? 0)}
          delta={analytics ? delta(analytics.todayVisitors, yesterday?.visitors) : undefined}
          hint={analytics ? `${analytics.activeNow} kişi şu an sitede` : analyticsState === "error" ? "Analitik alınamadı" : undefined}
        />
        <StatCard
          icon="eye"
          tone="gold"
          label="Sayfa görüntüleme"
          loading={analyticsLoading}
          value={analyticsState === "error" ? "—" : numberFormat.format(analytics?.todayPageViews ?? 0)}
          delta={analytics ? delta(analytics.todayPageViews, yesterday?.pageViews) : undefined}
          hint={analytics ? `Son 7 gün: ${numberFormat.format(weekViews)}` : undefined}
        />
        <StatCard
          icon="sparkles"
          tone="info"
          label="Açık talepler"
          href={ROUTES.adminQuoteRequests}
          loading={loading}
          value={summary.openRequests}
          hint={`${summary.openQuotes.length} teklif · ${summary.openSells.length} satış · ${summary.openMoving.length} nakliye`}
        />
        <StatCard
          icon="inbox"
          tone={summary.unread.length > 0 ? "danger" : "default"}
          label="Okunmamış mesaj"
          href={ROUTES.adminMessages}
          loading={loading}
          value={summary.unread.length}
          hint={
            summary.pendingReviews.length > 0
              ? `${summary.pendingReviews.length} yorum onay bekliyor`
              : "Yorum kuyruğu boş"
          }
        />
      </StatGrid>

      <div className="adash-grid">
        <div className="adash-col">
          {/* Trafik */}
          <section className="adash-card adash-card--chart" aria-labelledby="adash-traffic">
            <header className="adash-card__head">
              <div>
                <h2 id="adash-traffic">Ziyaretçi trendi</h2>
                <p>Son 14 gün · İstanbul saati</p>
              </div>
            </header>
            {analyticsState === "error" && !analytics ? (
              <EmptyState
                size="compact"
                tone="error"
                icon="bar-chart"
                title="Trafik verisi alınamadı"
                description="Analitik servisine ulaşılamadı. Birazdan otomatik tekrar denenecek."
              />
            ) : (
              <div className="adash-chart">
                <div className="adash-chart__totals">
                  <div>
                    <span>
                      <i style={{ background: "#c99d00" }} /> Ziyaretçi (7 gün)
                    </span>
                    <strong>{analyticsLoading ? <Skeleton width={60} height={22} /> : numberFormat.format(weekVisitors)}</strong>
                  </div>
                  <div>
                    <span>
                      <i style={{ background: "#14130f", opacity: 0.55 }} /> Görüntüleme (7 gün)
                    </span>
                    <strong>{analyticsLoading ? <Skeleton width={60} height={22} /> : numberFormat.format(weekViews)}</strong>
                  </div>
                </div>
                {analyticsLoading ? <Skeleton height={200} radius={10} /> : <TrafficChart trend={trend} />}
              </div>
            )}
          </section>

          {/* Gelen kutusu */}
          <section className="adash-card adash-card--inbox" aria-labelledby="adash-inbox">
            <header className="adash-card__head">
              <div>
                <h2 id="adash-inbox">İlgilenmen gerekenler</h2>
                <p>Yeni talepler, okunmamış mesajlar ve onay bekleyen yorumlar</p>
              </div>
            </header>
            {loading ? (
              <SkeletonRows rows={5} />
            ) : inbox.length === 0 ? (
              <EmptyState
                size="compact"
                icon="check"
                title="Hepsi tamam"
                description="Bekleyen talep ya da okunmamış mesaj yok."
              />
            ) : (
              <div className="adash-inbox">
                {inbox.map((item) => (
                  <Link key={item.id} href={item.href}>
                    <span className={`adash-inbox__icon adash-inbox__icon--${item.tone}`} aria-hidden="true">
                      <Icon name={item.icon} size={17} />
                    </span>
                    <span className="adash-inbox__text">
                      <strong>{item.title}</strong>
                      <span>{item.detail}</span>
                    </span>
                    <span className="adash-inbox__meta">
                      <RequestStatusBadge kind={item.kind} status={item.status} />
                      <small>{relativeTime(item.at, nowMs)}</small>
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="adash-col">
          {/* İş kuyruğu */}
          <section className="adash-card adash-card--queue" aria-labelledby="adash-queue">
            <header className="adash-card__head">
              <div>
                <h2 id="adash-queue">İş kuyruğu</h2>
                <p>İşlem bekleyen kayıtlar</p>
              </div>
            </header>
            <div className="adash-queue">
              {queue.map((item) => (
                <Link key={item.label} href={item.href}>
                  <span>
                    <Icon name={item.icon} size={14} /> {item.label}
                  </span>
                  {loading ? (
                    <Skeleton width={36} height={26} />
                  ) : (
                    <strong className={item.value ? undefined : "is-zero"}>{item.value ?? "—"}</strong>
                  )}
                </Link>
              ))}
            </div>
          </section>

          {/* Hızlı işlemler */}
          <section className="adash-card adash-card--actions" aria-labelledby="adash-actions">
            <header className="adash-card__head">
              <h2 id="adash-actions">Hızlı işlemler</h2>
            </header>
            <div className="adash-actions">
              <Link href={ROUTES.adminNewProduct}>
                <Icon name="plus" size={18} /> Yeni ürün
              </Link>
              <Link href={ROUTES.adminProducts}>
                <Icon name="package" size={18} /> Stok / fiyat
              </Link>
              <Link href="/admin/bannerlar">
                <Icon name="image" size={18} /> Banner değiştir
              </Link>
              <a href="/qr/afis" target="_blank" rel="noopener noreferrer">
                <Icon name="star" size={18} /> QR afişi
              </a>
            </div>
          </section>

          {/* Ürün özeti */}
          <section className="adash-card adash-card--products" aria-labelledby="adash-products">
            <header className="adash-card__head">
              <div>
                <h2 id="adash-products">Ürünler</h2>
                <p>{loading ? "…" : `${summary.total} ürün kayıtlı`}</p>
              </div>
              <Link href={ROUTES.adminProducts}>Tümü</Link>
            </header>
            <div className="adash-stock">
              {loading ? (
                <Skeleton height={10} radius={999} />
              ) : (
                <div
                  className="adash-stock__bar"
                  role="img"
                  aria-label={stockSegments.map((item) => `${item.label} ${item.value}`).join(", ")}
                >
                  {stockSegments.map((item) =>
                    item.value > 0 ? (
                      <span
                        key={item.label}
                        style={{ width: `${(item.value / Math.max(1, summary.total)) * 100}%`, background: item.color }}
                      />
                    ) : null,
                  )}
                </div>
              )}
              <ul className="adash-stock__legend">
                {stockSegments.map((item) => (
                  <li key={item.label}>
                    <i style={{ background: item.color }} aria-hidden="true" />
                    {item.label} <b>{loading ? "–" : item.value}</b>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Popüler sayfalar */}
          <section className="adash-card adash-card--pages" aria-labelledby="adash-pages">
            <header className="adash-card__head">
              <div>
                <h2 id="adash-pages">Bugün en çok bakılanlar</h2>
                <p>Sayfa görüntülemesine göre</p>
              </div>
            </header>
            {analyticsLoading ? (
              <div className="adash-pages">
                {Array.from({ length: 4 }, (_, index) => (
                  <Skeleton key={index} height={30} radius={8} />
                ))}
              </div>
            ) : analytics && analytics.topPaths.length > 0 ? (
              <div className="adash-pages">
                {analytics.topPaths.map((item) => (
                  <div className="adash-pages__row" key={item.path}>
                    <span className="adash-pages__bar" style={{ width: `${(item.views / topPathMax) * 100}%` }} />
                    <span title={item.path}>{item.path}</span>
                    <strong>{numberFormat.format(item.views)}</strong>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                size="compact"
                icon="bar-chart"
                title="Bugün henüz veri yok"
                description="Ziyaretler geldikçe burada listelenir."
              />
            )}
            <p className="adash-note">
              Yalnızca çerez izni veren ziyaretçiler sayılır; admin ve bot trafiği hariçtir.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
