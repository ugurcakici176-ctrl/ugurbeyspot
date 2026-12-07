// Admin › Google Ads ileri bölümleri için SAF tipler (sunucu + istemci): derin rapor, kampanya sihirbazı, Analytics, Search Console.
import type { Metrik } from "./model";

// ───────────── derin Google Ads raporu ─────────────
/** saat × gün ısı haritası hücresi. gun: 0 = Pazartesi … 6 = Pazar */
export type IsiHucre = Metrik & { gun: number; saat: number };
export type ReklamGrubu = Metrik & { id: string; ad: string; kampanya: string; durum: string };
export type Reklam = Metrik & { id: string; grup: string; kampanya: string; durum: string; basliklar: string[]; aciklamalar: string[]; url: string; guc: string; onay: string };
export type KelimeDetay = Metrik & {
  rn: string;
  metin: string;
  eslesme: string;
  kampanya: string;
  grup: string;
  durum: string;
  /** 1–10 (Google henüz hesaplamadıysa null) */
  kalite: number | null;
  beklenenTo: string;
  reklamAlaka: string;
  sayfaDeneyimi: string;
};
export type TerimDetay = Metrik & { metin: string; kampanya: string; kampanyaId: string; grup: string; /** ADDED | EXCLUDED | ADDED_EXCLUDED | NONE */ durum: string };
export type Pay = { id: string; kampanya: string; pay: number | null; ustPay: number | null; butceKayip: number | null; siraKayip: number | null };
export type Konum = Metrik & { ad: string };
/** Sitenin gönderdiği bir Google Ads dönüşümü (etiket App Hosting ortam değişkeninden). ortak: kendi etiketi yok, başka olayın etiketiyle gider */
export type SiteDonusum = { olay: string; ad: string; env: string; etiket: string | null; ortak: boolean };
export type DonusumIslemi = { id: string; ad: string; durum: string; tur: string; kategori: string; sendTo: string | null; sayi: number };
export type Detay = {
  demo: boolean;
  aralik: number;
  isi: IsiHucre[];
  gruplar: ReklamGrubu[];
  reklamlar: Reklam[];
  kelimeler: KelimeDetay[];
  terimler: TerimDetay[];
  paylar: Pay[];
  konumlar: Konum[];
  donusumler: DonusumIslemi[];
  /** sitenin gönderdiği dönüşüm etiketleri (aw: NEXT_PUBLIC_GOOGLE_ADS_ID) */
  site: { aw: string | null; donusumler: SiteDonusum[] };
  /** alınamayan alt raporlar (diğerleri yine gösterilir) */
  eksik: string[];
  olusturuldu: number;
};

export const GUNLER = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"] as const;
export const KALITE_AD: Record<string, string> = { ABOVE_AVERAGE: "Ortalamanın üstünde", AVERAGE: "Ortalama", BELOW_AVERAGE: "Ortalamanın altında" };
export const GUC_AD: Record<string, string> = { EXCELLENT: "Mükemmel", GOOD: "İyi", AVERAGE: "Orta", POOR: "Zayıf", PENDING: "Hesaplanıyor", NO_ADS: "—", UNSPECIFIED: "—", UNKNOWN: "—" };
export const ONAY_AD: Record<string, string> = { APPROVED: "Onaylı", APPROVED_LIMITED: "Kısıtlı onay", AREA_OF_INTEREST_ONLY: "Kısıtlı", DISAPPROVED: "Reddedildi", UNKNOWN: "İnceleniyor", UNSPECIFIED: "İnceleniyor" };

// ───────────── kampanya sihirbazı ─────────────
export type Eslesme = "EXACT" | "PHRASE" | "BROAD";
export type KampanyaTaslak = {
  ad: string;
  /** günlük bütçe, TL */
  butce: number;
  teklif: "tiklama" | "donusum";
  /** "yaricap": mağaza çevresinde km; "konumlar": seçilen il/ilçe/ülke */
  hedef: { tur: "yaricap"; km: number } | { tur: "konumlar"; konumlar: { rn: string; ad: string }[] };
  /** yalnız mağaza açıkken göster */
  saatler: boolean;
  kelimeler: { metin: string; eslesme: Eslesme }[];
  negatifler: string[];
  url: string;
  yol1: string;
  yol2: string;
  basliklar: string[];
  aciklamalar: string[];
};
export const SINIR = { baslikMin: 3, baslikMax: 15, baslikUzun: 30, aciklamaMin: 2, aciklamaMax: 4, aciklamaUzun: 90, yolUzun: 15, kelimeMax: 50, kelimeUzun: 80 } as const;

