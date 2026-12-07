import { ROUTES } from "@/lib/constants";

export type AdminNavGroupKey = "overview" | "commerce" | "requests" | "content" | "communication" | "system";

export type AdminBadgeKey = "quotes" | "sell" | "moving" | "messages" | "reviews" | "alerts";

export interface AdminNavItem {
  href: string;
  label: string;
  description: string;
  icon: string;
  group: AdminNavGroupKey;
  /** Kenar çubuğunda sayaç rozeti */
  badge?: AdminBadgeKey;
  /** Yeni sekmede açılır (admin dışı sayfa) */
  external?: boolean;
  /** Komut paletinde ek arama kelimeleri */
  keywords?: string;
}

export const ADMIN_NAV_GROUPS: { key: AdminNavGroupKey; label: string }[] = [
  { key: "overview", label: "GENEL" },
  { key: "commerce", label: "MAĞAZA" },
  { key: "requests", label: "TALEPLER" },
  { key: "communication", label: "İLETİŞİM" },
  { key: "content", label: "İÇERİK" },
  { key: "system", label: "SİSTEM" },
];

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { href: ROUTES.adminDashboard, label: "Genel Bakış", description: "Özet, trafik ve bekleyen işler", icon: "grid", group: "overview", keywords: "dashboard anasayfa özet" },

  { href: ROUTES.adminProducts, label: "Ürünler", description: "Ürün ve stok yönetimi", icon: "package", group: "commerce", keywords: "stok ilan" },
  { href: ROUTES.adminCategories, label: "Kategoriler", description: "Kategori düzenlemeleri", icon: "tag", group: "commerce" },

  { href: ROUTES.adminQuoteRequests, label: "Hızlı Teklifler", description: "Müşteri teklif talepleri", icon: "sparkles", group: "requests", badge: "quotes", keywords: "teklif fiyat" },
  { href: ROUTES.adminSellRequests, label: "Satış Talepleri", description: "Fotoğraflı eşya teklifleri", icon: "camera", group: "requests", badge: "sell", keywords: "eşyanı sat alım" },
  { href: ROUTES.adminMovingRequests, label: "Nakliye Talepleri", description: "Taşıma talepleri", icon: "truck", group: "requests", badge: "moving", keywords: "nakliyat taşıma" },
  { href: ROUTES.adminProductAlerts, label: "Ürün Talepleri", description: "Aranan ürün haber listesi", icon: "bell", group: "requests", badge: "alerts", keywords: "haber ver alarm" },

  { href: ROUTES.adminMessages, label: "Mesajlar", description: "Canlı destek ve iletişim", icon: "inbox", group: "communication", badge: "messages", keywords: "sohbet chat iletişim" },
  { href: ROUTES.adminReviews, label: "Yorumlar", description: "Müşteri değerlendirmeleri", icon: "message-circle", group: "communication", badge: "reviews", keywords: "değerlendirme puan" },
  { href: "/qr/afis", label: "QR Afişi", description: "Google yorum + Instagram QR", icon: "star", group: "communication", external: true },

  { href: ROUTES.adminHomepage, label: "Ana Sayfa", description: "Ana sayfa içerikleri", icon: "home", group: "content" },
  { href: ROUTES.adminAbout, label: "Hakkımızda", description: "Kurumsal içerikler", icon: "store", group: "content" },
  { href: "/admin/bannerlar", label: "Bannerlar", description: "Kampanya görselleri", icon: "image", group: "content", keywords: "kampanya slider" },

  { href: ROUTES.adminSettings, label: "Site Ayarları", description: "Genel sistem ayarları", icon: "settings", group: "system", keywords: "ayar marka iletişim bakım" },
  { href: ROUTES.adminGoogleAds, label: "Google Ads", description: "Reklam, Analytics, Search Console", icon: "megaphone", group: "system", keywords: "reklam analytics" },
  { href: ROUTES.adminSeo, label: "SEO", description: "Arama motoru ayarları", icon: "search", group: "system" },
  { href: "/admin/yasal-metinler", label: "Yasal Metinler", description: "Politika ve sözleşmeler", icon: "shield-check", group: "system", keywords: "kvkk gizlilik çerez" },
];

/** Telefondaki alt sekme çubuğu (son öğe "Menü" ayrıca eklenir). */
export const ADMIN_TAB_ITEMS: { href: string; label: string; icon: string; badges?: AdminBadgeKey[] }[] = [
  { href: ROUTES.adminDashboard, label: "Özet", icon: "grid" },
  { href: ROUTES.adminProducts, label: "Ürünler", icon: "package" },
  { href: ROUTES.adminQuoteRequests, label: "Talepler", icon: "sparkles", badges: ["quotes", "sell", "moving", "alerts"] },
  { href: ROUTES.adminMessages, label: "Mesajlar", icon: "inbox", badges: ["messages"] },
];

/** "Talepler" sekmesi bu yollardan birindeyken de etkin görünsün. */
export const REQUEST_ROUTES = [
  ROUTES.adminQuoteRequests,
  ROUTES.adminSellRequests,
  ROUTES.adminMovingRequests,
  ROUTES.adminProductAlerts,
];

export function isRouteActive(pathname: string, href: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function findActiveNavItem(pathname: string): AdminNavItem | undefined {
  return ADMIN_NAV_ITEMS.filter((item) => !item.external && isRouteActive(pathname, item.href)).sort(
    (a, b) => b.href.length - a.href.length,
  )[0];
}

export function getInitials(value: string): string {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  return (
    parts
      .slice(0, 2)
      .map((part) => part.slice(0, 1).toLocaleUpperCase("tr-TR"))
      .join("") || "Y"
  );
}
