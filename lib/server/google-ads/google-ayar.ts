import "server-only";
// Admin › Google Ads › Analytics / Search Console › "Ayarlar" kartları. Servis hesabı GA4 mülkünde "Düzenleyici",
// Search Console'da "Tam" yetkiliyse buradan değiştirilebilir. Okuma: Analytics Admin API v1beta (gelişmiş ölçüm v1alpha).
import { HttpError } from "@/lib/server/admin-guard";
import { SITE_URL } from "@/lib/site-url";
import { YAZ_KAPSAM, cagir, gaMulk, googleOnbellekTemizle, scSiteBul } from "./google-veri";
import { seciliHesap } from "./server";
import type { GaAyar, OlcumAyar } from "@/lib/google-ads/ileri-model";

const ADMIN = "https://analyticsadmin.googleapis.com/v1beta";
const ALFA = "https://analyticsadmin.googleapis.com/v1alpha";
const SC = "https://www.googleapis.com/webmasters/v3";
const yaz = { kapsam: YAZ_KAPSAM };
let mulkAd = "";
/** "properties/123"; ilk çağrıda bulunur (gaMulk), sonra önbellekten */
const mulk = () => mulkAd;
async function mulkHazirla() {
  mulkAd = `properties/${await gaMulk()}`;
  return mulkAd;
}

export const OLCUM_ALANLARI = ["streamEnabled", "scrollsEnabled", "outboundClicksEnabled", "siteSearchEnabled", "videoEngagementEnabled", "fileDownloadsEnabled", "formInteractionsEnabled", "pageChangesEnabled"] as const;
export const SAKLAMA = ["TWO_MONTHS", "FOURTEEN_MONTHS"] as const;

type Akis = { name?: string; displayName?: string; type?: string; webStreamData?: { measurementId?: string; defaultUri?: string } };

/** GA4 mülk ayarlarının tamamı; tek alt istek düşerse o bölüm boş gelir, eksik[]'e yazılır */
export async function gaAyarlar(): Promise<GaAyar> {
  await mulkHazirla();
  const eksik: string[] = [];
  const dene = async <T,>(ad: string, f: () => Promise<T>, yedek: T): Promise<T> => {
    try {
      return await f();
    } catch (e) {
      // yetki hatası tüm kartı kurulum ekranına çevirsin diye mülk okuması dışarı fırlatır
      if (ad === "mülk") throw e;
      eksik.push(`${ad}: ${e instanceof Error ? e.message.replace(/^YETKI:/, "") : "alınamadı"}`);
      return yedek;
    }
  };
  const p = await dene("mülk", () => cagir<{ displayName?: string; timeZone?: string; currencyCode?: string; industryCategory?: string }>(`${ADMIN}/${mulk()}`, undefined, yaz), {});
  const [saklama, olaylar, akislar, adsLinkleri, gorulen] = await Promise.all([
    dene("veri saklama", () => cagir<{ eventDataRetention?: string; resetUserDataOnNewActivity?: boolean }>(`${ADMIN}/${mulk()}/dataRetentionSettings`, undefined, yaz), {}),
    dene("önemli olaylar", () => cagir<{ keyEvents?: { name?: string; eventName?: string; deletable?: boolean; custom?: boolean; countingMethod?: string }[] }>(`${ADMIN}/${mulk()}/keyEvents?pageSize=200`, undefined, yaz), {}),
    dene("veri akışları", () => cagir<{ dataStreams?: Akis[] }>(`${ADMIN}/${mulk()}/dataStreams`, undefined, yaz), {}),
    dene("Google Ads bağlantısı", () => cagir<{ googleAdsLinks?: { name?: string; customerId?: string; adsPersonalizationEnabled?: boolean; createTime?: string }[] }>(`${ADMIN}/${mulk()}/googleAdsLinks`, undefined, yaz), {}),
    dene("görülen olaylar", () => cagir<{ rows?: { dimensionValues?: { value?: string }[]; metricValues?: { value?: string }[] }[] }>(
      `https://analyticsdata.googleapis.com/v1beta/${mulk()}:runReport`,
      { dateRanges: [{ startDate: "30daysAgo", endDate: "today" }], dimensions: [{ name: "eventName" }], metrics: [{ name: "eventCount" }], orderBys: [{ metric: { metricName: "eventCount" }, desc: true }], limit: 60 },
    ), {}),
  ]);
  const web = (akislar.dataStreams ?? []).find((a) => a.type === "WEB_DATA_STREAM");
  const olcum = web?.name ? await dene("gelişmiş ölçüm", () => cagir<OlcumAyar>(`${ALFA}/${web.name}/enhancedMeasurementSettings`, undefined, yaz), null) : null;
  let adsHesap: { id: string; ad: string } | null = null;
  try {
    const h = await seciliHesap();
    adsHesap = { id: h.id, ad: h.ad };
  } catch {}
  const anahtar = new Map((olaylar.keyEvents ?? []).map((k) => [k.eventName ?? "", k]));
  const sayilar = new Map((gorulen.rows ?? []).map((r) => [r.dimensionValues?.[0]?.value ?? "", Number(r.metricValues?.[0]?.value ?? 0)]));
  const adlar = [...new Set([...sayilar.keys(), ...anahtar.keys()])].filter(Boolean);
  return {
    mulk: { id: mulk().replace("properties/", ""), ad: p.displayName ?? "", saatDilimi: p.timeZone ?? "", paraBirimi: p.currencyCode ?? "" },
    saklama: { sure: saklama.eventDataRetention ?? "", sifirla: !!saklama.resetUserDataOnNewActivity },
    olaylar: adlar
      .map((ad) => {
        const k = anahtar.get(ad);
        return { ad, sayi: sayilar.get(ad) ?? 0, onemli: !!k, kaynak: k?.name ?? null, silinebilir: k ? k.deletable !== false : true };
      })
      .sort((a, b) => Number(b.onemli) - Number(a.onemli) || b.sayi - a.sayi),
    akis: web ? { ad: web.displayName ?? "", olcumKimligi: web.webStreamData?.measurementId ?? "", adres: web.webStreamData?.defaultUri ?? "", kaynak: web.name ?? "" } : null,
    olcum,
    adsLinkleri: (adsLinkleri.googleAdsLinks ?? []).map((l) => ({ kaynak: l.name ?? "", musteri: l.customerId ?? "", kisisel: l.adsPersonalizationEnabled !== false, tarih: l.createTime ?? null })),
    adsHesap,
    eksik,
  };
}