/** Sihirbaz taslağını Google'a göndermeden kontrol eder; hata metinleri döner (boşsa geçerli) */
export function taslakHatalari(t: KampanyaTaslak, siteUrl: string): string[] {
  const h: string[] = [];
  if (!t.ad.trim()) h.push("Kampanyaya bir ad ver.");
  if (!(t.butce >= 10 && t.butce <= 100_000)) h.push("Günlük bütçe 10 ₺ ile 100.000 ₺ arasında olmalı.");
  if (t.hedef.tur === "yaricap" && !(t.hedef.km >= 1 && t.hedef.km <= 500)) h.push("Yarıçap 1–500 km olmalı.");
  if (t.hedef.tur === "konumlar" && !t.hedef.konumlar.length) h.push("En az bir konum seç.");
  const kel = t.kelimeler.filter((k) => k.metin.trim());
  if (!kel.length) h.push("En az bir anahtar kelime ekle.");
  if (kel.length > SINIR.kelimeMax) h.push(`En fazla ${SINIR.kelimeMax} anahtar kelime.`);
  if (kel.some((k) => k.metin.length > SINIR.kelimeUzun)) h.push(`Anahtar kelime en fazla ${SINIR.kelimeUzun} karakter.`);
  const bas = t.basliklar.map((b) => b.trim()).filter(Boolean);
  if (bas.length < SINIR.baslikMin) h.push(`En az ${SINIR.baslikMin} başlık yaz (Google 15'e kadar karıştırıp dener).`);
  if (bas.length > SINIR.baslikMax) h.push(`En fazla ${SINIR.baslikMax} başlık.`);
  if (bas.some((b) => b.length > SINIR.baslikUzun)) h.push(`Başlıklar en fazla ${SINIR.baslikUzun} karakter.`);
  if (new Set(bas.map((b) => b.toLocaleLowerCase("tr"))).size !== bas.length) h.push("Aynı başlık iki kez yazılmış.");
  const ac = t.aciklamalar.map((b) => b.trim()).filter(Boolean);
  if (ac.length < SINIR.aciklamaMin) h.push(`En az ${SINIR.aciklamaMin} açıklama yaz.`);
  if (ac.length > SINIR.aciklamaMax) h.push(`En fazla ${SINIR.aciklamaMax} açıklama.`);
  if (ac.some((b) => b.length > SINIR.aciklamaUzun)) h.push(`Açıklamalar en fazla ${SINIR.aciklamaUzun} karakter.`);
  if (t.yol1.length > SINIR.yolUzun || t.yol2.length > SINIR.yolUzun) h.push(`Görünen yol parçaları en fazla ${SINIR.yolUzun} karakter.`);
  if (t.yol2 && !t.yol1) h.push("İkinci yol parçası için önce birinciyi yaz.");
  const kok = siteUrl.replace(/\/$/, "");
  if (!t.url.startsWith(`${kok}/`) && t.url !== kok) h.push(`Açılış sayfası ${kok} adresinde olmalı.`);
  return h;
}

