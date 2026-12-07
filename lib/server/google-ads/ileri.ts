import "server-only";
// Admin › Google Ads ileri işlemler: derin rapor (ısı haritası, gruplar, reklamlar, kalite puanı, gösterim payı, konumlar,
// dönüşümler), negatif kelime, kelime durdur/aç, konum arama, anahtar kelime fikirleri, kampanya oluşturma (önce doğrula,
// DURAKLATILMIŞ açılır) ve dönüşüm izleme kontrolü (sitenin gönderdiği etiketler ↔ hesaptaki dönüşüm işlemleri).
// Not: site etiketleri NEXT_PUBLIC_GOOGLE_ADS_* ortam değişkenlerinden gelir (lib/analytics.ts); panel bunları DEĞİŞTİRMEZ,
// eksik işlemleri oluşturup App Hosting'e eklenecek değeri gösterir.
import { SITE_URL } from "@/lib/site-url";
import { HttpError } from "@/lib/server/admin-guard";
import { adsBagliMi, adsGaql, adsIstek, adsOnbellekTemizle, seciliHesap } from "./server";
import type { Metrik } from "@/lib/google-ads/model";
import { taslakHatalari, type Detay, type DonusumIslemi, type KampanyaTaslak, type KelimeDetay, type Pay, type SiteDonusum } from "@/lib/google-ads/ileri-model";

