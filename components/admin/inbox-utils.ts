"use client";

/**
 * Mesajlar ve Yorumlar sayfalarının ortak küçük yardımcıları.
 * Render içinde Date.now() çağırmamak için zaman bir dış depodan okunur.
 */

import { useSyncExternalStore } from "react";

const NOW_TICK_MS = 15_000;

function subscribeNow(onChange: () => void) {
  const id = window.setInterval(onChange, NOW_TICK_MS);
  return () => window.clearInterval(id);
}

const getNow = () => Math.floor(Date.now() / NOW_TICK_MS) * NOW_TICK_MS;
const getServerNow = () => 0;

/** 15 sn'de bir güncellenen "şimdi" (ms). Sunucuda 0. */
export function useNow(): number {
  return useSyncExternalStore(subscribeNow, getNow, getServerNow);
}

export function getInitials(fullName: string): string {
  return (
    fullName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.slice(0, 1).toLocaleUpperCase("tr-TR"))
      .join("") || "?"
  );
}

/** İsimden sabit bir avatar tonu (0–5). */
export function avatarTone(seed: string): number {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) | 0;
  }
  return Math.abs(hash) % 6;
}

export function normalizeSearch(value: string): string {
  return value.toLocaleLowerCase("tr-TR").trim();
}

function startOfDay(ms: number): number {
  const date = new Date(ms);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

const timeFormat = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit" });
const weekdayFormat = new Intl.DateTimeFormat("tr-TR", { weekday: "short" });
const shortDateFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short" });
const shortDateYearFormat = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const longDayFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", weekday: "long" });
const longDayYearFormat = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

function parse(iso: string | undefined): number {
  if (!iso) return Number.NaN;
  return new Date(iso).getTime();
}

export function formatClock(iso: string | undefined): string {
  const time = parse(iso);
  return Number.isNaN(time) ? "" : timeFormat.format(time);
}

/** Liste zamanı: bugün 14:05 · Dün · Pzt · 5 Ara · 5 Ara 2025 */
export function formatListTime(iso: string | undefined, nowMs: number): string {
  const time = parse(iso);
  if (Number.isNaN(time) || !nowMs) return "";
  const today = startOfDay(nowMs);
  const day = startOfDay(time);
  const diffDays = Math.round((today - day) / 86_400_000);
  if (diffDays <= 0) return timeFormat.format(time);
  if (diffDays === 1) return "Dün";
  if (diffDays < 7) return weekdayFormat.format(time);
  return new Date(time).getFullYear() === new Date(nowMs).getFullYear()
    ? shortDateFormat.format(time)
    : shortDateYearFormat.format(time);
}

/** Sohbet gün ayırıcısı: Bugün · Dün · 5 Aralık Perşembe */
export function formatDayLabel(iso: string, nowMs: number): string {
  const time = parse(iso);
  if (Number.isNaN(time)) return "";
  if (nowMs) {
    const diffDays = Math.round((startOfDay(nowMs) - startOfDay(time)) / 86_400_000);
    if (diffDays === 0) return "Bugün";
    if (diffDays === 1) return "Dün";
    if (new Date(time).getFullYear() !== new Date(nowMs).getFullYear()) {
      return longDayYearFormat.format(time);
    }
  }
  return longDayFormat.format(time);
}

export function dayKey(iso: string): string {
  const time = parse(iso);
  if (Number.isNaN(time)) return "?";
  const date = new Date(time);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

/** "5 dk önce" tarzı göreli zaman. */
export function formatRelative(iso: string | undefined, nowMs: number): string {
  const time = parse(iso);
  if (Number.isNaN(time) || !nowMs) return "";
  const minutes = Math.max(0, Math.round((nowMs - time) / 60_000));
  if (minutes < 1) return "az önce";
  if (minutes < 60) return `${minutes} dk önce`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} sa önce`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} gün önce`;
  return formatListTime(iso, nowMs);
}
