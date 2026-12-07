// Google Ads yönetimi modeli (SAF: sunucu + istemci). Tutarlar TL (API "micros" → /1e6 sunucuda çevrilir).

export type AdsDurum = {
  /** App Hosting gizlileri tanımlı mı (değerler asla istemciye gitmez) */
  yapilandirma: { clientId: boolean; clientSecret: boolean };
  bagli: boolean;
  /** bağlayan Google hesabı */
  eposta: string | null;
  hesap: { id: string; ad: string; para: string; mcc: string | null } | null;
  /** bağlıyken erişilebilen reklam hesapları (seçim için) */
  hesaplar?: { id: string; ad: string; para: string; yonetici: boolean; /** yönetici (MCC) altındaki hesapsa onun kimliği */ mcc?: string | null }[];
  /** Google'dan gelen hata (bağlantı geri alınmış, jeton onaysız…) — panel yine açılır, bağlantı kesilebilir */
  hata?: string;
};

export type Metrik = { harcama: number; tiklama: number; gosterim: number; donusum: number; donusumDegeri: number };
export type Kampanya = Metrik & {
  id: string;
  ad: string;
  durum: "ENABLED" | "PAUSED" | "REMOVED" | string;
  tur: string;
  butce: number | null;
  butceKaynak: string | null;
  butceKisitli: boolean;
  /** bütçe birden çok kampanyada ortak mı (değişince hepsini etkiler) */
  butcePaylasimli: boolean;
};
export type Kelime = Metrik & { metin: string; eslesme: string; kampanya: string };
export type Rapor = {
  demo: boolean;
  /** gerçek rapor alınamadıysa nedeni (bağlıyken) */
  hata?: string;
  aralik: number;
  para: string;
  ozet: Metrik;
  onceki: Metrik;
  gunluk: ({ gun: string } & Metrik)[];
  kampanyalar: Kampanya[];
  kelimeler: Kelime[];
  terimler: Kelime[];
  cihazlar: ({ cihaz: string } & Metrik)[];
  olusturuldu: number;
};

export const ctr = (m: Metrik) => (m.gosterim ? m.tiklama / m.gosterim : 0);
export const tbm = (m: Metrik) => (m.tiklama ? m.harcama / m.tiklama : 0);
export const dbm = (m: Metrik) => (m.donusum ? m.harcama / m.donusum : 0);
export const roas = (m: Metrik) => (m.harcama ? m.donusumDegeri / m.harcama : 0);

export type Oneri = { ton: "kirmizi" | "turuncu" | "yesil" | "mavi"; baslik: string; metin: string };

/** Kural tabanlı akıllı öneriler (rapordan) */
export function oneriler(r: Rapor): Oneri[] {
  const o: Oneri[] = [];
  const ortCpa = dbm(r.ozet);
  for (const k of r.kampanyalar.filter((k) => k.durum === "ENABLED")) {
    if (k.butceKisitli && k.donusum > 0 && (!ortCpa || dbm(k) <= ortCpa))
      o.push({ ton: "yesil", baslik: `“${k.ad}” bütçeye takılıyor`, metin: `Dönüşüm maliyeti ortalamanın altında ama günlük bütçe yetmiyor. Bütçeyi %20-30 artırmak daha çok satış getirebilir.` });
    if (k.harcama > 0 && k.donusum === 0 && k.tiklama >= 30)
      o.push({ ton: "kirmizi", baslik: `“${k.ad}” harcıyor ama satış yok`, metin: `${Math.round(k.harcama).toLocaleString("tr-TR")} ₺ harcandı, ${k.tiklama} tıklama, 0 dönüşüm. Arama terimlerini ve açılış sayfasını kontrol et ya da duraklat.` });
    if (k.gosterim > 1000 && ctr(k) < 0.01)
      o.push({ ton: "turuncu", baslik: `“${k.ad}” reklamlarına az tıklanıyor`, metin: `Tıklama oranı %${(ctr(k) * 100).toFixed(2)}. Başlıklara fiyat, “test edilmiş”, “Konya içi teslim” gibi net vaatler ekle.` });
  }
  const bosaTerim = r.terimler.filter((t) => t.donusum === 0 && t.tiklama >= 8).slice(0, 4);
  if (bosaTerim.length)
    o.push({ ton: "turuncu", baslik: "Negatif anahtar kelime adayları", metin: `Para harcayıp satış getirmeyen aramalar: ${bosaTerim.map((t) => `“${t.metin}”`).join(", ")}. Negatif kelime olarak eklemeyi düşün.` });
  const mobil = r.cihazlar.find((c) => c.cihaz === "MOBILE");
  if (mobil && r.ozet.tiklama && mobil.tiklama / r.ozet.tiklama > 0.7)
    o.push({ ton: "mavi", baslik: "Tıklamaların çoğu telefondan", metin: `Tıklamaların %${Math.round((100 * mobil.tiklama) / r.ozet.tiklama)}'i mobilde. Telefonda “Hemen ara” ve WhatsApp düğmeleri bu yüzden önemli.` });
  if (!o.length) o.push({ ton: "yesil", baslik: "Belirgin bir sorun yok", metin: "Kampanyalar dengeli görünüyor. Haftalık kontrol yeterli." });
  return o;
}