/** Hazır kampanya şablonları: Uğur Bey Spot'un ana işleri (eşya alımı, satış, nakliye) ve kategoriler */
export type Sablon = { id: string; ad: string; ozet: string; yol: string; yol1: string; yol2: string; kelimeler: string[]; negatifler: string[]; basliklar: string[]; aciklamalar: string[] };
export const SABLONLAR: Sablon[] = [
  {
    id: "alim",
    ad: "İkinci el eşya alımı",
    ozet: "Evini boşaltan, eşyasını satmak isteyen kişiler (Eşyanı Sat sayfası)",
    yol: "/esyani-sat",
    yol1: "esya-alim",
    yol2: "konya",
    kelimeler: ["ikinci el eşya alan", "konya ikinci el eşya alan", "spotçu", "konya spotçu", "eski eşya alan", "ev eşyası alan", "beyaz eşya alan", "mobilya alan", "komple ev eşyası alan", "konya spot eşya alan"],
    negatifler: ["ücretsiz", "bedava", "iş ilanı", "eleman", "sahibinden"],
    basliklar: ["Eşyanızı Değerinde Alıyoruz", "Konya Spotçu Uğur Bey", "Aynı Gün Ücretsiz Teklif", "Komple Ev Eşyası Alınır", "Beyaz Eşya ve Mobilya Alan", "Fotoğraf Gönder, Teklif Al", "Nakit Ödeme, Hızlı Taşıma", "Uğur Bey Spot Eşya Alım", "WhatsApp'tan Fiyat Al"],
    aciklamalar: ["Fotoğraf gönderin, aynı gün fiyat verelim. Taşıma bizden, ödeme nakit ve anında.", "Konya Selçuklu, Karatay, Meram ve çevresinde ikinci el eşyanızı yerinde alıyoruz.", "Beyaz eşya, mobilya, elektronik: tek parça da olsa komple ev de olsa değerinde alırız."],
  },
  {
    id: "beyaz",
    ad: "İkinci el beyaz eşya satışı",
    ozet: "Buzdolabı, çamaşır, bulaşık makinesi arayanlar",
    yol: "/kategori/buzdolabi",
    yol1: "beyaz-esya",
    yol2: "konya",
    kelimeler: ["konya ikinci el beyaz eşya", "ikinci el buzdolabı konya", "ikinci el çamaşır makinesi konya", "ikinci el bulaşık makinesi", "spot beyaz eşya konya", "konya spot eşya", "uygun fiyatlı çamaşır makinesi"],
    negatifler: ["tamir", "servis", "yedek parça", "kiralık", "sıfır"],
    basliklar: ["Konya İkinci El Beyaz Eşya", "Test Edilmiş Temiz Ürünler", "Karatay Mağazamızda", "Buzdolabı, Çamaşır Makinesi", "Uygun Fiyat, Temiz Ürün", "Konya İçi Eve Teslim", "Uğur Bey Spot Beyaz Eşya", "Hemen Ara, Stoğu Sor"],
    aciklamalar: ["Her ürün test edilir, uygun fiyatla satılır. Konya içi eve teslim seçeneği var.", "Buzdolabı, çamaşır ve bulaşık makinesi: yüzlerce ikinci el ürün mağazamızda."],
  },
  {
    id: "mobilya",
    ad: "İkinci el mobilya satışı",
    ozet: "Koltuk takımı, yatak odası, yemek odası arayanlar",
    yol: "/kategori/koltuk-mobilya",
    yol1: "mobilya",
    yol2: "konya",
    kelimeler: ["konya ikinci el mobilya", "ikinci el koltuk takımı konya", "ikinci el yatak odası", "ikinci el yemek odası", "spot mobilya konya", "konya spot koltuk", "ikinci el köşe takımı"],
    negatifler: ["kumaş", "döşeme", "tamir", "kiralık"],
    basliklar: ["Konya İkinci El Mobilya", "Koltuk ve Köşe Takımları", "Yatak ve Yemek Odası", "Temiz, Bakımlı Ürünler", "Karatay Mağazamızda", "Uygun Fiyatlı Spot Mobilya", "Konya İçi Eve Teslim", "Uğur Bey Spot Mobilya"],
    aciklamalar: ["Koltuk, yatak ve yemek odası takımları: kontrol edilmiş, temiz ve uygun fiyatlı.", "Konya'nın spot mağazası Uğur Bey Spot'ta ikinci el mobilyayı yerinde görün."],
  },
  {
    id: "nakliye",
    ad: "Evden eve nakliye",
    ozet: "Konya içi taşınma ve eşya taşıma arayanlar",
    yol: "/nakliye",
    yol1: "nakliye",
    yol2: "konya",
    kelimeler: ["konya evden eve nakliyat", "konya nakliye", "konya eşya taşıma", "evden eve taşımacılık konya", "konya şehir içi nakliye", "parça eşya taşıma konya"],
    negatifler: ["iş ilanı", "şoför", "eleman", "kamyon satılık"],
    basliklar: ["Konya Evden Eve Nakliye", "Hızlı ve Güvenli Taşıma", "Online Fiyat Hesapla", "Parça Eşya da Taşırız", "Uğur Bey Spot Nakliye", "Hemen Ara, Teklif Al"],
    aciklamalar: ["Konya içi evden eve ve parça eşya taşıma. Fiyatı sitemizden hemen hesaplayın.", "Taşınırken eski eşyalarınızı da değerinde alalım: tek ekip, tek fiyat."],
  },
];

