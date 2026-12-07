/**
 * Durum → etiket + renk tonu eşlemesi. Tüm talep türleri için tek yer.
 *   const { label, tone } = getStatusMeta("quote", item.status);
 *   <StatusBadge tone={tone}>{label}</StatusBadge>
 * ya da kısaca: <RequestStatusBadge kind="quote" status={item.status} />
 */

export type StatusTone =
  | "neutral"
  | "new"
  | "info"
  | "progress"
  | "success"
  | "warning"
  | "danger"
  | "muted";

export type StatusKind =
  | "quote"
  | "sell"
  | "moving"
  | "message"
  | "review"
  | "alert"
  | "product"
  | "entity";

type StatusMap = Record<string, { label: string; tone: StatusTone }>;

export const STATUS_META: Record<StatusKind, StatusMap> = {
  quote: {
    new: { label: "Yeni", tone: "new" },
    reviewing: { label: "İnceleniyor", tone: "info" },
    offered: { label: "Teklif verildi", tone: "progress" },
    closed: { label: "Kapatıldı", tone: "muted" },
  },
  sell: {
    new: { label: "Yeni", tone: "new" },
    reviewing: { label: "İnceleniyor", tone: "info" },
    offered: { label: "Teklif verildi", tone: "progress" },
    completed: { label: "Tamamlandı", tone: "success" },
    rejected: { label: "Uygun değil", tone: "danger" },
  },
  moving: {
    new: { label: "Yeni", tone: "new" },
    contacted: { label: "Arandı", tone: "info" },
    quoted: { label: "Fiyat verildi", tone: "progress" },
    scheduled: { label: "Planlandı", tone: "progress" },
    done: { label: "Tamamlandı", tone: "success" },
    cancelled: { label: "İptal", tone: "danger" },
  },
  message: {
    new: { label: "Yeni", tone: "new" },
    read: { label: "Okundu", tone: "info" },
    answered: { label: "Cevaplandı", tone: "success" },
    replied: { label: "Cevaplandı", tone: "success" },
  },
  review: {
    pending: { label: "Onay bekliyor", tone: "new" },
    approved: { label: "Onaylandı", tone: "success" },
    rejected: { label: "Reddedildi", tone: "danger" },
  },
  alert: {
    new: { label: "Yeni", tone: "new" },
    contacted: { label: "Arandı", tone: "info" },
    matched: { label: "Ürün bulundu", tone: "success" },
    closed: { label: "Kapandı", tone: "muted" },
  },
  product: {
    active: { label: "Yayında", tone: "success" },
    passive: { label: "Pasif", tone: "muted" },
    sold_out: { label: "Satıldı", tone: "danger" },
  },
  entity: {
    active: { label: "Aktif", tone: "success" },
    passive: { label: "Pasif", tone: "muted" },
  },
};

/** "İşlem bekleyen" sayılan durumlar (rozet sayıları, gelen kutusu). */
export const OPEN_STATUSES: Record<StatusKind, readonly string[]> = {
  quote: ["new"],
  sell: ["new"],
  moving: ["new"],
  message: ["new"],
  review: ["pending"],
  alert: ["new"],
  product: [],
  entity: [],
};

export function getStatusMeta(
  kind: StatusKind,
  status: string | undefined | null,
): { label: string; tone: StatusTone } {
  const key = status || "";
  return STATUS_META[kind][key] ?? { label: key || "—", tone: "neutral" };
}
