"use client";

import {
  useEffect,
  useSyncExternalStore,
  type RefObject,
} from "react";

/* ---------------------------------------------------------
   useMediaQuery — SSR'de `serverValue` döner, istemcide canlı.
--------------------------------------------------------- */
export function useMediaQuery(query: string, serverValue = false): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}

/** Telefon/tablet (alt sekme çubuğunun göründüğü genişlik). */
export function useIsCompact(): boolean {
  return useMediaQuery("(max-width: 1023px)");
}

/* ---------------------------------------------------------
   useStoredBoolean — localStorage'da tutulan açık/kapalı değer.
   useSyncExternalStore ile okunur (effect içinde setState yok).
--------------------------------------------------------- */
const STORAGE_EVENT = "admin-storage";

function readStoredBoolean(key: string, fallback: boolean): boolean {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : raw === "1";
  } catch {
    return fallback;
  }
}

export function useStoredBoolean(
  key: string,
  fallback = false,
): [boolean, (next: boolean) => void] {
  const value = useSyncExternalStore(
    (onChange) => {
      const handler = (event: Event) => {
        if (event instanceof StorageEvent && event.key !== null && event.key !== key) return;
        onChange();
      };
      window.addEventListener("storage", handler);
      window.addEventListener(STORAGE_EVENT, handler);
      return () => {
        window.removeEventListener("storage", handler);
        window.removeEventListener(STORAGE_EVENT, handler);
      };
    },
    () => readStoredBoolean(key, fallback),
    () => fallback,
  );

  const setValue = (next: boolean) => {
    try {
      window.localStorage.setItem(key, next ? "1" : "0");
    } catch {
      /* gizli mod / kota: sessizce yoksay */
    }
    window.dispatchEvent(new Event(STORAGE_EVENT));
  };

  return [value, setValue];
}

/* ---------------------------------------------------------
   useFocusTrap — diyalog/çekmece açıkken Tab odağını içeride tutar,
   açılınca ilk öğeye odaklanır, kapanınca önceki öğeye döner.
--------------------------------------------------------- */
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function useFocusTrap(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
  initialFocus?: RefObject<HTMLElement | null>,
): void {
  useEffect(() => {
    if (!active) return;
    const container = ref.current;
    if (!container) return;

    const previous = document.activeElement as HTMLElement | null;
    const focusables = () =>
      Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (element) => element.offsetParent !== null || element === document.activeElement,
      );

    const target = initialFocus?.current ?? focusables()[0] ?? container;
    target.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) {
        event.preventDefault();
        container.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    container.addEventListener("keydown", onKeyDown);
    return () => {
      container.removeEventListener("keydown", onKeyDown);
      if (previous && document.contains(previous)) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [active, ref, initialFocus]);
}

/* ---------------------------------------------------------
   useBodyScrollLock — katman açıkken sayfa kaymasın.
--------------------------------------------------------- */
let lockCount = 0;
let previousOverflow = "";

export function useBodyScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    if (lockCount === 0) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    lockCount += 1;
    return () => {
      lockCount -= 1;
      if (lockCount === 0) document.body.style.overflow = previousOverflow;
    };
  }, [active]);
}

/* ---------------------------------------------------------
   useEscape — Escape tuşunda kapat.
--------------------------------------------------------- */
export function useEscape(active: boolean, onEscape: () => void): void {
  useEffect(() => {
    if (!active) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onEscape();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [active, onEscape]);
}

/** Sınıf adlarını birleştirir: cx("a", cond && "b") */
export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}
