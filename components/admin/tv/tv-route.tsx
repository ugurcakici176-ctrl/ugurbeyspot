"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";

import { ROUTES } from "@/lib/constants";

import TvMode from "./tv-mode";

/** /admin/canli: canlı ekran kendi adresinde (TV tarayıcısında doğrudan açılır). */
export default function TvRoute() {
  const router = useRouter();
  const close = useCallback(() => router.push(ROUTES.adminDashboard), [router]);
  return <TvMode onClose={close} standalone />;
}
