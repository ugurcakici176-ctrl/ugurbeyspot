import { NextResponse } from "next/server";

import { HttpError } from "@/lib/server/admin-guard";
import { DONUS_YOLU, PANEL_YOLU, donusAdresi } from "@/lib/server/google-ads/api";
import { oauthDonus } from "@/lib/server/google-ads/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Google OAuth dönüşü (Admin › Google Ads › Google ile bağlan). state tek kullanımlık ve 15 dk geçerli
// (server_secrets/googleAdsOAuth); eşleşmezse bağlantı kurulmaz.
export async function GET(request: Request) {
  const u = new URL(request.url);
  const donus = donusAdresi(request);
  const panel = donus.replace(DONUS_YOLU, PANEL_YOLU);
  const hata = u.searchParams.get("error");
  if (hata) return NextResponse.redirect(`${panel}?hata=${encodeURIComponent(hata === "access_denied" ? "İzin verilmedi." : hata)}`);
  try {
    await oauthDonus(u.searchParams.get("code") ?? "", u.searchParams.get("state") ?? "", donus);
    return NextResponse.redirect(`${panel}?bagli=1`);
  } catch (e) {
    const m = e instanceof HttpError ? e.message : "Bağlantı tamamlanamadı.";
    return NextResponse.redirect(`${panel}?hata=${encodeURIComponent(m)}`);
  }
}
