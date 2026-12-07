import "server-only";
// /api/admin/google-ads — GET ?rapor=30 → durum + rapor; ?detay | ?ga | ?sc | ?gaAyar | ?konum | ?sayfalar → ileri sekmeler.
// POST { islem }: baglan-url | baglanti-kes | hesap-sec | kampanya-durum | butce | negatif | kelime-durum | kelime-fikir |
//   kampanya-olustur | donusum-kur | url-incele | ga-saklama | ga-mulk | ga-olay | ga-olcum | ga-ads-bagla | ga-ads-kaldir |
//   sc-harita-gonder | sc-harita-sil
// Yetki (lib/server/admin-guard.ts): okuma (raporlar, kelime fikri, URL denetimi) editör dahil tüm aktif yöneticiler;
// bağlantı, hesap seçimi ve hesabı/siteyi değiştiren her işlem yalnız super_admin ve admin.
import { SITE_URL } from "@/lib/site-url";
import { HttpError, readJsonBody, requireAdmin, type VerifiedAdmin } from "@/lib/server/admin-guard";

import { baglanUrl, baglantiKes, butceDegistir, durum, hesapSec, kampanyaDurum, rapor } from "./server";
import { acilisSayfalari, detay, donusumKur, kampanyaOlustur, kelimeDurum, kelimeFikirleri, konumAra, negatifEkle } from "./ileri";
import { analitik, aramaKonsolu, kurulumDurumu, urlIncele } from "./google-veri";
import { gaAdsBagla, gaAdsKaldir, gaAyarlar, gaMulkGuncelle, gaOlay, gaOlcum, gaSaklama, scHaritaGonder, scHaritaSil } from "./google-ayar";

export const DONUS_YOLU = "/api/admin/google-ads/donus";
export const PANEL_YOLU = "/admin/google-ads";

/** OAuth dönüş adresi: canlıda kanonik alan adı (Google Cloud'da kayıtlı olan), yerelde isteğin kökü */
export function donusAdresi(req: Request) {
  const o = new URL(req.url);
  const yerel = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(o.host);
  return `${yerel ? o.origin : SITE_URL.replace(/\/$/, "")}${DONUS_YOLU}`;
}

const mesaj = (e: unknown, yedek: string) => (e instanceof HttpError ? e.message : yedek);

export async function adsGet(req: Request): Promise<Record<string, unknown>> {
  const admin = await requireAdmin(req, "read");
  const q = new URL(req.url).searchParams;
  if (q.has("detay")) {
    try {
      return { ok: true, detay: await detay(Number(q.get("detay"))) };
    } catch (e) {
      return { ok: true, detay: null, hata: mesaj(e, "Ayrıntılı rapor alınamadı.") };
    }
  }
  if (q.has("gaAyar")) {
    try {
      return { ok: true, ayar: await gaAyarlar() };
    } catch (e) {
      const k = await kurulumDurumu(e, "ga");
      if (k) return { ok: true, kurulum: k };
      return { ok: true, hata: mesaj(e, "Analytics ayarları alınamadı.") };
    }
  }
  if (q.has("ga") || q.has("sc")) {
    const tur = q.has("ga") ? "ga" : "sc";
    try {
      return tur === "ga" ? { ok: true, ga: await analitik(Number(q.get("ga"))) } : { ok: true, sc: await aramaKonsolu(Number(q.get("sc"))) };
    } catch (e) {
      const k = await kurulumDurumu(e, tur);
      if (k) return { ok: true, kurulum: k };
      return { ok: true, hata: mesaj(e, "Google verisi alınamadı.") };
    }
  }
  if (q.has("konum")) return { ok: true, konumlar: await konumAra(q.get("konum") ?? "") };
  if (q.has("sayfalar")) return { ok: true, sayfalar: await acilisSayfalari() };
  const d = await durum(q.has("hesaplar"));
  const r = q.get("rapor");
  // rapor hatası paneli kilitlemesin: durum + hata döner, bağlantı/hesap yine değiştirilebilir
  let rp = null;
  let raporHata: string | null = null;
  if (r) {
    try {
      rp = await rapor(Number(r));
    } catch (e) {
      raporHata = mesaj(e, "Reklam raporu alınamadı.");
    }
  }
  return { ok: true, durum: d, rapor: rp, raporHata, donus: donusAdresi(req), yetki: { rol: admin.role, yazma: admin.canWrite } };
}

