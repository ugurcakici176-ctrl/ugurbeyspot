/**
 * Son bakılan ürünler: girişsiz çalışır, yalnızca bu tarayıcıda saklanır.
 * Kartta gösterilecek kadar özet tutulur (en fazla 12 ürün, en yenisi başta).
 */

import type { Product } from "@/lib/types";

export interface RecentlyViewedItem {
  id: string;
  slug: string;
  title: string;
  price: number;
  image?: string;
  viewedAt: string;
}

const RECENTLY_VIEWED_KEY = "ugurbey_recently_viewed_v1";
export const RECENTLY_VIEWED_CHANGE_EVENT = "ugurbey:recently-viewed-change";
const MAX_RECENTLY_VIEWED = 12;

const EMPTY: RecentlyViewedItem[] = [];

let cachedRaw: string | null = null;
let cachedItems: RecentlyViewedItem[] = EMPTY;

function readRaw(): string | null {
  if (typeof window === "undefined") return null;

  try {
    return window.localStorage.getItem(RECENTLY_VIEWED_KEY);
  } catch {
    return null;
  }
}

function parse(raw: string | null): RecentlyViewedItem[] {
  if (!raw) return EMPTY;

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return EMPTY;

    return parsed.filter(
      (item): item is RecentlyViewedItem =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as RecentlyViewedItem).id === "string" &&
        typeof (item as RecentlyViewedItem).slug === "string" &&
        typeof (item as RecentlyViewedItem).title === "string" &&
        typeof (item as RecentlyViewedItem).price === "number",
    );
  } catch {
    return EMPTY;
  }
}

/** Aynı içerik için aynı dizi döner (useSyncExternalStore için kararlı). */
export function readRecentlyViewed(): RecentlyViewedItem[] {
  const raw = readRaw();

  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedItems = parse(raw);
  }

  return cachedItems;
}

export function getServerRecentlyViewed(): RecentlyViewedItem[] {
  return EMPTY;
}

export function recordRecentlyViewed(
  product: Pick<Product, "id" | "slug" | "title" | "price" | "images">,
): void {
  if (typeof window === "undefined") return;

  const image = [...product.images].sort((a, b) => a.sortOrder - b.sortOrder)[0];
  const entry: RecentlyViewedItem = {
    id: product.id,
    slug: product.slug,
    title: product.title,
    price: product.price,
    image: image?.url,
    viewedAt: new Date().toISOString(),
  };

  const next = [
    entry,
    ...readRecentlyViewed().filter((item) => item.id !== product.id),
  ].slice(0, MAX_RECENTLY_VIEWED);

  try {
    window.localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(next));
  } catch {
    // Gizli sekme / dolu depolama: sessizce geç.
    return;
  }

  window.dispatchEvent(new Event(RECENTLY_VIEWED_CHANGE_EVENT));
}

export function subscribeRecentlyViewed(callback: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;

  function onStorage(event: StorageEvent): void {
    if (event.key === null || event.key === RECENTLY_VIEWED_KEY) callback();
  }

  window.addEventListener(RECENTLY_VIEWED_CHANGE_EVENT, callback);
  window.addEventListener("storage", onStorage);

  return () => {
    window.removeEventListener(RECENTLY_VIEWED_CHANGE_EVENT, callback);
    window.removeEventListener("storage", onStorage);
  };
}
