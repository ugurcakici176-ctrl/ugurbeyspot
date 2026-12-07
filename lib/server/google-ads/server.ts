import "server-only";
// Google Ads API (REST) — Admin › Google Ads. OAuth istemcisi App Hosting ortam değişkenlerinden okunur:
//   GOOGLE_ADS_CLIENT_ID, GOOGLE_ADS_CLIENT_SECRET (OAuth istemcisi, "Web uygulaması" türü). Erişim düzeyi Google Cloud
//   projesinde (ugurbeyspot-51329) yönetilir: geliştirici jetonu Eylül 2026'da kalktı. GOOGLE_ADS_DEVELOPER_TOKEN İSTEĞE BAĞLI
//   (varsa gönderilir, API yok sayar); yönetici (MCC) hesabı da gerekmez.
// Yenileme jetonu ve seçili hesap Firestore server_secrets/googleAds'te (kurallar tamamen kapalı; yalnız sunucu okur).
// OAuth state server_secrets/googleAdsOAuth'ta (tek kullanımlık, 15 dk).
// Sürüm: GOOGLE_ADS_API_VERSION (varsayılan v26). Bağlı değilken rapor ÖRNEK veriyle döner (demo: true).
import { randomBytes } from "node:crypto";
import { getAdminDb } from "@/lib/firebase-admin";
import { HttpError } from "@/lib/server/admin-guard";
import type { AdsDurum, Kampanya, Kelime, Metrik, Rapor } from "@/lib/google-ads/model";

const SURUM = process.env.GOOGLE_ADS_API_VERSION || "v26";
const API = `https://googleads.googleapis.com/${SURUM}`;
const KAPSAM = "https://www.googleapis.com/auth/adwords";
const gizli = () => getAdminDb().doc("server_secrets/googleAds");
const durumDoc = () => getAdminDb().doc("server_secrets/googleAdsOAuth");

type Gizli = { refreshToken?: string; eposta?: string | null; hesap?: AdsDurum["hesap"]; at?: number };
const env = () => ({ dev: process.env.GOOGLE_ADS_DEVELOPER_TOKEN ?? "", cid: process.env.GOOGLE_ADS_CLIENT_ID ?? "", sec: process.env.GOOGLE_ADS_CLIENT_SECRET ?? "" });
const hazir = () => {
  const e = env();
  return !!(e.cid && e.sec);
};
const temizId = (s: string) => s.replace(/\D/g, "");

// ───────────── OAuth ─────────────
export async function baglanUrl(donus: string, uid: string): Promise<string> {
  if (!hazir()) throw new HttpError(400, "Önce Google Ads gizli anahtarları tanımlanmalı (kurulum adımları sayfada).");
  const state = randomBytes(18).toString("hex");
  await durumDoc().set({ state, uid, at: Date.now() });
  const q = new URLSearchParams({ client_id: env().cid, redirect_uri: donus, response_type: "code", scope: `${KAPSAM} openid email`, access_type: "offline", prompt: "consent", state, include_granted_scopes: "true" });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

export async function oauthDonus(code: string, state: string, donus: string): Promise<void> {
  const d = (await durumDoc().get()).data() as { state?: string; at?: number } | undefined;
  if (!d?.state || d.state !== state || Date.now() - (d.at ?? 0) > 15 * 60_000) throw new HttpError(400, "Bağlantı isteğinin süresi doldu; panelden yeniden dene.");
  await durumDoc().delete();
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: env().cid, client_secret: env().sec, redirect_uri: donus, grant_type: "authorization_code" }),
  });
  const j = (await r.json()) as { refresh_token?: string; id_token?: string; error_description?: string };
  if (!r.ok || !j.refresh_token) throw new HttpError(400, j.error_description || "Google yenileme jetonu vermedi; erişimi kaldırıp yeniden bağlan.");
  let eposta: string | null = null;
  try {
    eposta = JSON.parse(Buffer.from((j.id_token ?? "").split(".")[1] ?? "", "base64url").toString()).email ?? null;
  } catch {}
  await gizli().set({ refreshToken: j.refresh_token, eposta, hesap: null, at: Date.now() }, { merge: false });
  erisimOnbellek = null;
}