// ───────────── GA4 yazma ─────────────
export async function gaSaklama(sure: string, sifirla: boolean) {
  await mulkHazirla();
  if (!(SAKLAMA as readonly string[]).includes(sure)) throw new HttpError(400, "Geçersiz saklama süresi.");
  await cagir(`${ADMIN}/${mulk()}/dataRetentionSettings?updateMask=eventDataRetention,resetUserDataOnNewActivity`, { eventDataRetention: sure, resetUserDataOnNewActivity: !!sifirla }, { ...yaz, method: "PATCH" });
}

export async function gaMulkGuncelle(saatDilimi: string, paraBirimi: string) {
  await mulkHazirla();
  if (!/^[A-Za-z_]+\/[A-Za-z_]+$/.test(saatDilimi) || !/^[A-Z]{3}$/.test(paraBirimi)) throw new HttpError(400, "Geçersiz saat dilimi ya da para birimi.");
  await cagir(`${ADMIN}/${mulk()}?updateMask=timeZone,currencyCode`, { timeZone: saatDilimi, currencyCode: paraBirimi }, { ...yaz, method: "PATCH" });
  googleOnbellekTemizle();
}

/** olayı "önemli olay" (dönüşüm) yap ya da kaldır */
export async function gaOlay(ad: string, acik: boolean, kaynak?: string | null) {
  await mulkHazirla();
  if (!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(ad)) throw new HttpError(400, "Geçersiz olay adı (harf, rakam, alt çizgi; en çok 40).");
  if (acik) {
    await cagir(`${ADMIN}/${mulk()}/keyEvents`, { eventName: ad, countingMethod: "ONCE_PER_EVENT" }, yaz);
  } else {
    if (!kaynak || !kaynak.startsWith(`${mulk()}/keyEvents/`)) throw new HttpError(400, "Önemli olay bulunamadı.");
    await cagir(`${ADMIN}/${kaynak}`, undefined, { ...yaz, method: "DELETE" });
  }
  googleOnbellekTemizle();
}

export async function gaOlcum(kaynak: string, alanlar: Record<string, unknown>) {
  await mulkHazirla();
  if (!/^properties\/\d+\/dataStreams\/\d+$/.test(kaynak) || !kaynak.startsWith(mulk())) throw new HttpError(400, "Veri akışı bulunamadı.");
  const govde: Record<string, boolean> = {};
  for (const k of OLCUM_ALANLARI) if (typeof alanlar[k] === "boolean") govde[k] = alanlar[k] as boolean;
  const maske = Object.keys(govde);
  if (!maske.length) throw new HttpError(400, "Değişiklik yok.");
  return cagir<OlcumAyar>(`${ALFA}/${kaynak}/enhancedMeasurementSettings?updateMask=${maske.join(",")}`, govde, { ...yaz, method: "PATCH" });
}

/** GA4 ↔ seçili Google Ads hesabı bağlantısı (dönüşüm ve kitle aktarımı için) */
export async function gaAdsBagla() {
  await mulkHazirla();
  const h = await seciliHesap();
  await cagir(`${ADMIN}/${mulk()}/googleAdsLinks`, { customerId: h.id.replace(/\D/g, ""), adsPersonalizationEnabled: true }, yaz);
}
export async function gaAdsKaldir(kaynak: string) {
  await mulkHazirla();
  if (!kaynak.startsWith(`${mulk()}/googleAdsLinks/`)) throw new HttpError(400, "Bağlantı bulunamadı.");
  await cagir(`${ADMIN}/${kaynak}`, undefined, { ...yaz, method: "DELETE" });
}

// ───────────── Search Console yazma ─────────────
function haritaAdresi(yol: string) {
  const kok = SITE_URL.replace(/\/$/, "");
  const u = yol.startsWith("/") ? `${kok}${yol}` : yol;
  if (!u.startsWith(`${kok}/`) || !/\.xml(\?.*)?$/i.test(u)) throw new HttpError(400, `Site haritası ${kok}/… ile başlayan bir .xml adresi olmalı.`);
  return u;
}
export async function scHaritaGonder(yol: string) {
  const site = await scSiteBul();
  await cagir(`${SC}/sites/${encodeURIComponent(site)}/sitemaps/${encodeURIComponent(haritaAdresi(yol))}`, undefined, { ...yaz, method: "PUT" });
  googleOnbellekTemizle();
}
export async function scHaritaSil(yol: string) {
  const site = await scSiteBul();
  await cagir(`${SC}/sites/${encodeURIComponent(site)}/sitemaps/${encodeURIComponent(haritaAdresi(yol))}`, undefined, { ...yaz, method: "DELETE" });
  googleOnbellekTemizle();
}
