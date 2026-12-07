import { jsonHandler } from "@/lib/server/admin-guard";
import { adsGet, adsPost } from "@/lib/server/google-ads/api";

// Admin › Google Ads API (yetki ve işlemler: lib/server/google-ads/api.ts)
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = jsonHandler((request) => adsGet(request));
export const POST = jsonHandler((request) => adsPost(request));