// ───────────── Google Analytics (GA4) ─────────────
export type GaSatir = { ad: string; kullanici: number; oturum: number; goruntuleme: number; etkilesim: number; anahtarOlay: number };
export type GaRapor = {
  aralik: number;
  ozet: { kullanici: number; yeniKullanici: number; oturum: number; goruntuleme: number; etkilesimOrani: number; ortSure: number; anahtarOlay: number };
  onceki: GaRapor["ozet"];
  gunluk: { gun: string; kullanici: number; oturum: number }[];
  sayfalar: GaSatir[];
  kanallar: GaSatir[];
  kaynaklar: GaSatir[];
  sehirler: GaSatir[];
  cihazlar: GaSatir[];
  olaylar: { ad: string; sayi: number }[];
  /** son 30 dakikada sitede olanlar (Realtime API) */
  simdi: number | null;
  simdiSayfalar: { ad: string; kullanici: number }[];
  olusturuldu: number;
};

// ───────────── Search Console ─────────────
export type ScSatir = { anahtar: string; tiklama: number; gosterim: number; to: number; sira: number };
export type ScRapor = {
  aralik: number;
  site: string;
  ozet: { tiklama: number; gosterim: number; to: number; sira: number };
  onceki: ScRapor["ozet"];
  gunluk: ({ gun: string } & Omit<ScSatir, "anahtar">)[];
  sorgular: ScSatir[];
  sayfalar: ScSatir[];
  cihazlar: ScSatir[];
  /** 4–20. sıradaki, gösterimi yüksek sorgular: biraz emekle ilk sayfanın üstüne çıkabilir */
  firsatlar: ScSatir[];
  siteHaritalari: { yol: string; gonderildi: number; dizinde: number | null; hata: number; uyari: number; son: string | null }[];
  olusturuldu: number;
};

/** GA4 / Search Console bağlantısı yoksa neden ve kurulum için servis hesabı e-postası */
export type GoogleVeriDurum = { ok: false; neden: string; servisHesabi: string; kurulum: "ga" | "sc" };

// ───────────── Analytics ayarları (panelden düzenlenir) ─────────────
export type OlcumAyar = {
  name?: string;
  streamEnabled?: boolean;
  scrollsEnabled?: boolean;
  outboundClicksEnabled?: boolean;
  siteSearchEnabled?: boolean;
  videoEngagementEnabled?: boolean;
  fileDownloadsEnabled?: boolean;
  formInteractionsEnabled?: boolean;
  pageChangesEnabled?: boolean;
};
export type GaAyar = {
  mulk: { id: string; ad: string; saatDilimi: string; paraBirimi: string };
  saklama: { sure: string; sifirla: boolean };
  olaylar: { ad: string; sayi: number; onemli: boolean; kaynak: string | null; silinebilir: boolean }[];
  akis: { ad: string; olcumKimligi: string; adres: string; kaynak: string } | null;
  olcum: OlcumAyar | null;
  adsLinkleri: { kaynak: string; musteri: string; kisisel: boolean; tarih: string | null }[];
  adsHesap: { id: string; ad: string } | null;
  eksik: string[];
};
export const OLCUM_AD: Record<string, [string, string]> = {
  streamEnabled: ["Gelişmiş ölçüm", "Aşağıdakilerin hepsini açıp kapatan ana anahtar"],
  scrollsEnabled: ["Kaydırma", "Sayfanın %90'ına inen ziyaretçi"],
  outboundClicksEnabled: ["Dış bağlantı tıklaması", "WhatsApp, harita gibi siteden çıkan tıklamalar"],
  siteSearchEnabled: ["Site içi arama", "Sitede yapılan aramalar (?q=)"],
  videoEngagementEnabled: ["Video izleme", "Gömülü YouTube videoları"],
  fileDownloadsEnabled: ["Dosya indirme", "PDF, katalog vb."],
  formInteractionsEnabled: ["Form etkileşimi", "Form başlatma ve gönderme"],
  pageChangesEnabled: ["Sayfa geçişleri", "Tek sayfa uygulamada adres değişince sayfa görüntüleme"],
};
