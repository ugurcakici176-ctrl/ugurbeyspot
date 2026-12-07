import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  updateDoc,
} from "firebase/firestore";

import { getAttribution, parseLeadAttribution } from "@/lib/attribution";
import { auth, db } from "@/lib/firebase";
import {
  MOVING_EXTRAS,
  MOVING_ITEMS,
  type FurnishingLevel,
  type HomeSizeId,
  type MovingEstimate,
  type MovingServiceId,
} from "@/lib/moving-data";
import type { LeadAttribution } from "@/lib/types";
import { stripUndefined } from "@/lib/utils";

/**
 * Nakliye talepleri. Ziyaretçi (anonim dahil) oluşturur, yalnız admin okur.
 * Kurallar: firestore.rules › match /moving_requests/{requestId}
 */

export const MOVING_REQUESTS_COLLECTION = "moving_requests";

export const MOVING_LIMITS = {
  fullNameMax: 100,
  addressMax: 160,
  cityMax: 60,
  noteMax: 1000,
  adminNoteMax: 1200,
  maxFloor: 40,
  maxItemCount: 99,
  maxQuotedPrice: 10_000_000,
} as const;

export type MovingRequestStatus =
  | "new"
  | "contacted"
  | "quoted"
  | "scheduled"
  | "done"
  | "cancelled";

export const MOVING_STATUS_LABELS: Record<MovingRequestStatus, string> = {
  new: "Yeni",
  contacted: "Arandı",
  quoted: "Fiyat verildi",
  scheduled: "Planlandı",
  done: "Tamamlandı",
  cancelled: "İptal",
};

export const MOVING_STATUSES = Object.keys(MOVING_STATUS_LABELS) as MovingRequestStatus[];

export type MovingTimeSlot = "sabah" | "ogle" | "aksam" | "farketmez";

export const MOVING_TIME_SLOTS: { id: MovingTimeSlot; label: string }[] = [
  { id: "sabah", label: "Sabah" },
  { id: "ogle", label: "Öğle" },
  { id: "aksam", label: "Akşamüstü" },
  { id: "farketmez", label: "Fark etmez" },
];

export interface MovingRequestStop {
  district: string;
  city?: string;
  address?: string;
  floor: number;
  elevator: boolean;
}

export interface MovingRequestEstimate {
  volume: number;
  vehicle: string;
  crew: number;
  hoursMin: number;
  hoursMax: number;
  km: number;
}

export interface MovingRequest {
  id: string;
  customerUid?: string;
  customerEmail?: string;
  fullName: string;
  phone: string;
  service: MovingServiceId;
  from: MovingRequestStop;
  to: MovingRequestStop;
  homeSize?: HomeSizeId;
  furnishing?: FurnishingLevel;
  items: Record<string, number>;
  extras: string[];
  moveDate?: string;
  flexibleDate: boolean;
  timeSlot?: MovingTimeSlot;
  note?: string;
  estimate?: MovingRequestEstimate;
  sourcePage?: string;
  /** Reklam / kaynak bilgisi (getAttribution). Yalnız okunur. */
  tracking?: LeadAttribution;
  status: MovingRequestStatus;
  adminNote?: string;
  quotedPrice?: number;
  scheduledAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MovingRequestInput {
  fullName: string;
  phone: string;
  service: MovingServiceId;
  from: MovingRequestStop;
  to: MovingRequestStop;
  homeSize?: HomeSizeId;
  furnishing?: FurnishingLevel;
  items: Record<string, number>;
  extras: string[];
  moveDate?: string;
  flexibleDate: boolean;
  timeSlot?: MovingTimeSlot;
  note?: string;
  estimate?: MovingEstimate;
  sourcePage?: string;
}

const SERVICE_IDS: MovingServiceId[] = ["evden-eve", "parca-esya", "ofis", "sehirlerarasi"];
const ITEM_IDS = new Set(MOVING_ITEMS.map((item) => item.id));
const EXTRA_IDS = new Set<string>(MOVING_EXTRAS.map((item) => item.id));

function toIso(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "object" && value !== null && "toDate" in value) {
    const candidate = value as { toDate?: () => Date };
    if (typeof candidate.toDate === "function") {
      const date = candidate.toDate();
      if (!Number.isNaN(date.getTime())) return date.toISOString();
    }
  }
  return new Date(0).toISOString();
}

function cleanStop(stop: MovingRequestStop): MovingRequestStop {
  const floor = Math.round(Number(stop.floor));
  return stripUndefined({
    district: String(stop.district || "").trim().slice(0, 40),
    city: stop.city?.trim().slice(0, MOVING_LIMITS.cityMax) || undefined,
    address: stop.address?.trim().slice(0, MOVING_LIMITS.addressMax) || undefined,
    floor: Number.isFinite(floor) ? Math.min(Math.max(floor, -3), MOVING_LIMITS.maxFloor) : 0,
    elevator: Boolean(stop.elevator),
  });
}

function mapStop(raw: unknown): MovingRequestStop {
  const data = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    district: typeof data.district === "string" ? data.district : "",
    city: typeof data.city === "string" ? data.city : undefined,
    address: typeof data.address === "string" ? data.address : undefined,
    floor: typeof data.floor === "number" ? data.floor : 0,
    elevator: data.elevator === true,
  };
}

