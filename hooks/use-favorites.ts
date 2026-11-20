"use client";

import { useCallback, useEffect, useState } from "react";

import {
  FAVORITES_CHANGE_EVENT,
  type FavoriteItem,
  readFavorites,
  removeFavorite,
  toggleFavorite,
} from "@/lib/favorites";

export function useFavorites() {
  const [items, setItems] = useState<FavoriteItem[]>([]);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(() => {
    setItems(readFavorites());
    setReady(true);
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(refresh, 0);

    window.addEventListener(FAVORITES_CHANGE_EVENT, refresh);
    window.addEventListener("storage", refresh);

    return () => {
      window.clearTimeout(timeoutId);
      window.removeEventListener(FAVORITES_CHANGE_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [refresh]);

  const has = useCallback(
    (productId: string) => items.some((item) => item.productId === productId),
    [items],
  );

  return {
    items,
    ready,
    count: items.length,
    has,
    toggle: toggleFavorite,
    remove: removeFavorite,
  };
}
