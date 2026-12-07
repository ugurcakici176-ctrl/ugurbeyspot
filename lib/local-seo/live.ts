/**
 * Yerel SEO sayfalarının canlı verisi (yalnız sunucu bileşenlerinden çağrılır):
 * stoktaki ürünler, tip başına adet ve fiyat aralığı, son güncelleme.
 *
 * Firestore okunamazsa (derleme ortamında env yoksa vb.) boş veriyle döner;
 * sayfa yine de üretilir, ürün yerine "haber ver" çağrısı görünür.
 */

import { cache } from "react";

import { getCategories } from "@/lib/categories";
import { getProducts } from "@/lib/products";
import type { Category, Product } from "@/lib/types";

import { DATA_DATE, PRODUCT_TYPES, type ProductType } from "./data";

interface Catalog {
  products: Product[];
  categories: Category[];
}

const TTL_MS = 5 * 60 * 1000;
let memo: { at: number; promise: Promise<Catalog> } | null = null;

async function loadCatalog(): Promise<Catalog> {
  try {
    const [products, categories] = await Promise.all([getProducts(), getCategories()]);
    return { products, categories };
  } catch (error) {
    console.error("Yerel SEO: katalog okunamadı", error);
    return { products: [], categories: [] };
  }
}

/**
 * Derlemede ~200 sayfa aynı kataloğu ister; işlem içinde kısa süreli paylaşılır
 * (her sayfa için Firestore'a ayrı ayrı gidilmesin).
 */
const getCatalog = cache(async (): Promise<Catalog> => {
  const now = Date.now();
  if (!memo || now - memo.at > TTL_MS) {
    memo = { at: now, promise: loadCatalog() };
  }
  return memo.promise;
});

export function isAvailable(product: Product): boolean {
  return product.status !== "sold_out" && product.stockStatus !== "out_of_stock";
}

function matchesType(product: Product, type: ProductType, categoryId: string | undefined): boolean {
  if (categoryId) return product.categoryId === categoryId;
  const haystack = `${product.title} ${product.categoryName ?? ""}`.toLocaleLowerCase("tr-TR");
  return type.keywords.some((keyword) => haystack.includes(keyword));
}

export interface TypeSummary {
  type: ProductType;
  /** Firestore'daki kategori (varsa) */
  category: Category | null;
  /** stoktaki ürünler */
  products: Product[];
  count: number;
  price: { min: number; max: number } | null;
}

function summarize(type: ProductType, catalog: Catalog): TypeSummary {
  const category = catalog.categories.find((item) => item.slug === type.category) ?? null;
  const products = catalog.products.filter(
    (product) => isAvailable(product) && matchesType(product, type, category?.id),
  );
  const prices = products.map((p) => p.price).filter((n) => Number.isFinite(n) && n > 0);
  return {
    type,
    category,
    products,
    count: products.length,
    price: prices.length ? { min: Math.min(...prices), max: Math.max(...prices) } : null,
  };
}

export async function getTypeSummary(type: ProductType): Promise<TypeSummary> {
  return summarize(type, await getCatalog());
}

export interface StoreSummary {
  types: TypeSummary[];
  /** stoktaki tüm ürünler (yeniden eskiye) */
  products: Product[];
  total: number;
  /** ISO tarih (YYYY-MM-DD): en yeni ürün güncellemesi ya da veri tarihi */
  lastUpdated: string;
}

export async function getStoreSummary(): Promise<StoreSummary> {
  const catalog = await getCatalog();
  const products = catalog.products.filter(isAvailable);
  const dates = products
    .map((p) => (typeof p.updatedAt === "string" ? p.updatedAt.slice(0, 10) : ""))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
  const lastUpdated = [DATA_DATE, ...dates].sort().at(-1) ?? DATA_DATE;
  return {
    types: PRODUCT_TYPES.map((type) => summarize(type, catalog)),
    products,
    total: products.length,
    lastUpdated,
  };
}

export const formatTl = (n: number) => `${Math.round(n).toLocaleString("tr-TR")} TL`;

export function priceRangeText(price: TypeSummary["price"]): string | null {
  if (!price) return null;
  return price.min === price.max
    ? formatTl(price.min)
    : `${formatTl(price.min)} – ${formatTl(price.max)}`;
}

/** "7 Aralık 2026" */
export function formatDateTr(iso: string): string {
  const date = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Istanbul" });
}