type Satir = Record<string, Record<string, unknown> | undefined> & { metrics?: Record<string, unknown> };
const n = (v: unknown) => Number(v ?? 0) || 0;
const m = (x: { metrics?: Record<string, unknown> }): Metrik => ({
  harcama: n(x.metrics?.costMicros) / 1e6,
  tiklama: n(x.metrics?.clicks),
  gosterim: n(x.metrics?.impressions),
  donusum: n(x.metrics?.conversions),
  donusumDegeri: n(x.metrics?.conversionsValue),
});
const METRIK = "metrics.cost_micros, metrics.clicks, metrics.impressions, metrics.conversions, metrics.conversions_value";
const gun = (d: Date) => d.toISOString().slice(0, 10);
const GUN_SIRA = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
const pay = (v: unknown) => (v == null || v === "" ? null : Number(v));
const kac = (s: string) => s.replace(/'/g, "\\'");

const detayOnbellek = new Map<string, { t: number; d: Detay }>();

// ───────────── derin rapor ─────────────
export async function detay(aralik: number): Promise<Detay> {
  const a = [7, 14, 30, 90].includes(aralik) ? aralik : 30;
  if (!(await adsBagliMi())) return ornekDetay(a);
  const h = await seciliHesap();
  const key = `${h.id}:${a}`;
  const c = detayOnbellek.get(key);
  if (c && Date.now() - c.t < 10 * 60_000) return c.d;
  const bit = new Date(Date.now() - 864e5);
  const bas = new Date(bit.getTime() - (a - 1) * 864e5);
  const ara = `segments.date BETWEEN '${gun(bas)}' AND '${gun(bit)}'`;
  const eksik: string[] = [];
  const guvenli = async (ad: string, q: string): Promise<Satir[]> => {
    try {
      return await adsGaql<Satir>(q);
    } catch (e) {
      eksik.push(`${ad}: ${e instanceof Error ? e.message : "alınamadı"}`);
      return [];
    }
  };
  const [isi, gruplar, reklamlar, kelimeler, terimler, paylar, konumlar, donusumler, donSayi] = await Promise.all([
    guvenli("Saat/gün", `SELECT segments.day_of_week, segments.hour, ${METRIK} FROM campaign WHERE ${ara}`),
    guvenli("Reklam grupları", `SELECT ad_group.id, ad_group.name, ad_group.status, campaign.name, ${METRIK} FROM ad_group WHERE ad_group.status != 'REMOVED' AND ${ara} ORDER BY metrics.cost_micros DESC LIMIT 60`),
    guvenli(
      "Reklamlar",
      `SELECT ad_group_ad.ad.id, ad_group_ad.ad.final_urls, ad_group_ad.ad.responsive_search_ad.headlines, ad_group_ad.ad.responsive_search_ad.descriptions, ad_group_ad.ad_strength, ad_group_ad.policy_summary.approval_status, ad_group_ad.status, ad_group.name, campaign.name, ${METRIK} FROM ad_group_ad WHERE ad_group_ad.status != 'REMOVED' AND ${ara} ORDER BY metrics.impressions DESC LIMIT 40`,
    ),
    guvenli(
      "Anahtar kelimeler",
      `SELECT ad_group_criterion.resource_name, ad_group_criterion.keyword.text, ad_group_criterion.keyword.match_type, ad_group_criterion.status, ad_group_criterion.quality_info.quality_score, ad_group_criterion.quality_info.search_predicted_ctr, ad_group_criterion.quality_info.creative_quality_score, ad_group_criterion.quality_info.post_click_quality_score, ad_group.name, campaign.name, ${METRIK} FROM keyword_view WHERE ad_group_criterion.status != 'REMOVED' AND ${ara} ORDER BY metrics.cost_micros DESC LIMIT 150`,
    ),
    guvenli("Arama terimleri", `SELECT search_term_view.search_term, search_term_view.status, campaign.id, campaign.name, ad_group.name, ${METRIK} FROM search_term_view WHERE ${ara} ORDER BY metrics.impressions DESC LIMIT 200`),
    guvenli(
      "Gösterim payı",
      `SELECT campaign.id, campaign.name, metrics.search_impression_share, metrics.search_top_impression_share, metrics.search_budget_lost_impression_share, metrics.search_rank_lost_impression_share FROM campaign WHERE campaign.status = 'ENABLED' AND campaign.advertising_channel_type = 'SEARCH' AND ${ara}`,
    ),
    guvenli("Konumlar", `SELECT segments.geo_target_city, ${METRIK} FROM geographic_view WHERE ${ara} ORDER BY metrics.clicks DESC LIMIT 40`),
    guvenli("Dönüşümler", `SELECT conversion_action.id, conversion_action.name, conversion_action.status, conversion_action.type, conversion_action.category, conversion_action.tag_snippets FROM conversion_action WHERE conversion_action.status != 'REMOVED'`),
    guvenli("Dönüşüm sayıları", `SELECT segments.conversion_action, metrics.all_conversions FROM customer WHERE ${ara}`),
  ]);

  // konum adları (geoTargetConstants/1012782 → "Selçuklu")
  const sehirMap = new Map<string, Metrik>();
  for (const s of konumlar) {
    const rn = String(s.segments?.geoTargetCity ?? "");
    if (!rn) continue;
    const o = sehirMap.get(rn);
    const x = m(s);
    sehirMap.set(rn, o ? { harcama: o.harcama + x.harcama, tiklama: o.tiklama + x.tiklama, gosterim: o.gosterim + x.gosterim, donusum: o.donusum + x.donusum, donusumDegeri: o.donusumDegeri + x.donusumDegeri } : x);
  }
  const adlar = new Map<string, string>();
  if (sehirMap.size) {
    const liste = [...sehirMap.keys()].slice(0, 40).map((r) => `'${kac(r)}'`).join(", ");
    for (const s of await guvenli("Konum adları", `SELECT geo_target_constant.resource_name, geo_target_constant.name FROM geo_target_constant WHERE geo_target_constant.resource_name IN (${liste})`))
      adlar.set(String(s.geoTargetConstant?.resourceName), String(s.geoTargetConstant?.name ?? ""));
  }

  const sayiMap = new Map<string, number>();
  for (const s of donSayi) {
    const rn = String(s.segments?.conversionAction ?? "");
    sayiMap.set(rn, (sayiMap.get(rn) ?? 0) + n(s.metrics?.allConversions));
  }

  const isiMap = new Map<string, Metrik & { gun: number; saat: number }>();
  for (const s of isi) {
    const g = GUN_SIRA.indexOf(String(s.segments?.dayOfWeek));
    const sa = n(s.segments?.hour);
    if (g < 0) continue;
    const k = `${g}:${sa}`;
    const o = isiMap.get(k);
    const x = m(s);
    isiMap.set(k, o ? { ...o, harcama: o.harcama + x.harcama, tiklama: o.tiklama + x.tiklama, gosterim: o.gosterim + x.gosterim, donusum: o.donusum + x.donusum, donusumDegeri: o.donusumDegeri + x.donusumDegeri } : { gun: g, saat: sa, ...x });
  }

  const d: Detay = {
    demo: false,
    aralik: a,
    isi: [...isiMap.values()],
    gruplar: gruplar.map((s) => ({ id: String(s.adGroup?.id ?? ""), ad: String(s.adGroup?.name ?? ""), kampanya: String(s.campaign?.name ?? ""), durum: String(s.adGroup?.status ?? ""), ...m(s) })),
    reklamlar: reklamlar.map((s) => {
      const ad = (s.adGroupAd?.ad ?? {}) as { id?: string; finalUrls?: string[]; responsiveSearchAd?: { headlines?: { text?: string }[]; descriptions?: { text?: string }[] } };
      return {
        id: String(ad.id ?? ""),
        grup: String(s.adGroup?.name ?? ""),
        kampanya: String(s.campaign?.name ?? ""),
        durum: String(s.adGroupAd?.status ?? ""),
        basliklar: (ad.responsiveSearchAd?.headlines ?? []).map((x) => x.text ?? "").filter(Boolean),
        aciklamalar: (ad.responsiveSearchAd?.descriptions ?? []).map((x) => x.text ?? "").filter(Boolean),
        url: ad.finalUrls?.[0] ?? "",
        guc: String(s.adGroupAd?.adStrength ?? "UNKNOWN"),
        onay: String((s.adGroupAd?.policySummary as { approvalStatus?: string } | undefined)?.approvalStatus ?? "UNKNOWN"),
        ...m(s),
      };
    }),
    kelimeler: kelimeler.map((s): KelimeDetay => {
      const c = (s.adGroupCriterion ?? {}) as { resourceName?: string; status?: string; keyword?: { text?: string; matchType?: string }; qualityInfo?: { qualityScore?: number; searchPredictedCtr?: string; creativeQualityScore?: string; postClickQualityScore?: string } };
      return {
        rn: c.resourceName ?? "",
        metin: c.keyword?.text ?? "",
        eslesme: c.keyword?.matchType ?? "",
        kampanya: String(s.campaign?.name ?? ""),
        grup: String(s.adGroup?.name ?? ""),
        durum: c.status ?? "",
        kalite: c.qualityInfo?.qualityScore ? Number(c.qualityInfo.qualityScore) : null,
        beklenenTo: c.qualityInfo?.searchPredictedCtr ?? "",
        reklamAlaka: c.qualityInfo?.creativeQualityScore ?? "",
        sayfaDeneyimi: c.qualityInfo?.postClickQualityScore ?? "",
        ...m(s),
      };
    }),
    terimler: terimler.map((s) => ({ metin: String(s.searchTermView?.searchTerm ?? ""), durum: String(s.searchTermView?.status ?? "NONE"), kampanya: String(s.campaign?.name ?? ""), kampanyaId: String(s.campaign?.id ?? ""), grup: String(s.adGroup?.name ?? ""), ...m(s) })),
    paylar: paylar.map(
      (s): Pay => ({
        id: String(s.campaign?.id ?? ""),
        kampanya: String(s.campaign?.name ?? ""),
        pay: pay(s.metrics?.searchImpressionShare),
        ustPay: pay(s.metrics?.searchTopImpressionShare),
        butceKayip: pay(s.metrics?.searchBudgetLostImpressionShare),
        siraKayip: pay(s.metrics?.searchRankLostImpressionShare),
      }),
    ),
    konumlar: [...sehirMap].map(([rn, x]) => ({ ad: adlar.get(rn) || rn.replace("geoTargetConstants/", "Konum "), ...x })).sort((x, y) => y.tiklama - x.tiklama),
    donusumler: donusumler.map((s): DonusumIslemi => {
      const c = (s.conversionAction ?? {}) as { id?: string; name?: string; status?: string; type?: string; category?: string; tagSnippets?: { eventSnippet?: string }[] };
      return {
        id: String(c.id ?? ""),
        ad: c.name ?? "",
        durum: c.status ?? "",
        tur: c.type ?? "",
        kategori: c.category ?? "",
        sendTo: sendToBul(c.tagSnippets),
        sayi: sayiMap.get(`customers/${h.id}/conversionActions/${c.id}`) ?? 0,
      };
    }),
    site: siteDonusumleri(),
    eksik,
    olusturuldu: Date.now(),
  };
  detayOnbellek.set(key, { t: Date.now(), d });
  return d;
}

function sendToBul(sn?: { eventSnippet?: string }[]): string | null {
  for (const s of sn ?? []) {
    const x = s.eventSnippet?.match(/AW-\d+\/[\w-]+/);
    if (x) return x[0];
  }
  return null;
}

const temizle = () => {
  detayOnbellek.clear();
  adsOnbellekTemizle();
};

// ───────────── kelime / terim işlemleri ─────────────
export async function negatifEkle(kampanyaId: string, metin: string, eslesme: string) {
  const id = kampanyaId.replace(/\D/g, "");
  const t = metin.trim().slice(0, 80);
  if (!id || !t) throw new HttpError(400, "Kampanya ve kelime gerekli.");
  const es = ["EXACT", "PHRASE", "BROAD"].includes(eslesme) ? eslesme : "PHRASE";
  const h = await seciliHesap();
  await adsIstek(`customers/{cid}/campaignCriteria:mutate`, { operations: [{ create: { campaign: `customers/${h.id}/campaigns/${id}`, negative: true, keyword: { text: t, matchType: es } } }] });
  temizle();
}

export async function kelimeDurum(rn: string, durum: "ENABLED" | "PAUSED") {
  const h = await seciliHesap();
  if (!new RegExp(`^customers/${h.id}/adGroupCriteria/\\d+~\\d+$`).test(rn)) throw new HttpError(400, "Anahtar kelime kaynağı geçersiz.");
  await adsIstek(`customers/{cid}/adGroupCriteria:mutate`, { operations: [{ update: { resourceName: rn, status: durum }, updateMask: "status" }] });
  temizle();
}

/** il/ilçe/ülke arama (kampanya hedefleme için) */
export async function konumAra(q: string) {
  const s = q.trim().slice(0, 60);
  if (s.length < 2) return [];
  const r = await adsIstek<{ geoTargetConstantSuggestions?: { reach?: string; geoTargetConstant?: { resourceName?: string; name?: string; canonicalName?: string; targetType?: string; status?: string } }[] }>(
    "geoTargetConstants:suggest",
    { locale: "tr", countryCode: "TR", locationNames: { names: [s] } },
    true,
  );
  return (r.geoTargetConstantSuggestions ?? [])
    .map((x) => x.geoTargetConstant)
    .filter((x): x is NonNullable<typeof x> => !!x?.resourceName && x.status !== "REMOVAL_PLANNED")
    .slice(0, 10)
    .map((x) => ({ rn: x.resourceName!, ad: x.canonicalName || x.name || "", tur: x.targetType ?? "" }));
}

/** Anahtar kelime fikirleri + aylık arama hacmi (Keyword Planner) */
export async function kelimeFikirleri(tohumlar: string[], url?: string) {
  const kel = tohumlar.map((t) => t.trim()).filter(Boolean).slice(0, 10);
  const site = SITE_URL.replace(/\/$/, "");
  const u = url && url.startsWith(site) ? url : undefined;
  if (!kel.length && !u) throw new HttpError(400, "En az bir tohum kelime yaz.");
  const govde: Record<string, unknown> = { language: "languageConstants/1037", geoTargetConstants: ["geoTargetConstants/2792"], includeAdultKeywords: false, keywordPlanNetwork: "GOOGLE_SEARCH" };
  if (kel.length && u) govde.keywordAndUrlSeed = { keywords: kel, url: u };
  else if (kel.length) govde.keywordSeed = { keywords: kel };
  else govde.urlSeed = { url: u };
  const r = await adsIstek<{ results?: { text?: string; keywordIdeaMetrics?: { avgMonthlySearches?: string; competition?: string; lowTopOfPageBidMicros?: string; highTopOfPageBidMicros?: string } }[] }>(`customers/{cid}:generateKeywordIdeas`, govde);
  return (r.results ?? [])
    .map((x) => ({
      metin: x.text ?? "",
      aylik: n(x.keywordIdeaMetrics?.avgMonthlySearches),
      rekabet: x.keywordIdeaMetrics?.competition ?? "",
      tbmAlt: n(x.keywordIdeaMetrics?.lowTopOfPageBidMicros) / 1e6,
      tbmUst: n(x.keywordIdeaMetrics?.highTopOfPageBidMicros) / 1e6,
    }))
    .filter((x) => x.metin)
    .sort((a, b) => b.aylik - a.aylik)
    .slice(0, 60);
}

/** Açılış sayfası önerileri: sitenin kendi site haritası (ürün ve rehber sayfaları hariç, kısa liste) */
export async function acilisSayfalari(): Promise<string[]> {
  const site = SITE_URL.replace(/\/$/, "");
  try {
    const x = await fetch(`${site}/sitemap.xml`, { next: { revalidate: 3600 } }).then((r) => r.text());
    const l = [...x.matchAll(/<loc>([^<]+)<\/loc>/g)].map((k) => k[1]!.trim()).filter((u) => u.startsWith(site) && !/\/urunler\/|gizlilik|kvkk|cerez|kullanim-kosullari/.test(u));
    return [...new Set(l)].slice(0, 200);
  } catch {
    return [`${site}/`, `${site}/konya-spot`, `${site}/esyani-sat`, `${site}/urunler`, `${site}/nakliye`];
  }
}

// ───────────── kampanya oluşturma ─────────────
const DK: Record<number, string> = { 0: "ZERO", 15: "FIFTEEN", 30: "THIRTY", 45: "FORTY_FIVE" };
const sutHm = (h: number) => {
  const top = Math.round(h * 4) * 15;
  return { saat: Math.floor(top / 60), dk: DK[top % 60] ?? "ZERO" };
};

/** İstemciden gelen taslağı güvenli biçime getirir (eksik/bozuk alan → boş) */
function taslakTemizle(x: unknown): KampanyaTaslak {
  const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  const str = (v: unknown, max = 200) => (typeof v === "string" ? v : "").slice(0, max);
  const dizi = (v: unknown) => (Array.isArray(v) ? v : []);
  const h = (o.hedef ?? {}) as Record<string, unknown>;
  return {
    ad: str(o.ad, 120),
    butce: Number(o.butce) || 0,
    teklif: o.teklif === "donusum" ? "donusum" : "tiklama",
    hedef: h.tur === "konumlar" ? { tur: "konumlar", konumlar: dizi(h.konumlar).map((k) => ({ rn: str((k as Record<string, unknown>)?.rn, 60), ad: str((k as Record<string, unknown>)?.ad, 120) })) } : { tur: "yaricap", km: Number(h.km) || 0 },
    saatler: o.saatler === true,
    kelimeler: dizi(o.kelimeler).map((k) => {
      const e = (k as Record<string, unknown>)?.eslesme;
      return { metin: str((k as Record<string, unknown>)?.metin, 100), eslesme: e === "EXACT" || e === "BROAD" ? e : "PHRASE" };
    }),
    negatifler: dizi(o.negatifler).map((v) => str(v, 100)),
    url: str(o.url, 500),
    yol1: str(o.yol1, 30),
    yol2: str(o.yol2, 30),
    basliklar: dizi(o.basliklar).map((v) => str(v, 60)),
    aciklamalar: dizi(o.aciklamalar).map((v) => str(v, 120)),
  };
}

export async function kampanyaOlustur(ham: unknown, dogrula: boolean): Promise<{ dogrulandi: boolean; kampanya?: string; uyarilar: string[] }> {
  const t = taslakTemizle(ham);
  const hata = taslakHatalari(t, SITE_URL);
  if (hata.length) throw new HttpError(400, hata.join(" "));
  const h = await seciliHesap();
  const c = `customers/${h.id}`;
  const butce = `${c}/campaignBudgets/-1`;
  const kamp = `${c}/campaigns/-2`;
  const grup = `${c}/adGroups/-3`;
  const uyarilar: string[] = [];
  const ops: Record<string, unknown>[] = [
    { campaignBudgetOperation: { create: { resourceName: butce, name: `${t.ad.trim()} · bütçe ${new Date().toISOString().slice(0, 16)}`, amountMicros: String(Math.round(t.butce * 100) * 10_000), deliveryMethod: "STANDARD", explicitlyShared: false } } },
    {
      campaignOperation: {
        create: {
          resourceName: kamp,
          name: t.ad.trim().slice(0, 120),
          // güvenlik: her zaman DURAKLATILMIŞ açılır; panelden bakıp yayına alınır
          status: "PAUSED",
          advertisingChannelType: "SEARCH",
          campaignBudget: butce,
          networkSettings: { targetGoogleSearch: true, targetSearchNetwork: false, targetContentNetwork: false, targetPartnerSearchNetwork: false },
          geoTargetTypeSetting: { positiveGeoTargetType: "PRESENCE", negativeGeoTargetType: "PRESENCE" },
          containsEuPoliticalAdvertising: "DOES_NOT_CONTAIN_EU_POLITICAL_ADVERTISING",
          ...(t.teklif === "donusum" ? { maximizeConversions: {} } : { targetSpend: {} }),
        },
      },
    },
    { campaignCriterionOperation: { create: { campaign: kamp, language: { languageConstant: "languageConstants/1037" } } } },
  ];
  if (t.hedef.tur === "yaricap") {
    const geo = MAGAZA.geo;
    if (!geo) throw new HttpError(400, "Mağaza konumu (NEXT_PUBLIC_BUSINESS_LATITUDE/LONGITUDE) geçersiz; konum seçerek hedefle.");
    ops.push({ campaignCriterionOperation: { create: { campaign: kamp, proximity: { geoPoint: { latitudeInMicroDegrees: Math.round(geo.lat * 1e6), longitudeInMicroDegrees: Math.round(geo.lng * 1e6) }, radius: Math.round(t.hedef.km), radiusUnits: "KILOMETERS" } } } });
  } else {
    for (const k of t.hedef.konumlar.slice(0, 20)) {
      if (!/^geoTargetConstants\/\d+$/.test(k.rn)) continue;
      ops.push({ campaignCriterionOperation: { create: { campaign: kamp, location: { geoTargetConstant: k.rn } } } });
    }
  }
  if (t.saatler) {
    const sch = MAGAZA.saatler;
    if (!sch) uyarilar.push("Mağaza saatleri tanımlı değil; reklamlar tüm gün gösterilecek.");
    else
      for (const [g, [ac, kp]] of Object.entries(sch)) {
        const gi = Number(g);
        const gunAd = GUN_SIRA[(gi + 6) % 7]!; // 0 = Pazar → SUNDAY
        const a1 = sutHm(ac);
        const a2 = sutHm(kp <= ac ? 24 : kp);
        ops.push({ campaignCriterionOperation: { create: { campaign: kamp, adSchedule: { dayOfWeek: gunAd, startHour: a1.saat, startMinute: a1.dk, endHour: a2.saat, endMinute: a2.saat === 24 ? "ZERO" : a2.dk } } } });
      }
  }
  for (const neg of [...new Set(t.negatifler.map((x) => x.trim().toLocaleLowerCase("tr")).filter(Boolean))].slice(0, 50))
    ops.push({ campaignCriterionOperation: { create: { campaign: kamp, negative: true, keyword: { text: neg.slice(0, 80), matchType: "PHRASE" } } } });
  ops.push({ adGroupOperation: { create: { resourceName: grup, name: `${t.ad.trim().slice(0, 100)} · grup 1`, campaign: kamp, status: "ENABLED", type: "SEARCH_STANDARD" } } });
  const goruldu = new Set<string>();
  for (const k of t.kelimeler) {
    const metin = k.metin.trim().toLocaleLowerCase("tr");
    const anahtar = `${metin}|${k.eslesme}`;
    if (!metin || goruldu.has(anahtar)) continue;
    goruldu.add(anahtar);
    ops.push({ adGroupCriterionOperation: { create: { adGroup: grup, status: "ENABLED", keyword: { text: metin, matchType: k.eslesme } } } });
  }
  ops.push({
    adGroupAdOperation: {
      create: {
        adGroup: grup,
        status: "ENABLED",
        ad: {
          finalUrls: [t.url],
          responsiveSearchAd: {
            headlines: t.basliklar.map((x) => x.trim()).filter(Boolean).map((text) => ({ text })),
            descriptions: t.aciklamalar.map((x) => x.trim()).filter(Boolean).map((text) => ({ text })),
            ...(t.yol1 ? { path1: t.yol1.trim() } : {}),
            ...(t.yol2 ? { path2: t.yol2.trim() } : {}),
          },
        },
      },
    },
  });
  const r = await adsIstek<{ mutateOperationResponses?: { campaignResult?: { resourceName?: string } }[] }>(`customers/{cid}/googleAds:mutate`, { mutateOperations: ops, validateOnly: dogrula, partialFailure: false });
  if (dogrula) return { dogrulandi: true, uyarilar };
  temizle();
  const rn = r.mutateOperationResponses?.find((x) => x.campaignResult?.resourceName)?.campaignResult?.resourceName ?? "";
  return { dogrulandi: true, kampanya: rn.split("/").pop(), uyarilar };
}

// ───────────── mağaza bilgisi (app/layout.tsx'teki yerel işletme şemasıyla aynı kaynak) ─────────────
const GUN_KISA: Record<string, number> = { Su: 0, Mo: 1, Tu: 2, We: 3, Th: 4, Fr: 5, Sa: 6 };
/** "Mo-Sa 08:00-19:00" (virgülle birden çok grup) → { 1: [8, 19], … } (0 = Pazar) */
function saatleriCoz(metin: string): Record<number, [number, number]> | undefined {
  const out: Record<number, [number, number]> = {};
  for (const parca of metin.split(",").map((x) => x.trim()).filter(Boolean)) {
    const m = parca.match(/^([A-Z][a-z])(?:-([A-Z][a-z]))?\s+(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/);
    if (!m) continue;
    const bas = GUN_KISA[m[1]!];
    const bit = GUN_KISA[m[2] ?? m[1]!];
    if (bas == null || bit == null) continue;
    const ac = Number(m[3]) + Number(m[4]) / 60;
    const kp = Number(m[5]) + Number(m[6]) / 60;
    for (let g = bas; ; g = (g + 1) % 7) {
      out[g] = [ac, kp];
      if (g === bit) break;
    }
  }
  return Object.keys(out).length ? out : undefined;
}
const MAGAZA = (() => {
  const lat = Number(process.env.NEXT_PUBLIC_BUSINESS_LATITUDE?.trim() || "37.875538");
  const lng = Number(process.env.NEXT_PUBLIC_BUSINESS_LONGITUDE?.trim() || "32.525627");
  return {
    geo: Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null,
    saatler: saatleriCoz(process.env.NEXT_PUBLIC_BUSINESS_OPENING_HOURS?.trim() || "Mo-Sa 08:00-19:00"),
  };
})();

// ───────────── dönüşüm izleme ─────────────
// lib/analytics.ts ile aynı ortam değişkenleri ve varsayılanlar (orayı değiştirirsen burayı da güncelle).
const SITE_DONUSUMLERI = [
  { olay: "phone", ad: "Telefon tıklaması", env: "NEXT_PUBLIC_GOOGLE_ADS_PHONE_LABEL", varsayilan: "LZG9CObHu6MdEPuxwqxE", kategori: "CONTACT", deger: 1 },
  { olay: "whatsapp", ad: "WhatsApp tıklaması", env: "NEXT_PUBLIC_GOOGLE_ADS_WHATSAPP_LABEL", varsayilan: "CodpCOjYtKMdEPuxwqxE", kategori: "CONTACT", deger: 1 },
  { olay: "quick_quote", ad: "Hızlı teklif formu", env: "NEXT_PUBLIC_GOOGLE_ADS_QUICK_QUOTE_LABEL", varsayilan: "", kategori: "SUBMIT_LEAD_FORM", deger: 1 },
  { olay: "contact", ad: "İletişim formu", env: "NEXT_PUBLIC_GOOGLE_ADS_CONTACT_LABEL", varsayilan: "", kategori: "CONTACT", deger: 1 },
  { olay: "sell_request", ad: "Eşyanı sat talebi", env: "NEXT_PUBLIC_GOOGLE_ADS_SELL_REQUEST_LABEL", varsayilan: "", kategori: "SUBMIT_LEAD_FORM", deger: 1 },
  { olay: "moving_request", ad: "Nakliye talebi", env: "NEXT_PUBLIC_GOOGLE_ADS_MOVING_LABEL", varsayilan: "", kategori: "SUBMIT_LEAD_FORM", deger: 1 },
] as const;
const ADS_ON_EK = "Uğur Bey Spot · ";

/** Sitenin gerçekten gönderdiği Google Ads dönüşüm etiketleri (ortam değişkenleri + lib/analytics.ts varsayılanları) */
function siteDonusumleri(): { aw: string | null; donusumler: SiteDonusum[] } {
  const aw = process.env.NEXT_PUBLIC_GOOGLE_ADS_ID?.trim().toUpperCase() || null;
  const hizli = process.env.NEXT_PUBLIC_GOOGLE_ADS_QUICK_QUOTE_LABEL?.trim() || null;
  return {
    aw: aw && /^AW-\d+$/.test(aw) ? aw : null,
    donusumler: SITE_DONUSUMLERI.map((d) => {
      const kendi = process.env[d.env]?.trim() || d.varsayilan || null;
      // nakliye talebi ayrı etiket yoksa hızlı teklif etiketiyle gönderilir (lib/analytics.ts)
      const etiket = kendi ?? (d.olay === "moving_request" ? hizli : null);
      return { olay: d.olay, ad: d.ad, env: d.env, etiket, ortak: !kendi && !!etiket };
    }),
  };
}

/**
 * Sitede etiketi olmayan olaylar için hesapta "Uğur Bey Spot · …" dönüşüm işlemlerini oluşturur (zaten varsa dokunmaz)
 * ve etiketlerini döndürür. Siteye YAZMAZ: etiketler App Hosting ortam değişkeni olarak eklenip site yeniden yayınlanmalı.
 */
export async function donusumKur(): Promise<{ olusturulan: string[]; aw: string; etiketler: Record<string, string> }> {
  const site = siteDonusumleri();
  const hedef = SITE_DONUSUMLERI.filter((d) => !site.donusumler.find((x) => x.olay === d.olay)?.etiket || site.donusumler.find((x) => x.olay === d.olay)?.ortak);
  if (!hedef.length) throw new HttpError(400, "Sitenin tüm olaylarının etiketi zaten tanımlı; oluşturulacak dönüşüm yok.");
  const var_ = await adsGaql<Satir>(`SELECT conversion_action.resource_name, conversion_action.name, conversion_action.tag_snippets FROM conversion_action WHERE conversion_action.status = 'ENABLED'`);
  const adla = new Map(var_.map((s) => [String(s.conversionAction?.name ?? ""), s]));
  const olusturulan: string[] = [];
  const eksik = hedef.filter((d) => !adla.has(ADS_ON_EK + d.ad));
  if (eksik.length) {
    await adsIstek(`customers/{cid}/conversionActions:mutate`, {
      operations: eksik.map((d) => ({
        create: {
          name: ADS_ON_EK + d.ad,
          type: "WEBPAGE",
          category: d.kategori,
          status: "ENABLED",
          countingType: "ONE_PER_CLICK",
          clickThroughLookbackWindowDays: 30,
          valueSettings: { defaultValue: d.deger, defaultCurrencyCode: "TRY", alwaysUseDefaultValue: true },
        },
      })),
    });
    olusturulan.push(...eksik.map((d) => ADS_ON_EK + d.ad));
  }
  const son = await adsGaql<Satir>(`SELECT conversion_action.name, conversion_action.tag_snippets FROM conversion_action WHERE conversion_action.status = 'ENABLED'`);
  const etiketler: Record<string, string> = {};
  let aw = "";
  for (const d of hedef) {
    const s = son.find((x) => x.conversionAction?.name === ADS_ON_EK + d.ad);
    const st = sendToBul((s?.conversionAction as { tagSnippets?: { eventSnippet?: string }[] } | undefined)?.tagSnippets);
    if (!st) continue;
    const [id, etiket] = st.split("/") as [string, string];
    aw = id;
    etiketler[d.env] = etiket;
  }
  if (!aw) throw new HttpError(400, `Dönüşüm işlemleri ${olusturulan.length ? "oluşturuldu ama" : "var ama"} etiket kodu alınamadı; birkaç dakika sonra tekrar dene.`);
  temizle();
  return { olusturulan, aw, etiketler };
}

// ───────────── örnek (bağlı değilken) ─────────────
function ornekDetay(a: number): Detay {
  const r = (i: number) => (Math.sin(i * 12.9898) * 43758.5453) % 1;
  const isi = [];
  for (let g = 0; g < 7; g++)
    for (let s = 0; s < 24; s++) {
      const yog = s < 8 ? 0.05 : s < 12 ? 0.6 : s < 18 ? 1 : s < 22 ? 0.8 : 0.2;
      const t = Math.round(Math.abs(r(g * 24 + s)) * 6 * yog * (g === 6 ? 0.6 : 1));
      isi.push({ gun: g, saat: s, tiklama: t, harcama: t * 3.7, gosterim: t * 26, donusum: t > 4 ? 1 : 0, donusumDegeri: 0 });
    }
  const mt = (t: number, d = 0) => ({ tiklama: t, harcama: t * 3.9, gosterim: t * 24, donusum: d, donusumDegeri: d * 1500 });
  return {
    demo: true,
    aralik: a,
    isi,
    gruplar: [
      { id: "1", ad: "Buzdolabı", kampanya: "Beyaz eşya · Arama", durum: "ENABLED", ...mt(420, 9) },
      { id: "2", ad: "Çamaşır makinesi", kampanya: "Beyaz eşya · Arama", durum: "ENABLED", ...mt(310, 6) },
      { id: "3", ad: "Eşya alım", kampanya: "Spotçu · Arama", durum: "ENABLED", ...mt(260, 11) },
    ],
    reklamlar: [
      { id: "1", grup: "Buzdolabı", kampanya: "Beyaz eşya · Arama", durum: "ENABLED", basliklar: ["Konya İkinci El Buzdolabı", "Temiz, Test Edilmiş Ürünler", "Uğur Bey Spot Karatay"], aciklamalar: ["Her ürün test edilir, uygun fiyatla satılır. Konya içi teslimat."], url: "https://ugurbeyspot.com/kategori/buzdolabi", guc: "GOOD", onay: "APPROVED", ...mt(420, 9) },
      { id: "2", grup: "Eşya alım", kampanya: "Spotçu · Arama", durum: "ENABLED", basliklar: ["Konya İkinci El Eşya Alan", "Aynı Gün Teklif"], aciklamalar: ["Fotoğraf gönderin, aynı gün fiyat verelim."], url: "https://ugurbeyspot.com/esyani-sat", guc: "POOR", onay: "APPROVED_LIMITED", ...mt(260, 11) },
    ],
    kelimeler: [
      { rn: "", metin: "konya ikinci el buzdolabı", eslesme: "PHRASE", kampanya: "Beyaz eşya · Arama", grup: "Buzdolabı", durum: "ENABLED", kalite: 8, beklenenTo: "ABOVE_AVERAGE", reklamAlaka: "AVERAGE", sayfaDeneyimi: "ABOVE_AVERAGE", ...mt(210, 5) },
      { rn: "", metin: "konya spotçu", eslesme: "BROAD", kampanya: "Spotçu · Arama", grup: "Eşya alım", durum: "ENABLED", kalite: 4, beklenenTo: "BELOW_AVERAGE", reklamAlaka: "AVERAGE", sayfaDeneyimi: "AVERAGE", ...mt(190, 2) },
      { rn: "", metin: "ikinci el çamaşır makinesi", eslesme: "EXACT", kampanya: "Beyaz eşya · Arama", grup: "Çamaşır makinesi", durum: "ENABLED", kalite: 7, beklenenTo: "AVERAGE", reklamAlaka: "ABOVE_AVERAGE", sayfaDeneyimi: "AVERAGE", ...mt(150, 4) },
    ],
    terimler: [
      { metin: "buzdolabı tamiri", durum: "NONE", kampanya: "Beyaz eşya · Arama", kampanyaId: "1", grup: "Buzdolabı", ...mt(14) },
      { metin: "konya spot eşya", durum: "NONE", kampanya: "Spotçu · Arama", kampanyaId: "2", grup: "Eşya alım", ...mt(48, 6) },
      { metin: "ücretsiz eşya", durum: "NONE", kampanya: "Spotçu · Arama", kampanyaId: "2", grup: "Eşya alım", ...mt(11) },
    ],
    paylar: [
      { id: "1", kampanya: "Beyaz eşya · Arama", pay: 0.42, ustPay: 0.31, butceKayip: 0.38, siraKayip: 0.2 },
      { id: "2", kampanya: "Spotçu · Arama", pay: 0.66, ustPay: 0.5, butceKayip: 0.05, siraKayip: 0.29 },
    ],
    konumlar: [
      { ad: "Selçuklu", ...mt(380, 12) },
      { ad: "Karatay", ...mt(240, 6) },
      { ad: "Meram", ...mt(190, 4) },
      { ad: "Ereğli", ...mt(70, 1) },
    ],
    donusumler: [],
    site: siteDonusumleri(),
    eksik: [],
    olusturuldu: Date.now(),
  };
}