function mapRequest(id: string, raw: unknown): MovingRequest {
  const data = raw as Record<string, unknown>;
  const text = (key: string) => (typeof data[key] === "string" ? (data[key] as string) : undefined);
  const status = text("status") as MovingRequestStatus | undefined;
  const items: Record<string, number> = {};
  if (data.items && typeof data.items === "object") {
    for (const [key, value] of Object.entries(data.items as Record<string, unknown>)) {
      if (typeof value === "number" && value > 0) items[key] = value;
    }
  }
  const estimateRaw = data.estimate as Record<string, unknown> | undefined;

  return {
    id,
    customerUid: text("customerUid"),
    customerEmail: text("customerEmail"),
    fullName: text("fullName") || "",
    phone: text("phone") || "",
    service: (SERVICE_IDS.includes(text("service") as MovingServiceId)
      ? text("service")
      : "evden-eve") as MovingServiceId,
    from: mapStop(data.from),
    to: mapStop(data.to),
    homeSize: text("homeSize") as HomeSizeId | undefined,
    furnishing: text("furnishing") as FurnishingLevel | undefined,
    items,
    extras: Array.isArray(data.extras) ? data.extras.filter((x): x is string => typeof x === "string") : [],
    moveDate: text("moveDate"),
    flexibleDate: data.flexibleDate === true,
    timeSlot: text("timeSlot") as MovingTimeSlot | undefined,
    note: text("note"),
    estimate:
      estimateRaw && typeof estimateRaw === "object"
        ? {
            volume: Number(estimateRaw.volume) || 0,
            vehicle: String(estimateRaw.vehicle || ""),
            crew: Number(estimateRaw.crew) || 0,
            hoursMin: Number(estimateRaw.hoursMin) || 0,
            hoursMax: Number(estimateRaw.hoursMax) || 0,
            km: Number(estimateRaw.km) || 0,
          }
        : undefined,
    sourcePage: text("sourcePage"),
    tracking: parseLeadAttribution(data.tracking),
    status: status && status in MOVING_STATUS_LABELS ? status : "new",
    adminNote: text("adminNote"),
    quotedPrice: typeof data.quotedPrice === "number" ? data.quotedPrice : undefined,
    scheduledAt: text("scheduledAt"),
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
  };
}

/* ------------------------------------------------------------------ */
/* Ziyaretçi                                                           */
/* ------------------------------------------------------------------ */

export async function createMovingRequest(input: MovingRequestInput): Promise<string> {
  const fullName = input.fullName.trim().slice(0, MOVING_LIMITS.fullNameMax);
  const phone = input.phone.replace(/\D/g, "");

  if (fullName.length < 2 || !/^05\d{9}$/.test(phone)) {
    throw new Error("Ad ve telefon bilgisini kontrol edin.");
  }
  if (!SERVICE_IDS.includes(input.service)) {
    throw new Error("Hizmet türünü seçin.");
  }

  const items: Record<string, number> = {};
  for (const [key, value] of Object.entries(input.items)) {
    const count = Math.round(Number(value));
    if (ITEM_IDS.has(key) && count > 0) items[key] = Math.min(count, MOVING_LIMITS.maxItemCount);
  }

  const moveDate =
    input.moveDate && /^\d{4}-\d{2}-\d{2}$/.test(input.moveDate) ? input.moveDate : undefined;

  const estimate = input.estimate
    ? {
        volume: Math.round(input.estimate.volume * 10) / 10,
        vehicle: input.estimate.vehicle.label,
        crew: input.estimate.crew,
        hoursMin: input.estimate.hoursMin,
        hoursMax: input.estimate.hoursMax,
        km: input.estimate.km,
      }
    : undefined;

  const user = auth.currentUser;
  const now = new Date().toISOString();

  const result = await addDoc(
    collection(db, MOVING_REQUESTS_COLLECTION),
    stripUndefined({
      customerUid: user?.uid,
      customerEmail: user?.email || undefined,
      fullName,
      phone,
      service: input.service,
      from: cleanStop(input.from),
      to: cleanStop(input.to),
      homeSize: input.service === "parca-esya" ? undefined : input.homeSize,
      furnishing: input.service === "parca-esya" ? undefined : input.furnishing,
      items,
      extras: input.extras.filter((id) => EXTRA_IDS.has(id)),
      moveDate,
      flexibleDate: Boolean(input.flexibleDate),
      timeSlot: input.timeSlot,
      note: input.note?.trim().slice(0, MOVING_LIMITS.noteMax) || undefined,
      estimate,
      sourcePage: input.sourcePage?.slice(0, 200) || undefined,
      tracking: getAttribution(),
      status: "new",
      createdAt: now,
      updatedAt: now,
    }),
  );

  return result.id;
}

/* ------------------------------------------------------------------ */
/* Admin                                                               */
/* ------------------------------------------------------------------ */

export async function getMovingRequests(): Promise<MovingRequest[]> {
  const snapshot = await getDocs(collection(db, MOVING_REQUESTS_COLLECTION));
  return snapshot.docs
    .map((item) => mapRequest(item.id, item.data()))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export interface MovingRequestAdminUpdate {
  status: MovingRequestStatus;
  adminNote: string;
  quotedPrice: number | null;
  scheduledAt: string;
}

export async function updateMovingRequest(id: string, input: MovingRequestAdminUpdate): Promise<void> {
  const price =
    typeof input.quotedPrice === "number" &&
    Number.isFinite(input.quotedPrice) &&
    input.quotedPrice > 0 &&
    input.quotedPrice <= MOVING_LIMITS.maxQuotedPrice
      ? Math.round(input.quotedPrice)
      : null;

  await updateDoc(doc(db, MOVING_REQUESTS_COLLECTION, id), {
    status: input.status,
    adminNote: input.adminNote.trim().slice(0, MOVING_LIMITS.adminNoteMax),
    quotedPrice: price,
    scheduledAt: input.scheduledAt.trim().slice(0, 40),
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteMovingRequest(id: string): Promise<void> {
  await deleteDoc(doc(db, MOVING_REQUESTS_COLLECTION, id));
}