export async function adsPost(req: Request): Promise<Record<string, unknown>> {
  const admin = await requireAdmin(req, "read");
  const b = await readJsonBody(req, 40_000);
  // hesabı, bütçeyi ya da Analytics/Search Console ayarını değiştiren her işlem: super_admin / admin
  const yazma = (a: VerifiedAdmin) => {
    if (!a.canWrite) throw new HttpError(403, "Bu işlem için yönetici (admin) yetkisi gerekir.");
  };
  switch (b.islem) {
    case "baglan-url":
      yazma(admin);
      return { ok: true, url: await baglanUrl(donusAdresi(req), admin.uid) };
    case "baglanti-kes":
      yazma(admin);
      await baglantiKes();
      return { ok: true };
    case "hesap-sec":
      yazma(admin);
      await hesapSec(String(b.id ?? ""), String(b.ad ?? ""), String(b.para ?? "TRY"), b.mcc ? String(b.mcc) : null);
      return { ok: true };
    case "kampanya-durum":
      yazma(admin);
      await kampanyaDurum(String(b.id ?? ""), b.durum === "ENABLED" ? "ENABLED" : "PAUSED");
      return { ok: true };
    case "butce":
      yazma(admin);
      await butceDegistir(String(b.kaynak ?? ""), Number(b.tutar));
      return { ok: true };
    case "negatif":
      yazma(admin);
      await negatifEkle(String(b.kampanya ?? ""), String(b.metin ?? ""), String(b.eslesme ?? "PHRASE"));
      return { ok: true };
    case "kelime-durum":
      yazma(admin);
      await kelimeDurum(String(b.rn ?? ""), b.durum === "ENABLED" ? "ENABLED" : "PAUSED");
      return { ok: true };
    case "kelime-fikir":
      return { ok: true, fikirler: await kelimeFikirleri(Array.isArray(b.tohumlar) ? b.tohumlar.map(String) : [], b.url ? String(b.url) : undefined) };
    case "kampanya-olustur":
      // gerçek para: kampanya her zaman DURAKLATILMIŞ açılır
      yazma(admin);
      return { ok: true, ...(await kampanyaOlustur(b.taslak, b.dogrula !== false)) };
    case "donusum-kur":
      yazma(admin);
      return { ok: true, ...(await donusumKur()) };
    case "url-incele":
      return { ok: true, sonuc: await urlIncele(String(b.adres ?? "")) };
    case "ga-saklama":
      yazma(admin);
      await gaSaklama(String(b.sure ?? ""), b.sifirla === true);
      return { ok: true };
    case "ga-mulk":
      yazma(admin);
      await gaMulkGuncelle(String(b.saatDilimi ?? ""), String(b.paraBirimi ?? ""));
      return { ok: true };
    case "ga-olay":
      yazma(admin);
      await gaOlay(String(b.ad ?? ""), b.acik === true, b.kaynak ? String(b.kaynak) : null);
      return { ok: true };
    case "ga-olcum":
      yazma(admin);
      return { ok: true, olcum: await gaOlcum(String(b.kaynak ?? ""), (b.alanlar ?? {}) as Record<string, unknown>) };
    case "ga-ads-bagla":
      yazma(admin);
      await gaAdsBagla();
      return { ok: true };
    case "ga-ads-kaldir":
      yazma(admin);
      await gaAdsKaldir(String(b.kaynak ?? ""));
      return { ok: true };
    case "sc-harita-gonder":
      yazma(admin);
      await scHaritaGonder(String(b.yol ?? ""));
      return { ok: true };
    case "sc-harita-sil":
      yazma(admin);
      await scHaritaSil(String(b.yol ?? ""));
      return { ok: true };
  }
  throw new HttpError(400, "Bilinmeyen işlem.");
}
