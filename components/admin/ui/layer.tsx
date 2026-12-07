"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

const noopSubscribe = () => () => {};

/** İstemcide true, SSR'de false (hydration güvenli). */
export function useIsClient(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

/**
 * Katmanları (çekmece, diyalog, bildirim) body'ye taşır.
 * .a-layer sınıfı admin jetonlarını (--a-*) portal içinde de tanımlar.
 */
export function Layer({ children }: { children: ReactNode }) {
  const isClient = useIsClient();
  if (!isClient) return null;
  return createPortal(<div className="a-layer">{children}</div>, document.body);
}

export default Layer;
