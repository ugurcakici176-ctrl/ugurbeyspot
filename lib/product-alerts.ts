import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  updateDoc,
} from "firebase/firestore";

import { auth, db } from "@/lib/firebase";
import { stripUndefined } from "@/lib/utils";

/**
 * "Aradığını bulamadın mı? Haber verelim" — ürün talepleri.
 * Ziyaretçi aradığı ürünü bırakır; uygun ürün gelince mağaza arar/yazar.
 * Kurallar: firestore.rules › match /product_alerts/{alertId}
 */

export const PRODUCT_ALERTS_COLLECTION = "product_alerts";

export const PRODUCT_ALERT_LIMITS = {
  descriptionMin: 5,
  descriptionMax: 1000,
  categoryMax: 80,
  districtMax: 120,
  fullNameMax: 100,
  adminNoteMax: 1200,
  maxBudget: 100_000_000,
} as const;

export type ProductAlertStatus = "new" | "contacted" | "matched" | "closed";

export const PRODUCT_ALERT_STATUS_LABELS: Record<ProductAlertStatus, string> = {
  new: "Yeni",
  contacted: "Arandı",
  matched: "Ürün Bulundu",
  closed: "Kapandı",
};

export interface ProductAlert {
  id: string;
  customerUid?: string;
  customerEmail?: string;
  fullName: string;
  phone: string;
  district?: string;
  category: string;
  categoryId?: string;
  description: string;
  maxBudget?: number;
  sourcePage?: string;
  status: ProductAlertStatus;
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProductAlertInput {
  fullName: string;
  phone: string;
  district?: string;
  category: string;
  categoryId?: string;
  description: string;
  maxBudget?: number;
  sourcePage?: string;
}

function isStatus(value: unknown): value is ProductAlertStatus {
  return value === "new" || value === "contacted" || value === "matched" || value === "closed";
}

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

function mapAlert(id: string, raw: unknown): ProductAlert {
  const data = raw as Record<string, unknown>;
  const text = (key: string) => (typeof data[key] === "string" ? (data[key] as string) : undefined);

  return {
    id,
    customerUid: text("customerUid"),
    customerEmail: text("customerEmail"),
    fullName: text("fullName") || "",
    phone: text("phone") || "",
    district: text("district"),
    category: text("category") || "",
    categoryId: text("categoryId"),
    description: text("description") || "",
    maxBudget: typeof data.maxBudget === "number" && Number.isFinite(data.maxBudget) ? data.maxBudget : undefined,
    sourcePage: text("sourcePage"),
    status: isStatus(data.status) ? data.status : "new",
    adminNote: text("adminNote"),
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
  };
}

/* ------------------------------------------------------------------ */
/* Ziyaretçi                                                           */
/* ------------------------------------------------------------------ */

export async function createProductAlert(input: ProductAlertInput): Promise<string> {
  const fullName = input.fullName.trim().slice(0, PRODUCT_ALERT_LIMITS.fullNameMax);
  const phone = input.phone.trim();
  const category = input.category.trim().slice(0, PRODUCT_ALERT_LIMITS.categoryMax);
  const description = input.description.trim().slice(0, PRODUCT_ALERT_LIMITS.descriptionMax);

  if (fullName.length < 2 || !/^05\d{9}$/.test(phone.replace(/\D/g, ""))) {
    throw new Error("İletişim bilgilerini kontrol edin.");
  }
  if (!category || description.length < PRODUCT_ALERT_LIMITS.descriptionMin) {
    throw new Error("Aradığınız ürünü biraz daha detaylı yazın.");
  }

  const maxBudget =
    typeof input.maxBudget === "number" &&
    Number.isFinite(input.maxBudget) &&
    input.maxBudget > 0 &&
    input.maxBudget <= PRODUCT_ALERT_LIMITS.maxBudget
      ? Math.round(input.maxBudget)
      : undefined;

  const user = auth.currentUser;
  const now = new Date().toISOString();

  const result = await addDoc(
    collection(db, PRODUCT_ALERTS_COLLECTION),
    stripUndefined({
      customerUid: user?.uid,
      customerEmail: user?.email || undefined,
      fullName,
      phone,
      district: input.district?.trim().slice(0, PRODUCT_ALERT_LIMITS.districtMax) || undefined,
      category,
      categoryId: input.categoryId?.trim() || undefined,
      description,
      maxBudget,
      sourcePage: input.sourcePage?.slice(0, 200) || undefined,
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

export async function getProductAlerts(): Promise<ProductAlert[]> {
  const snapshot = await getDocs(collection(db, PRODUCT_ALERTS_COLLECTION));
  return snapshot.docs
    .map((item) => mapAlert(item.id, item.data()))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function updateProductAlert(
  id: string,
  status: ProductAlertStatus,
  adminNote: string,
): Promise<void> {
  await updateDoc(doc(db, PRODUCT_ALERTS_COLLECTION, id), {
    status,
    adminNote: adminNote.trim().slice(0, PRODUCT_ALERT_LIMITS.adminNoteMax),
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteProductAlert(id: string): Promise<void> {
  await deleteDoc(doc(db, PRODUCT_ALERTS_COLLECTION, id));
}
