import "server-only";
// Admin › Google Ads › Analytics + Search Console sekmeleri. Kullanıcı OAuth'u YOK: site, App Hosting'in kendi servis hesabıyla
// (Cloud Run meta veri sunucusundan kısa ömürlü jeton) okur. Kurulum bir kez: o servis hesabı e-postası GA4 mülküne
// "Görüntüleyici", Search Console mülküne "Kullanıcı" olarak eklenir. Proje: Analytics Data API + Search Console API açık.
// Yerelde meta veri sunucusu olmadığından bu sekmeler "yalnız canlıda" der.
import { SITE_URL } from "@/lib/site-url";
import { HttpError } from "@/lib/server/admin-guard";
import type { GaRapor, GaSatir, GoogleVeriDurum, ScRapor, ScSatir } from "@/lib/google-ads/ileri-model";

// GA4 mülk kimliği: GA4_PROPERTY_ID (sayı). Tanımlı değilse servis hesabının görebildiği mülkler arasında sitenin ölçüm
// kimliğine (NEXT_PUBLIC_GOOGLE_ANALYTICS_ID, varsayılan lib/google-analytics.ts ile aynı) sahip olan bulunur.
const GA_MULK_ENV = process.env.GA4_PROPERTY_ID?.trim().replace(/^properties\//, "") || "";
const OLCUM_KIMLIGI = process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS_ID?.trim().toUpperCase() || "G-BKZV5YM11D";
const KAPSAM = "https://www.googleapis.com/auth/analytics.readonly,https://www.googleapis.com/auth/webmasters.readonly";
const META = "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default";
const projeSA = () => `firebase-app-hosting-compute@${process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT || "ugurbeyspot-51329"}.iam.gserviceaccount.com`;

// yazma işlemleri (panel › ayarlar) için düzenleme kapsamları; okuma ayrı jetonla
export const YAZ_KAPSAM = "https://www.googleapis.com/auth/analytics.edit,https://www.googleapis.com/auth/webmasters";
const jetonlar = new Map<string, { t: string; bitis: number }>();
let saEposta: string | null = null;

async function token(kapsam = KAPSAM): Promise<string> {
  const c = jetonlar.get(kapsam);
  if (c && c.bitis > Date.now() + 60_000) return c.t;
  let r: Response;
  try {
    r = await fetch(`${META}/token?scopes=${encodeURIComponent(kapsam)}`, { headers: { "Metadata-Flavor": "Google" }, cache: "no-store", signal: AbortSignal.timeout(3000) });
  } catch {
    throw new HttpError(503, "Analytics ve Search Console yalnız canlı sitede (ugurbeyspot.com/admin) okunur; yerelde servis hesabı yok.");
  }
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
  if (!r.ok || !j.access_token) throw new HttpError(503, "Servis hesabı jetonu alınamadı.");
  jetonlar.set(kapsam, { t: j.access_token, bitis: Date.now() + (j.expires_in ?? 3000) * 1000 });
  return j.access_token;
}

export async function servisHesabi(): Promise<string> {
  if (saEposta) return saEposta;
  try {
    const r = await fetch(`${META}/email`, { headers: { "Metadata-Flavor": "Google" }, cache: "no-store", signal: AbortSignal.timeout(2000) });
    if (r.ok) saEposta = (await r.text()).trim();
  } catch {}
  return saEposta || projeSA();
}

export async function cagir<T>(url: string, govde?: unknown, o: { method?: string; kapsam?: string } = {}): Promise<T> {
  const r = await fetch(url, {
    method: o.method ?? (govde ? "POST" : "GET"),
    headers: { authorization: `Bearer ${await token(o.kapsam)}`, "content-type": "application/json" },
    body: govde ? JSON.stringify(govde) : undefined,
    cache: "no-store",
  });
  const j = (await r.json().catch(() => ({}))) as T & { error?: { message?: string; status?: string } };
  if (!r.ok) {
    const m = j.error?.message ?? `Google hatası (${r.status})`;
    if (r.status === 403 || r.status === 401) throw new HttpError(403, /has not been used|is disabled|SERVICE_DISABLED/i.test(m) ? `API kapalı: ${m}` : `YETKI:${m}`);
    throw new HttpError(400, m);
  }
  return j;
}

/** ayar değişince raporlar yeniden çekilsin */
export function googleOnbellekTemizle() {
  gaOnbellek.clear();
  scOnbellek.clear();
}
let bulunanMulk: string | null = null;
/** GA4 mülk kimliği (sayı) */
export async function gaMulk(): Promise<string> {
  if (/^\d+$/.test(GA_MULK_ENV)) return GA_MULK_ENV;
  if (bulunanMulk) return bulunanMulk;
  const ADMIN = "https://analyticsadmin.googleapis.com/v1beta";
  const ozet = await cagir<{ accountSummaries?: { propertySummaries?: { property?: string; displayName?: string }[] }[] }>(`${ADMIN}/accountSummaries?pageSize=200`);
  const mulkler = (ozet.accountSummaries ?? []).flatMap((a) => a.propertySummaries ?? []).map((p) => p.property ?? "").filter(Boolean);
  if (!mulkler.length) throw new HttpError(403, "YETKI:Servis hesabı hiçbir Google Analytics mülkünü göremiyor.");
  for (const p of mulkler.slice(0, 20)) {
    const akis = await cagir<{ dataStreams?: { webStreamData?: { measurementId?: string } }[] }>(`${ADMIN}/${p}/dataStreams`).catch(() => ({ dataStreams: [] }));
    if ((akis.dataStreams ?? []).some((d) => d.webStreamData?.measurementId?.toUpperCase() === OLCUM_KIMLIGI)) {
      bulunanMulk = p.replace("properties/", "");
      return bulunanMulk;
    }
  }
  if (mulkler.length === 1) {
    bulunanMulk = mulkler[0]!.replace("properties/", "");
    return bulunanMulk;
  }
  throw new HttpError(400, `${OLCUM_KIMLIGI} ölçüm kimliğine sahip GA4 mülkü bulunamadı; App Hosting'de GA4_PROPERTY_ID tanımla.`);
}
export const scSiteBul = () => siteBul();

/** Yetki hatasını kurulum kartına çevirir */
export async function kurulumDurumu(e: unknown, kurulum: "ga" | "sc"): Promise<GoogleVeriDurum | null> {
  if (!(e instanceof HttpError)) return null;
  if (e.message.startsWith("YETKI:") || e.status === 503)
    return { ok: false, neden: e.message.replace(/^YETKI:/, ""), servisHesabi: await servisHesabi(), kurulum };
  return null;
}

// ───────────── Google Analytics 4 ─────────────
type GaYanit = { rows?: { dimensionValues?: { value?: string }[]; metricValues?: { value?: string }[] }[] };
const sayi = (v?: string) => Number(v ?? 0) || 0;
const gaOnbellek = new Map<number, { t: number; r: GaRapor }>();

export async function analitik(aralik: number): Promise<GaRapor> {
  const a = [7, 14, 30, 90].includes(aralik) ? aralik : 30;
  const c = gaOnbellek.get(a);
  if (c && Date.now() - c.t < 5 * 60_000) return c.r;
  const simdi = { startDate: `${a - 1}daysAgo`, endDate: "today" };
  const once = { startDate: `${2 * a - 1}daysAgo`, endDate: `${a}daysAgo` };
  const OZ = ["activeUsers", "newUsers", "sessions", "screenPageViews", "engagementRate", "averageSessionDuration", "keyEvents"];
  const SAT = ["activeUsers", "sessions", "screenPageViews", "engagementRate", "keyEvents"];
  const tablo = (dim: string, sirala = "sessions", limit = 15) => ({ dateRanges: [simdi], dimensions: [{ name: dim }], metrics: SAT.map((name) => ({ name })), orderBys: [{ metric: { metricName: sirala }, desc: true }], limit });
  const URL = `https://analyticsdata.googleapis.com/v1beta/properties/${await gaMulk()}`;
  const [b1, b2, rt, rtSayfa] = await Promise.all([
    cagir<{ reports?: GaYanit[] }>(`${URL}:batchRunReports`, {
      requests: [
        { dateRanges: [simdi], metrics: OZ.map((name) => ({ name })) },
        { dateRanges: [once], metrics: OZ.map((name) => ({ name })) },
        { dateRanges: [simdi], dimensions: [{ name: "date" }], metrics: [{ name: "activeUsers" }, { name: "sessions" }], orderBys: [{ dimension: { dimensionName: "date" } }], limit: 200 },
        tablo("pagePath", "screenPageViews", 20),
        tablo("sessionDefaultChannelGroup"),
      ],
    }),
    cagir<{ reports?: GaYanit[] }>(`${URL}:batchRunReports`, {
      requests: [tablo("sessionSourceMedium"), tablo("city", "activeUsers", 12), tablo("deviceCategory", "activeUsers", 5), { dateRanges: [simdi], dimensions: [{ name: "eventName" }], metrics: [{ name: "eventCount" }], orderBys: [{ metric: { metricName: "eventCount" }, desc: true }], limit: 15 }],
    }),
    cagir<GaYanit>(`${URL}:runRealtimeReport`, { metrics: [{ name: "activeUsers" }] }).catch(() => null),
    cagir<GaYanit>(`${URL}:runRealtimeReport`, { dimensions: [{ name: "unifiedScreenName" }], metrics: [{ name: "activeUsers" }], limit: 8 }).catch(() => null),
  ]);
  const [oz, on, gn, sy, kn] = b1.reports ?? [];
  const [ky, sh, ch, ol] = b2.reports ?? [];
  const ozet = (y?: GaYanit) => {
    const v = y?.rows?.[0]?.metricValues ?? [];
    return { kullanici: sayi(v[0]?.value), yeniKullanici: sayi(v[1]?.value), oturum: sayi(v[2]?.value), goruntuleme: sayi(v[3]?.value), etkilesimOrani: sayi(v[4]?.value), ortSure: sayi(v[5]?.value), anahtarOlay: sayi(v[6]?.value) };
  };
  const satir = (y?: GaYanit): GaSatir[] =>
    (y?.rows ?? []).map((r) => {
      const v = r.metricValues ?? [];
      return { ad: r.dimensionValues?.[0]?.value || "(yok)", kullanici: sayi(v[0]?.value), oturum: sayi(v[1]?.value), goruntuleme: sayi(v[2]?.value), etkilesim: sayi(v[3]?.value), anahtarOlay: sayi(v[4]?.value) };
    });
  const gunluk = (gn?.rows ?? []).map((r) => {
    const d = r.dimensionValues?.[0]?.value ?? "";
    return { gun: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, kullanici: sayi(r.metricValues?.[0]?.value), oturum: sayi(r.metricValues?.[1]?.value) };
  });
  const r: GaRapor = {
    aralik: a,
    ozet: ozet(oz),
    onceki: ozet(on),
    gunluk,
    sayfalar: satir(sy),
    kanallar: satir(kn),
    kaynaklar: satir(ky),
    sehirler: satir(sh),
    cihazlar: satir(ch),
    olaylar: (ol?.rows ?? []).map((x) => ({ ad: x.dimensionValues?.[0]?.value ?? "", sayi: sayi(x.metricValues?.[0]?.value) })),
    simdi: rt ? sayi(rt.rows?.[0]?.metricValues?.[0]?.value) : null,
    simdiSayfalar: (rtSayfa?.rows ?? []).map((x) => ({ ad: x.dimensionValues?.[0]?.value ?? "", kullanici: sayi(x.metricValues?.[0]?.value) })),
    olusturuldu: Date.now(),
  };
  gaOnbellek.set(a, { t: Date.now(), r });
  return r;
}

// ───────────── Search Console ─────────────
const SC = "https://www.googleapis.com/webmasters/v3";
let scSite: string | null = null;
const scOnbellek = new Map<number, { t: number; r: ScRapor }>();

async function siteBul(): Promise<string> {
  if (scSite) return scSite;
  const host = new URL(SITE_URL).hostname.replace(/^www\./, "");
  const l = await cagir<{ siteEntry?: { siteUrl?: string; permissionLevel?: string }[] }>(`${SC}/sites`);
  const s = (l.siteEntry ?? []).filter((x) => x.permissionLevel !== "siteUnverifiedUser").map((x) => x.siteUrl ?? "");
  const bul = s.find((x) => x === `sc-domain:${host}`) ?? s.find((x) => x === `https://${host}/`) ?? s.find((x) => x.includes(host));
  if (!bul) throw new HttpError(403, `YETKI:Servis hesabı ${host} Search Console mülkünü göremiyor.`);
  scSite = bul;
  return bul;
}

const tarih = (gunOnce: number) => new Date(Date.now() - gunOnce * 864e5).toISOString().slice(0, 10);
type ScYanit = { rows?: { keys?: string[]; clicks?: number; impressions?: number; ctr?: number; position?: number }[] };
const scSat = (y: ScYanit): ScSatir[] => (y.rows ?? []).map((r) => ({ anahtar: r.keys?.[0] ?? "", tiklama: r.clicks ?? 0, gosterim: r.impressions ?? 0, to: r.ctr ?? 0, sira: r.position ?? 0 }));

export async function aramaKonsolu(aralik: number): Promise<ScRapor> {
  const a = [7, 14, 30, 90].includes(aralik) ? aralik : 30;
  const c = scOnbellek.get(a);
  if (c && Date.now() - c.t < 10 * 60_000) return c.r;
  const site = await siteBul();
  const q = `${SC}/sites/${encodeURIComponent(site)}/searchAnalytics/query`;
  // Search Console verisi 1–2 gün geriden gelir; "all" ile en taze (kesinleşmemiş) veri de alınır
  const bit = tarih(1);
  const bas = tarih(a);
  const oBit = tarih(a + 1);
  const oBas = tarih(2 * a);
  const govde = (dim: string[], limit = 25, b = bas, e = bit) => ({ startDate: b, endDate: e, dimensions: dim, rowLimit: limit, dataState: "all" });
  const [top, onc, gun, sor, say, cih, firsat, hari] = await Promise.all([
    cagir<ScYanit>(q, govde([])),
    cagir<ScYanit>(q, govde([], 1, oBas, oBit)),
    cagir<ScYanit>(q, govde(["date"], 500)),
    cagir<ScYanit>(q, govde(["query"], 30)),
    cagir<ScYanit>(q, govde(["page"], 25)),
    cagir<ScYanit>(q, govde(["device"], 5)),
    cagir<ScYanit>(q, govde(["query"], 500)),
    cagir<{ sitemap?: { path?: string; lastDownloaded?: string; errors?: string; warnings?: string; contents?: { submitted?: string; indexed?: string }[] }[] }>(`${SC}/sites/${encodeURIComponent(site)}/sitemaps`).catch(() => ({ sitemap: [] })),
  ]);
  const oz = (y: ScYanit) => {
    const r = y.rows?.[0];
    return { tiklama: r?.clicks ?? 0, gosterim: r?.impressions ?? 0, to: r?.ctr ?? 0, sira: r?.position ?? 0 };
  };
  const r: ScRapor = {
    aralik: a,
    site,
    ozet: oz(top),
    onceki: oz(onc),
    gunluk: (gun.rows ?? []).map((x) => ({ gun: x.keys?.[0] ?? "", tiklama: x.clicks ?? 0, gosterim: x.impressions ?? 0, to: x.ctr ?? 0, sira: x.position ?? 0 })),
    sorgular: scSat(sor),
    sayfalar: scSat(say).map((x) => ({ ...x, anahtar: x.anahtar.replace(/^https?:\/\/[^/]+/, "") || "/" })),
    cihazlar: scSat(cih),
    firsatlar: scSat(firsat)
      .filter((x) => x.sira >= 4 && x.sira <= 20 && x.gosterim >= 20)
      .sort((x, y) => y.gosterim - x.gosterim)
      .slice(0, 20),
    siteHaritalari: (hari.sitemap ?? []).map((s) => ({
      yol: s.path ?? "",
      gonderildi: (s.contents ?? []).reduce((t, c) => t + sayi(c.submitted), 0),
      dizinde: s.contents?.some((c) => c.indexed != null) ? (s.contents ?? []).reduce((t, c) => t + sayi(c.indexed), 0) : null,
      hata: sayi(s.errors),
      uyari: sayi(s.warnings),
      son: s.lastDownloaded ?? null,
    })),
    olusturuldu: Date.now(),
  };
  scOnbellek.set(a, { t: Date.now(), r });
  return r;
}

/** Tek adresin Google dizin durumu (URL Denetimi) */
export async function urlIncele(adres: string) {
  const kok = SITE_URL.replace(/\/$/, "");
  const u = adres.startsWith("/") ? `${kok}${adres}` : adres;
  if (!u.startsWith(kok)) throw new HttpError(400, `Yalnız ${kok} adresleri incelenebilir.`);
  const site = await siteBul();
  const r = await cagir<{
    inspectionResult?: {
      indexStatusResult?: { verdict?: string; coverageState?: string; lastCrawlTime?: string; googleCanonical?: string; userCanonical?: string; robotsTxtState?: string; pageFetchState?: string; indexingState?: string; crawledAs?: string };
      mobileUsabilityResult?: { verdict?: string };
      inspectionResultLink?: string;
    };
  }>("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", { inspectionUrl: u, siteUrl: site, languageCode: "tr" });
  const x = r.inspectionResult?.indexStatusResult ?? {};
  return {
    adres: u,
    sonuc: x.verdict ?? "VERDICT_UNSPECIFIED",
    kapsam: x.coverageState ?? "",
    sonTarama: x.lastCrawlTime ?? null,
    googleKanonik: x.googleCanonical ?? null,
    kanonik: x.userCanonical ?? null,
    robots: x.robotsTxtState ?? "",
    getirme: x.pageFetchState ?? "",
    tarayan: x.crawledAs ?? "",
    link: r.inspectionResult?.inspectionResultLink ?? null,
  };
}