export async function baglantiKes() {
  const g = (await gizli().get()).data() as Gizli | undefined;
  if (g?.refreshToken) await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(g.refreshToken)}`, { method: "POST" }).catch(() => null);
  await gizli().delete();
  erisimOnbellek = null;
  raporOnbellek.clear();
}

let erisimOnbellek: { token: string; bitis: number } | null = null;
async function erisim(): Promise<{ token: string; g: Gizli }> {
  const g = ((await gizli().get()).data() ?? {}) as Gizli;
  if (!g.refreshToken) throw new HttpError(400, "Google Ads hesabı bağlı değil.");
  if (erisimOnbellek && erisimOnbellek.bitis > Date.now() + 60_000) return { token: erisimOnbellek.token, g };
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ refresh_token: g.refreshToken, client_id: env().cid, client_secret: env().sec, grant_type: "refresh_token" }),
  });
  const j = (await r.json()) as { access_token?: string; expires_in?: number; error?: string };
  if (!r.ok || !j.access_token) throw new HttpError(401, j.error === "invalid_grant" ? "Google erişimi geri alınmış; yeniden bağlan." : "Google erişim jetonu alınamadı.");
  erisimOnbellek = { token: j.access_token, bitis: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return { token: j.access_token, g };
}

async function istek<T>(yol: string, govde?: unknown, o: { login?: string | null } = {}): Promise<T> {
  const { token } = await erisim();
  const h: Record<string, string> = { authorization: `Bearer ${token}`, "content-type": "application/json" };
  if (env().dev) h["developer-token"] = env().dev; // eski düzen; API artık yok sayıyor
  if (o.login) h["login-customer-id"] = temizId(o.login);
  const r = await fetch(`${API}/${yol}`, { method: govde ? "POST" : "GET", headers: h, body: govde ? JSON.stringify(govde) : undefined, cache: "no-store" });
  const j = (await r.json().catch(() => ({}))) as T & { error?: { message?: string; details?: { errors?: { message?: string; trigger?: { stringValue?: string } }[] }[] } };
  if (!r.ok) {
    // birden çok hata (ör. kampanya doğrulaması) varsa ilk üçünü tetikleyen değerle birlikte göster
    const hatalar = (j.error?.details?.[0]?.errors ?? []).slice(0, 3).map((x) => `${x.message ?? ""}${x.trigger?.stringValue ? ` (“${x.trigger.stringValue}”)` : ""}`).filter(Boolean);
    const m = hatalar.length ? hatalar.join(" · ") : (j.error?.message ?? `Google Ads hatası (${r.status})`);
    const kod = JSON.stringify(j.error?.details ?? "");
    const onaysiz = /CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION|ACTION_NOT_PERMITTED|developer token/i.test(`${kod} ${m}`);
    const kapali = /SERVICE_DISABLED|has not been used in project|is disabled/i.test(`${kod} ${m}`);
    const metin = kapali
      ? "Google Cloud projesinde Google Ads API açık değil (rehberin 1. adımı)."
      : onaysiz
        ? "Google Cloud projesi henüz gerçek reklam hesaplarına onaylı değil: Explorer erişimine başvurulmalı (rehberin 4. adımı)."
        : m;
    throw new HttpError(r.status === 401 || r.status === 403 ? 403 : 400, metin);
  }
  return j;
}

async function gaql<T = Record<string, unknown>>(sorgu: string): Promise<T[]> {
  const { g } = await erisim();
  if (!g.hesap) throw new HttpError(400, "Reklam hesabı seçilmedi.");
  const r = await istek<{ results?: T[]; nextPageToken?: string }>(`customers/${g.hesap.id}/googleAds:search`, { query: sorgu }, { login: g.hesap.mcc });
  return r.results ?? [];
}

// ───────────── durum + hesap seçimi ─────────────
export async function durum(hesaplariGetir = false): Promise<AdsDurum> {
  const e = env();
  const g = ((await gizli().get()).data() ?? {}) as Gizli;
  const d: AdsDurum = { yapilandirma: { clientId: !!e.cid, clientSecret: !!e.sec }, bagli: !!g.refreshToken, eposta: g.eposta ?? null, hesap: g.hesap ?? null };
  if (d.bagli && hazir() && (hesaplariGetir || !d.hesap)) {
    try {
      const l = await istek<{ resourceNames?: string[] }>("customers:listAccessibleCustomers");
      const ids = (l.resourceNames ?? []).map((x) => x.split("/")[1]!).slice(0, 25);
      const out: NonNullable<AdsDurum["hesaplar"]> = [];
      for (const id of ids) {
        try {
          const r = await istek<{ results?: { customer: { descriptiveName?: string; currencyCode?: string; manager?: boolean } }[] }>(`customers/${id}/googleAds:search`, { query: "SELECT customer.descriptive_name, customer.currency_code, customer.manager FROM customer LIMIT 1" }, { login: id });
          const c = r.results?.[0]?.customer;
          out.push({ id, ad: c?.descriptiveName || `Hesap ${id}`, para: c?.currencyCode ?? "TRY", yonetici: !!c?.manager, mcc: null });
          // yönetici (MCC) hesabın altındaki müşteri hesapları listAccessibleCustomers'ta gelmez → ayrıca sor
          if (c?.manager) {
            const alt = await istek<{ results?: { customerClient: { id?: string; descriptiveName?: string; currencyCode?: string; manager?: boolean } }[] }>(
              `customers/${id}/googleAds:search`,
              { query: "SELECT customer_client.id, customer_client.descriptive_name, customer_client.currency_code, customer_client.manager FROM customer_client WHERE customer_client.level = 1 AND customer_client.status = 'ENABLED'" },
              { login: id },
            ).catch(() => ({ results: [] }));
            for (const a of alt.results ?? []) {
              const aid = String(a.customerClient.id ?? "");
              if (!aid || out.some((x) => x.id === aid)) continue;
              out.push({ id: aid, ad: a.customerClient.descriptiveName || `Hesap ${aid}`, para: a.customerClient.currencyCode ?? "TRY", yonetici: !!a.customerClient.manager, mcc: id });
            }
          }
        } catch {
          out.push({ id, ad: `Hesap ${id}`, para: "TRY", yonetici: false, mcc: null });
        }
      }
      d.hesaplar = out.slice(0, 60);
    } catch (er) {
      // bağlantı bozuksa panel yine açılsın (bağlantıyı kesip yeniden bağlayabilsin)
      d.hesaplar = [];
      d.hata = er instanceof HttpError ? er.message : "Google Ads hesapları alınamadı.";
    }
  }
  return d;
}

export async function hesapSec(id: string, ad: string, para: string, mcc: string | null) {
  const i = temizId(id);
  if (!/^\d{10}$/.test(i)) throw new HttpError(400, "Müşteri kimliği 10 haneli olmalı (123-456-7890).");
  await gizli().set({ hesap: { id: i, ad: ad.slice(0, 120), para: para || "TRY", mcc: mcc ? temizId(mcc) : null } }, { merge: true });
  raporOnbellek.clear();
}

// ───────────── rapor ─────────────
const raporOnbellek = new Map<string, { t: number; r: Rapor }>();
const n = (v: unknown) => Number(v ?? 0) || 0;
const m = (x: { metrics?: Record<string, unknown> }): Metrik => ({
  harcama: n(x.metrics?.costMicros) / 1e6,
  tiklama: n(x.metrics?.clicks),
  gosterim: n(x.metrics?.impressions),
  donusum: n(x.metrics?.conversions),
  donusumDegeri: n(x.metrics?.conversionsValue),
});
const topla = (l: Metrik[]): Metrik => l.reduce((a, b) => ({ harcama: a.harcama + b.harcama, tiklama: a.tiklama + b.tiklama, gosterim: a.gosterim + b.gosterim, donusum: a.donusum + b.donusum, donusumDegeri: a.donusumDegeri + b.donusumDegeri }), { harcama: 0, tiklama: 0, gosterim: 0, donusum: 0, donusumDegeri: 0 });
const gun = (d: Date) => d.toISOString().slice(0, 10);
const METRIK = "metrics.cost_micros, metrics.clicks, metrics.impressions, metrics.conversions, metrics.conversions_value";

export async function rapor(aralik: number): Promise<Rapor> {
  const a = [7, 14, 30, 90].includes(aralik) ? aralik : 30;
  const g = ((await gizli().get()).data() ?? {}) as Gizli;
  if (!hazir() || !g.refreshToken || !g.hesap) return ornekRapor(a);
  const key = `${g.hesap.id}:${a}`;
  const c = raporOnbellek.get(key);
  if (c && Date.now() - c.t < 10 * 60_000) return c.r;
  const bit = new Date(Date.now() - 864e5);
  const bas = new Date(bit.getTime() - (a - 1) * 864e5);
  const oBit = new Date(bas.getTime() - 864e5);
  const oBas = new Date(oBit.getTime() - (a - 1) * 864e5);
  const ara = (b: Date, e: Date) => `segments.date BETWEEN '${gun(b)}' AND '${gun(e)}'`;
  type Satir = Record<string, Record<string, unknown>> & { metrics?: Record<string, unknown> };
  const [kampListe, gunluk, onceki, kamp, kel, ter, cih] = await Promise.all([
    // tarih filtresiz liste: bu aralıkta hiç gösterimi olmayan (ör. duraklatılmış) kampanyalar da görünsün, yeniden açılabilsin
    gaql<Satir>(`SELECT campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type, campaign_budget.amount_micros, campaign_budget.resource_name, campaign_budget.explicitly_shared FROM campaign WHERE campaign.status != 'REMOVED' LIMIT 200`),
    gaql<Satir>(`SELECT segments.date, ${METRIK} FROM customer WHERE ${ara(bas, bit)}`),
    gaql<Satir>(`SELECT ${METRIK} FROM customer WHERE ${ara(oBas, oBit)}`),
    gaql<Satir>(`SELECT campaign.id, metrics.search_budget_lost_impression_share, ${METRIK} FROM campaign WHERE campaign.status != 'REMOVED' AND ${ara(bas, bit)}`),
    gaql<Satir>(`SELECT ad_group_criterion.keyword.text, ad_group_criterion.keyword.match_type, campaign.name, ${METRIK} FROM keyword_view WHERE ${ara(bas, bit)} ORDER BY metrics.cost_micros DESC LIMIT 25`),
    gaql<Satir>(`SELECT search_term_view.search_term, campaign.name, ${METRIK} FROM search_term_view WHERE ${ara(bas, bit)} ORDER BY metrics.cost_micros DESC LIMIT 25`),
    gaql<Satir>(`SELECT segments.device, ${METRIK} FROM customer WHERE ${ara(bas, bit)}`),
  ]);
  const gunMap = new Map<string, Metrik>();
  for (const s of gunluk) gunMap.set(String(s.segments?.date), topla([gunMap.get(String(s.segments?.date)) ?? topla([]), m(s)]));
  const gunler: Rapor["gunluk"] = [];
  for (let d = new Date(bas); d <= bit; d = new Date(d.getTime() + 864e5)) gunler.push({ gun: gun(d), ...(gunMap.get(gun(d)) ?? topla([])) });
  const kampMetrik = new Map(kamp.map((s) => [String(s.campaign?.id), s]));
  const kampanyalar: Kampanya[] = kampListe.map((s) => {
    const mt = kampMetrik.get(String(s.campaign?.id));
    return {
      id: String(s.campaign?.id),
      ad: String(s.campaign?.name ?? ""),
      durum: String(s.campaign?.status ?? ""),
      tur: String(s.campaign?.advertisingChannelType ?? ""),
      butce: s.campaignBudget?.amountMicros != null ? n(s.campaignBudget.amountMicros) / 1e6 : null,
      butceKaynak: (s.campaignBudget?.resourceName as string) ?? null,
      butceKisitli: n(mt?.metrics?.searchBudgetLostImpressionShare) > 0.1,
      butcePaylasimli: s.campaignBudget?.explicitlyShared === true,
      ...m(mt ?? {}),
    };
  });
  const kel2 = (l: Satir[], metin: (s: Satir) => string, es: (s: Satir) => string): Kelime[] => l.map((s) => ({ metin: metin(s), eslesme: es(s), kampanya: String(s.campaign?.name ?? ""), ...m(s) }));
  const cihaz = new Map<string, Metrik>();
  for (const s of cih) cihaz.set(String(s.segments?.device), topla([cihaz.get(String(s.segments?.device)) ?? topla([]), m(s)]));
  const r: Rapor = {
    demo: false,
    aralik: a,
    para: g.hesap.para,
    ozet: topla(gunler),
    onceki: topla(onceki.map(m)),
    gunluk: gunler,
    kampanyalar: kampanyalar.sort((x, y) => y.harcama - x.harcama),
    kelimeler: kel2(kel, (s) => String((s.adGroupCriterion as { keyword?: { text?: string } })?.keyword?.text ?? ""), (s) => String((s.adGroupCriterion as { keyword?: { matchType?: string } })?.keyword?.matchType ?? "")),
    terimler: kel2(ter, (s) => String(s.searchTermView?.searchTerm ?? ""), () => ""),
    cihazlar: [...cihaz].map(([c, v]) => ({ cihaz: c, ...v })).sort((x, y) => y.tiklama - x.tiklama),
    olusturuldu: Date.now(),
  };
  raporOnbellek.set(key, { t: Date.now(), r });
  return r;
}

// ───────────── değişiklikler (gerçek para: panel onay ister) ─────────────
export async function kampanyaDurum(id: string, durum: "ENABLED" | "PAUSED") {
  const { g } = await erisim();
  if (!g.hesap) throw new HttpError(400, "Reklam hesabı seçilmedi.");
  await istek(`customers/${g.hesap.id}/campaigns:mutate`, { operations: [{ update: { resourceName: `customers/${g.hesap.id}/campaigns/${temizId(id)}`, status: durum }, updateMask: "status" }] }, { login: g.hesap.mcc });
  raporOnbellek.clear();
}
export async function butceDegistir(kaynak: string, tutar: number) {
  const { g } = await erisim();
  if (!g.hesap) throw new HttpError(400, "Reklam hesabı seçilmedi.");
  if (!/^customers\/\d+\/campaignBudgets\/\d+$/.test(kaynak)) throw new HttpError(400, "Bütçe kaynağı geçersiz.");
  if (!(tutar >= 1 && tutar <= 1_000_000)) throw new HttpError(400, "Günlük bütçe 1 ₺ ile 1.000.000 ₺ arasında olmalı.");
  await istek(`customers/${g.hesap.id}/campaignBudgets:mutate`, { operations: [{ update: { resourceName: kaynak, amountMicros: String(Math.round(tutar * 100) * 10_000) }, updateMask: "amount_micros" }] }, { login: g.hesap.mcc });
  raporOnbellek.clear();
}

// ───────────── örnek veri (bağlı değilken arayüzü göstermek için; açıkça "örnek" diye işaretlenir) ─────────────
function ornekRapor(a: number): Rapor {
  let tohum = 7;
  const rnd = () => ((tohum = (tohum * 9301 + 49297) % 233280) / 233280);
  const gunluk: Rapor["gunluk"] = [];
  for (let i = a - 1; i >= 0; i--) {
    const d = new Date(Date.now() - (i + 1) * 864e5);
    const hs = d.getDay() === 0 || d.getDay() === 6 ? 1.25 : 1;
    const tik = Math.round((38 + rnd() * 22) * hs);
    const gos = Math.round(tik * (22 + rnd() * 8));
    const har = tik * (3.1 + rnd() * 1.4);
    const don = Math.round(tik * (0.012 + rnd() * 0.012) * 10) / 10;
    gunluk.push({ gun: gun(d), harcama: har, tiklama: tik, gosterim: gos, donusum: don, donusumDegeri: don * (1400 + rnd() * 900) });
  }
  const ozet = topla(gunluk);
  const pay = (p: number): Metrik => ({ harcama: ozet.harcama * p, tiklama: Math.round(ozet.tiklama * p), gosterim: Math.round(ozet.gosterim * p), donusum: Math.round(ozet.donusum * p * 10) / 10, donusumDegeri: ozet.donusumDegeri * p });
  const kamp = (id: string, ad: string, p: number, butce: number, kisit: boolean, durum = "ENABLED", d?: Partial<Metrik>): Kampanya => ({ id, ad, durum, tur: "SEARCH", butce, butceKaynak: `customers/0000000000/campaignBudgets/${id}`, butceKisitli: kisit, butcePaylasimli: false, ...pay(p), ...d });
  const kelime = (metin: string, es: string, kampanya: string, tik: number, don: number): Kelime => ({ metin, eslesme: es, kampanya, tiklama: tik, gosterim: tik * 24, harcama: tik * 3.6, donusum: don, donusumDegeri: don * 1800 });
  return {
    demo: true,
    aralik: a,
    para: "TRY",
    ozet,
    onceki: { ...pay(0.86), donusum: ozet.donusum * 0.78, donusumDegeri: ozet.donusumDegeri * 0.74 },
    gunluk,
    kampanyalar: [
      kamp("101", "Beyaz eşya · Konya", 0.42, 250, true),
      kamp("102", "Mobilya · Koltuk takımı", 0.31, 200, false),
      kamp("103", "Eşya alım · Spotçu", 0.19, 120, false),
      kamp("104", "Marka · Uğur Bey Spot", 0.08, 50, false),
      kamp("105", "Nakliye · Deneme", 0.0, 80, false, "PAUSED", { harcama: 0, tiklama: 0, gosterim: 0, donusum: 0, donusumDegeri: 0 }),
    ],
    kelimeler: [
      kelime("konya ikinci el beyaz eşya", "PHRASE", "Beyaz eşya · Konya", Math.round(ozet.tiklama * 0.16), 6),
      kelime("konya spot eşya", "EXACT", "Beyaz eşya · Konya", Math.round(ozet.tiklama * 0.11), 5),
      kelime("ikinci el koltuk takımı", "PHRASE", "Mobilya · Koltuk takımı", Math.round(ozet.tiklama * 0.13), 4),
      kelime("ikinci el eşya alan", "BROAD", "Eşya alım · Spotçu", Math.round(ozet.tiklama * 0.09), 3),
      kelime("uğur bey spot", "EXACT", "Marka · Uğur Bey Spot", Math.round(ozet.tiklama * 0.05), 4),
    ],
    terimler: [
      kelime("konya spotçu", "", "Eşya alım · Spotçu", 34, 4),
      kelime("ikinci el buzdolabı fiyatları konya", "", "Beyaz eşya · Konya", 29, 2),
      kelime("ücretsiz eşya", "", "Eşya alım · Spotçu", 18, 0),
      kelime("çamaşır makinesi tamiri", "", "Beyaz eşya · Konya", 12, 0),
      kelime("koltuk takımı sıfır", "", "Mobilya · Koltuk takımı", 10, 0),
    ],
    cihazlar: [
      { cihaz: "MOBILE", ...pay(0.74) },
      { cihaz: "DESKTOP", ...pay(0.21) },
      { cihaz: "TABLET", ...pay(0.05) },
    ],
    olusturuldu: Date.now(),
  };
}

// ───────────── ileri modüller için (ileri.ts, google-ayar.ts) ─────────────
/** Seçili reklam hesabı (yoksa 400) */
export async function seciliHesap(): Promise<NonNullable<AdsDurum["hesap"]>> {
  const { g } = await erisim();
  if (!g.hesap) throw new HttpError(400, "Reklam hesabı seçilmedi.");
  return g.hesap;
}
/** Seçili hesapta Google Ads REST isteği (yönetici hesabı altındaysa login-customer-id ile) */
export async function adsIstek<T>(yol: string, govde?: unknown, hesapsiz = false): Promise<T> {
  if (hesapsiz) return istek<T>(yol, govde);
  const h = await seciliHesap();
  return istek<T>(yol.replace("{cid}", h.id), govde, { login: h.mcc });
}
export const adsGaql = gaql;
export function adsOnbellekTemizle() {
  raporOnbellek.clear();
}
export const adsBagliMi = async () => {
  const g = ((await gizli().get()).data() ?? {}) as Gizli;
  return hazir() && !!g.refreshToken && !!g.hesap;
};
