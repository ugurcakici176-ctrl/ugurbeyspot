import { SITE_URL } from "@/lib/site-url";

// Google İşletme kaydı (Uğurbey Spot). Place ID, iletişim sayfasındaki harita
// gömmesindeki özellik kimliğinden (0x14d08506c83815e5:0xe304d1d3ec04f9ab)
// türetildi ve Google Haritalar'da doğrulandı.
export const GOOGLE_PLACE_ID =
  process.env.NEXT_PUBLIC_GOOGLE_PLACE_ID?.trim() || "ChIJ5RU4yAaF0BQRq_kE7NPRBOM";

export const GOOGLE_REVIEW_URL = `https://search.google.com/local/writereview?placeid=${GOOGLE_PLACE_ID}`;
export const GOOGLE_PROFILE_URL = `https://www.google.com/maps/place/?q=place_id:${GOOGLE_PLACE_ID}`;
export const GOOGLE_DIRECTIONS_URL = `https://www.google.com/maps/dir/?api=1&destination=U%C4%9Furbey%20Spot&destination_place_id=${GOOGLE_PLACE_ID}`;

export const INSTAGRAM_USERNAME = "ugurbey_spot";
export const INSTAGRAM_URL =
  process.env.NEXT_PUBLIC_INSTAGRAM_URL?.trim() ||
  `https://www.instagram.com/${INSTAGRAM_USERNAME}/`;

export const QR_PATH = "/qr";

/** QR'ın nereye konduğunu (kasa, kapı, fiş...) ölçmek için kaynak etiketleri. */
export const QR_SOURCES = [
  { id: "kasa", label: "Kasa / tezgâh" },
  { id: "kapi", label: "Mağaza kapısı" },
  { id: "teslimat", label: "Teslimat kartı" },
  { id: "fis", label: "Fiş / fatura" },
  { id: "arac", label: "Araç" },
] as const;

export type QrSourceId = (typeof QR_SOURCES)[number]["id"];

export function normalizeQrSource(value: unknown): string {
  const raw = typeof value === "string" ? value.trim().toLowerCase() : "";
  return /^[a-z0-9-]{1,24}$/.test(raw) ? raw : "";
}

/** QR'a basılacak adres: kısa tutulur ki kod seyrek ve kolay okunur olsun. */
export function buildQrTargetUrl(source?: string): string {
  const url = new URL(QR_PATH, SITE_URL);
  const k = normalizeQrSource(source);
  if (k) url.searchParams.set("k", k);
  return url.toString();
}
