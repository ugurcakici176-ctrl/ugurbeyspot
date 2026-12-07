"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { collection, getCountFromServer, query, where } from "firebase/firestore";

import { COLLECTIONS } from "@/lib/constants";
import { db } from "@/lib/firebase";
import { MOVING_REQUESTS_COLLECTION } from "@/lib/moving-requests";
import { PRODUCT_ALERTS_COLLECTION } from "@/lib/product-alerts";

import type { AdminBadgeKey } from "./nav";

export type AdminBadgeCounts = Partial<Record<AdminBadgeKey, number>>;

/** Her rozet: koleksiyon + "işlem bekliyor" durumu. count() toplama sorgusu (belge okumaz). */
const SOURCES: Record<AdminBadgeKey, { collection: string; status: string }> = {
  quotes: { collection: COLLECTIONS.quoteRequests, status: "new" },
  sell: { collection: COLLECTIONS.sellRequests, status: "new" },
  moving: { collection: MOVING_REQUESTS_COLLECTION, status: "new" },
  messages: { collection: COLLECTIONS.contactMessages, status: "new" },
  reviews: { collection: COLLECTIONS.productReviews, status: "pending" },
  alerts: { collection: PRODUCT_ALERTS_COLLECTION, status: "new" },
};

async function fetchCounts(): Promise<AdminBadgeCounts> {
  const entries = await Promise.all(
    (Object.keys(SOURCES) as AdminBadgeKey[]).map(async (key) => {
      const source = SOURCES[key];
      try {
        const snapshot = await getCountFromServer(
          query(collection(db, source.collection), where("status", "==", source.status)),
        );
        return [key, snapshot.data().count] as const;
      } catch (error) {
        // Kural izin vermezse rozet gösterilmez; panel çalışmaya devam eder.
        console.warn(`Admin badge "${key}" could not be counted:`, error);
        return [key, undefined] as const;
      }
    }),
  );
  return Object.fromEntries(entries.filter(([, value]) => typeof value === "number"));
}

interface BadgeContextValue {
  counts: AdminBadgeCounts;
  /** Bir talebi işledikten sonra çağır: rozetler yenilensin. */
  refresh: () => void;
}

const BadgeContext = createContext<BadgeContextValue>({ counts: {}, refresh: () => {} });

const REFRESH_MS = 60_000;

export function AdminBadgeProvider({ children, refreshKey }: { children: ReactNode; refreshKey?: string }) {
  const [counts, setCounts] = useState<AdminBadgeCounts>({});
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let active = true;
    const load = () => {
      void fetchCounts().then((next) => {
        if (active) setCounts(next);
      });
    };
    load();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, REFRESH_MS);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [refreshKey, tick]);

  const refresh = useCallback(() => setTick((value) => value + 1), []);
  const value = useMemo(() => ({ counts, refresh }), [counts, refresh]);

  return <BadgeContext.Provider value={value}>{children}</BadgeContext.Provider>;
}

/** const { counts, refresh } = useAdminBadges(); */
export function useAdminBadges(): BadgeContextValue {
  return useContext(BadgeContext);
}

export function sumBadges(counts: AdminBadgeCounts, keys: AdminBadgeKey[] = []): number {
  return keys.reduce((total, key) => total + (counts[key] ?? 0), 0);
}
