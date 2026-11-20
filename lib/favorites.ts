/**
 * Favoriler: girişsiz çalışır, tarayıcıda saklanır. Ürün kartında gösterilecek
 * kadar özet tutulur; liste sayfası güncel fiyatı yine Firestore'dan okur.
 */

export interface FavoriteItem {
  productId: string;
  slug: string;
  title: string;
  price: number;
  image?: string;
  addedAt: string;
}

const FAVORITES_KEY = "ugurbey_favorites_v1";
export const FAVORITES_CHANGE_EVENT = "ugurbey:favorites-change";
const MAX_FAVORITES = 60;

function canUseStorage(): boolean {
  return typeof window !== "undefined";
}

export function readFavorites(): FavoriteItem[] {
  if (!canUseStorage()) return [];

  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(parsed)) return [];

    return parsed.filter(
      (item): item is FavoriteItem =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as FavoriteItem).productId === "string" &&
        typeof (item as FavoriteItem).slug === "string" &&
        typeof (item as FavoriteItem).title === "string",
    );
  } catch {
    return [];
  }
}

function writeFavorites(items: FavoriteItem[]): void {
  if (!canUseStorage()) return;

  try {
    window.localStorage.setItem(
      FAVORITES_KEY,
      JSON.stringify(items.slice(0, MAX_FAVORITES)),
    );
  } catch {
    return;
  }

  window.dispatchEvent(new CustomEvent(FAVORITES_CHANGE_EVENT));
}

export function isFavorite(productId: string): boolean {
  return readFavorites().some((item) => item.productId === productId);
}

/** Favoriye ekler ya da çıkarır; yeni durumu döner. */
export function toggleFavorite(item: Omit<FavoriteItem, "addedAt">): boolean {
  const current = readFavorites();
  const exists = current.some((entry) => entry.productId === item.productId);

  writeFavorites(
    exists
      ? current.filter((entry) => entry.productId !== item.productId)
      : [{ ...item, addedAt: new Date().toISOString() }, ...current],
  );

  return !exists;
}

export function removeFavorite(productId: string): void {
  writeFavorites(readFavorites().filter((item) => item.productId !== productId));
}
