/**
 * Nakliye bölümünün ortak verisi ve hesaplayıcısı (saf; sunucu ve istemci
 * ikisinde de kullanılır, Firebase'e dokunmaz).
 *
 * Fiyat BİLEREK yok: hesaplayıcı hacim, araç, ekip ve süre önerir; fiyat
 * ekip talebi gördükten sonra verilir.
 */

/* ------------------------------------------------------------------ */
/* Hizmetler                                                           */
/* ------------------------------------------------------------------ */

export type MovingServiceId = "evden-eve" | "parca-esya" | "ofis" | "sehirlerarasi";

export interface MovingService {
  id: MovingServiceId;
  /** /nakliye/<slug> */
  slug: string;
  name: string;
  short: string;
  title: string;
  description: string;
  keywords: string[];
  intro: string;
  points: string[];
}

export const MOVING_SERVICES: MovingService[] = [
  {
    id: "evden-eve",
    slug: "evden-eve-nakliyat",
    name: "Evden eve nakliyat",
    short: "Evin tamamı, paketleme ve kurulumla",
    title: "Konya Evden Eve Nakliyat",
    description:
      "Konya içi evden eve nakliyat: paketleme, söküm-takım, katlara taşıma ve yeni evde yerleştirme. Hacmini hesapla, ücretsiz fiyat al.",
    keywords: [
      "Konya evden eve nakliyat",
      "Konya ev taşıma",
      "Konya nakliyat",
      "Konya evden eve taşımacılık",
      "Konya nakliye firması",
    ],
    intro:
      "Ev taşımanın en yorucu kısmı plan yapmaktır. Kaç araç, kaç kişi, kaç saat? Hesaplayıcı bunu senin yerine çıkarır; ekip de tarihi ve fiyatı netleştirir.",
    points: [
      "Eşyalar battaniye ve streç ile sarılır",
      "Dolap, yatak ve masalar sökülüp yeni evde kurulur",
      "Asansörsüz katlarda ek ekip planlanır",
      "İstemediğin eşyaları taşımadan önce değerinde alırız",
    ],
  },
  {
    id: "parca-esya",
    slug: "parca-esya-tasima",
    name: "Parça eşya taşıma",
    short: "Buzdolabı, koltuk, dolap… tek parça bile olur",
    title: "Konya Parça Eşya Taşıma",
    description:
      "Konya'da tek parça eşya taşıma: buzdolabı, çamaşır makinesi, koltuk takımı, gardırop. Aynı gün planlama, kat ve asansör durumuna göre ekip.",
    keywords: [
      "Konya parça eşya taşıma",
      "Konya buzdolabı taşıma",
      "Konya koltuk taşıma",
      "Konya beyaz eşya taşıma",
      "Konya kamyonet kiralama eşya",
    ],
    intro:
      "Bütün ev değil, sadece birkaç parça mı? Satın aldığın bir koltuk, annene götüreceğin buzdolabı ya da depoya inecek dolap… Eşyaları seç, uygun aracı ve ekibi biz ayarlayalım.",
    points: [
      "Beyaz eşya dik ve sabitlenmiş taşınır",
      "Tek parça için bile ekip ve araç",
      "Merkez ilçelerde uygunsa aynı gün",
      "Bizden aldığın ürünü kapına kadar getiririz",
    ],
  },
  {
    id: "ofis",
    slug: "ofis-tasima",
    name: "Ofis ve işyeri taşıma",
    short: "Mobilya, arşiv, dükkan eşyası",
    title: "Konya Ofis ve İşyeri Taşıma",
    description:
      "Konya ofis taşıma ve işyeri nakliyesi: masa, dolap, arşiv ve dükkan eşyaları. Hafta sonu ya da mesai dışı planlama ile işin aksamaz.",
    keywords: [
      "Konya ofis taşıma",
      "Konya işyeri taşıma",
      "Konya dükkan taşıma",
      "Konya büro taşıma",
    ],
    intro:
      "İşyeri taşırken en önemli şey işin durmaması. Taşımayı mesai dışına ya da hafta sonuna planlar, arşiv ve dosyaları etiketli kolilerle taşırız.",
    points: [
      "Mesai dışı ve hafta sonu planlama",
      "Arşiv kolileri etiketlenir",
      "Masa ve dolaplar sökülüp kurulur",
      "Kullanılmayan ofis mobilyasını değerinde alırız",
    ],
  },
  {
    id: "sehirlerarasi",
    slug: "sehirlerarasi-nakliyat",
    name: "Şehirler arası nakliyat",
    short: "Konya'dan Türkiye'nin her yerine",
    title: "Konya Şehirler Arası Nakliyat",
    description:
      "Konya'dan şehirler arası evden eve nakliyat: Ankara, İstanbul, Antalya, İzmir ve tüm illere. Rota ve hacme göre araç planı, ücretsiz fiyat teklifi.",
    keywords: [
      "Konya şehirler arası nakliyat",
      "Konya Ankara nakliyat",
      "Konya İstanbul nakliyat",
      "Konya Antalya evden eve",
    ],
    intro:
      "Başka şehre taşınıyorsan araç, rota ve yükleme günü önceden planlanmalı. Eşyalarını hesapla, gideceğin şehri yaz; sana uygun planı çıkaralım.",
    points: [
      "Uzun yol için ekstra sarma ve sabitleme",
      "Yükleme ve teslim günü önceden belli",
      "Gerekirse parça yük ile maliyet düşer",
      "Götürmeyeceğin eşyaları taşınmadan önce alırız",
    ],
  },
];

export function getMovingService(id: string | undefined): MovingService | undefined {
  return MOVING_SERVICES.find((item) => item.id === id || item.slug === id);
}

/* ------------------------------------------------------------------ */
/* Konya ilçeleri                                                      */
/* ------------------------------------------------------------------ */

export interface KonyaDistrict {
  slug: string;
  name: string;
  /** Mağazadan (Karatay) yaklaşık yol mesafesi, km. */
  km: number;
  central: boolean;
  /** Sayfaya özgü kısa not (SEO içeriği tekrar etmesin diye). */
  note: string;
  neighborhoods?: string[];
}

export const KONYA_DISTRICTS: KonyaDistrict[] = [
  {
    slug: "karatay",
    name: "Karatay",
    km: 4,
    central: true,
    note: "Mağazamız Karatay'da, Erenler Mahallesi'nde. Karatay içi taşımalarda ekip ve araç dakikalar içinde yolda.",
    neighborhoods: ["Erenler", "Fetih", "Akabe", "Hamzaoğlu", "Karaaslan", "Doğuş", "Saraçoğlu", "Ulubatlı Hasan", "Fatih", "Tatlıcak"],
  },
  {
    slug: "selcuklu",
    name: "Selçuklu",
    km: 9,
    central: true,
    note: "Selçuklu'nun yüksek katlı sitelerinde asansör ve otopark planı önemli; site yönetimine bildirilecek saati birlikte belirleriz.",
    neighborhoods: ["Bosna Hersek", "Yazır", "Sancak", "Feritpaşa", "Akşemsettin", "Beyhekim", "Sille", "Kosova", "Buhara", "Hocacihan", "Parsana"],
  },
  {
    slug: "meram",
    name: "Meram",
    km: 8,
    central: true,
    note: "Meram'ın dar sokaklı eski mahallelerinde küçük araçla aktarma gerekebilir; adresi görünce en uygun aracı seçeriz.",
    neighborhoods: ["Yaka", "Havzan", "Lalebahçe", "Alavardı", "Kozağaç", "Dere", "Hasanköy", "Gödene", "Yenice", "Aksinne"],
  },
  { slug: "akoren", name: "Akören", km: 75, central: false, note: "Akören'e taşımalar genellikle yarım günde tamamlanır." },
  { slug: "aksehir", name: "Akşehir", km: 135, central: false, note: "Akşehir taşımalarında yükleme sabah yapılır, teslim aynı gün öğleden sonra olur." },
  { slug: "altinekin", name: "Altınekin", km: 60, central: false, note: "Altınekin'e aynı gün içinde gidip dönüş yapılabilir." },
  { slug: "beysehir", name: "Beyşehir", km: 95, central: false, note: "Beyşehir'e yazlık ve göl evi taşımaları da yapılır; sezon başı ve sonunda erken randevu iyi olur." },
  { slug: "bozkir", name: "Bozkır", km: 115, central: false, note: "Bozkır'ın köy yollarında büyük araç yerine kamyonet planlanabilir." },
  { slug: "cihanbeyli", name: "Cihanbeyli", km: 100, central: false, note: "Cihanbeyli hattında Ankara yolu kullanıldığı için yolculuk süresi tahmin edilebilir." },
  { slug: "celtik", name: "Çeltik", km: 175, central: false, note: "Çeltik uzak ilçelerden; yükleme ve teslimi tek günde planlamak için tarihi önceden netleştiririz." },
  { slug: "cumra", name: "Çumra", km: 45, central: false, note: "Çumra'ya taşımalar şehir içi kadar pratik; çoğu zaman yarım günde biter." },
  { slug: "derbent", name: "Derbent", km: 80, central: false, note: "Derbent'e dağ yolu nedeniyle eşyalar ekstra sabitlenir." },
  { slug: "derebucak", name: "Derebucak", km: 150, central: false, note: "Derebucak için tam gün planlanır; kış aylarında yol durumuna göre tarih seçilir." },
  { slug: "doganhisar", name: "Doğanhisar", km: 120, central: false, note: "Doğanhisar taşımaları Akşehir hattıyla birleştirilebilir." },
  { slug: "emirgazi", name: "Emirgazi", km: 120, central: false, note: "Emirgazi'ye taşımalarda Ereğli-Karapınar güzergâhı kullanılır." },
  { slug: "eregli", name: "Ereğli", km: 150, central: false, note: "Ereğli büyük ilçe; ilçe içi ve Konya–Ereğli arası taşımalar için tam gün plan yaparız." },
  { slug: "guneysinir", name: "Güneysınır", km: 55, central: false, note: "Güneysınır'a gidiş dönüş kısa; parça eşya taşımaları da kolayca planlanır." },
  { slug: "hadim", name: "Hadim", km: 150, central: false, note: "Hadim'in dağlık yolları için deneyimli şoför ve uygun araç seçilir." },
  { slug: "halkapinar", name: "Halkapınar", km: 165, central: false, note: "Halkapınar uzak ilçe; Ereğli üzerinden tam gün planlanır." },
  { slug: "huyuk", name: "Hüyük", km: 115, central: false, note: "Hüyük taşımaları Beyşehir hattıyla birlikte planlanabilir." },
  { slug: "ilgin", name: "Ilgın", km: 90, central: false, note: "Ilgın'a otoyol bağlantısı sayesinde taşıma yarım günden biraz uzun sürer." },
  { slug: "kadinhani", name: "Kadınhanı", km: 60, central: false, note: "Kadınhanı'na sabah yükleme, öğlen teslim mümkündür." },
  { slug: "karapinar", name: "Karapınar", km: 100, central: false, note: "Karapınar'a Adana yolu üzerinden hızlı ulaşılır." },
  { slug: "kulu", name: "Kulu", km: 145, central: false, note: "Kulu, Ankara yoluna yakın; Kulu–Ankara taşımaları da planlanabilir." },
  { slug: "sarayonu", name: "Sarayönü", km: 50, central: false, note: "Sarayönü yakın ilçe; parça eşya ve ev taşıması aynı gün tamamlanır." },
  { slug: "seydisehir", name: "Seydişehir", km: 110, central: false, note: "Seydişehir'de lojman ve site taşımalarında giriş saatini önceden ayarlarız." },
  { slug: "taskent", name: "Taşkent", km: 165, central: false, note: "Taşkent'e dağ yolu nedeniyle uygun boyda araç seçilir." },
  { slug: "tuzlukcu", name: "Tuzlukçu", km: 115, central: false, note: "Tuzlukçu taşımaları Ilgın–Akşehir hattıyla birleştirilebilir." },
  { slug: "yalihuyuk", name: "Yalıhüyük", km: 110, central: false, note: "Yalıhüyük'e küçük ve orta hacimli taşımalar için kamyonet yeterli olur." },
  { slug: "yunak", name: "Yunak", km: 145, central: false, note: "Yunak için tam gün planlanır; yükleme sabah erkenden başlar." },
  { slug: "ahirli", name: "Ahırlı", km: 120, central: false, note: "Ahırlı taşımalarında Bozkır güzergâhı kullanılır." },
];

export function getKonyaDistrict(slug: string | undefined): KonyaDistrict | undefined {
  return KONYA_DISTRICTS.find((item) => item.slug === slug);
}

/** Seçicilerde "Konya dışı (şehirler arası)" seçeneği. */
export const OUTSIDE_KONYA = "konya-disi";

/* ------------------------------------------------------------------ */
/* Ev tipleri ve eşyalar                                               */
/* ------------------------------------------------------------------ */

export type HomeSizeId = "1+0" | "1+1" | "2+1" | "3+1" | "4+1" | "5+1";

export const HOME_SIZES: { id: HomeSizeId; label: string; volume: number }[] = [
  { id: "1+0", label: "1+0 / Stüdyo", volume: 8 },
  { id: "1+1", label: "1+1", volume: 13 },
  { id: "2+1", label: "2+1", volume: 20 },
  { id: "3+1", label: "3+1", volume: 28 },
  { id: "4+1", label: "4+1", volume: 38 },
  { id: "5+1", label: "5+1 / Villa", volume: 50 },
];

export type FurnishingLevel = "az" | "normal" | "dolu";

export const FURNISHING: { id: FurnishingLevel; label: string; factor: number }[] = [
  { id: "az", label: "Az eşyalı", factor: 0.75 },
  { id: "normal", label: "Normal", factor: 1 },
  { id: "dolu", label: "Çok eşyalı", factor: 1.3 },
];

export interface MovingItem {
  id: string;
  label: string;
  /** m³ */
  volume: number;
  group: "beyaz" | "mobilya" | "diger";
  /** Ağır/hassas parça: ekip ve kat hesabında ağırlık. */
  heavy?: boolean;
}

export const MOVING_ITEMS: MovingItem[] = [
  { id: "buzdolabi", label: "Buzdolabı", volume: 1.2, group: "beyaz", heavy: true },
  { id: "camasir", label: "Çamaşır makinesi", volume: 0.5, group: "beyaz", heavy: true },
  { id: "bulasik", label: "Bulaşık makinesi", volume: 0.5, group: "beyaz", heavy: true },
  { id: "kurutma", label: "Kurutma makinesi", volume: 0.5, group: "beyaz", heavy: true },
  { id: "firin", label: "Fırın / ocak", volume: 0.4, group: "beyaz" },
  { id: "derin", label: "Derin dondurucu", volume: 1, group: "beyaz", heavy: true },
  { id: "koltuk-takimi", label: "Koltuk takımı", volume: 3.5, group: "mobilya", heavy: true },
  { id: "kose", label: "Köşe koltuk", volume: 3, group: "mobilya", heavy: true },
  { id: "tekli", label: "Tekli koltuk / berjer", volume: 0.8, group: "mobilya" },
  { id: "yatak-cift", label: "Çift kişilik yatak + baza", volume: 2, group: "mobilya", heavy: true },
  { id: "yatak-tek", label: "Tek kişilik yatak", volume: 1, group: "mobilya" },
  { id: "gardirop", label: "Gardırop", volume: 2.2, group: "mobilya", heavy: true },
  { id: "yemek", label: "Yemek masası + sandalye", volume: 1.6, group: "mobilya" },
  { id: "konsol", label: "Konsol / vitrin", volume: 1, group: "mobilya" },
  { id: "tv-unitesi", label: "TV ünitesi", volume: 0.8, group: "mobilya" },
  { id: "calisma", label: "Çalışma masası", volume: 0.7, group: "mobilya" },
  { id: "tv", label: "Televizyon", volume: 0.3, group: "diger" },
  { id: "hali", label: "Halı (rulo)", volume: 0.3, group: "diger" },
  { id: "koli", label: "Koli", volume: 0.1, group: "diger" },
  { id: "bisiklet", label: "Bisiklet", volume: 0.6, group: "diger" },
];

export const MOVING_EXTRAS = [
  { id: "paketleme", label: "Paketleme (koli, streç, battaniye)" },
  { id: "sokum", label: "Söküm ve kurulum (dolap, yatak, masa)" },
  { id: "dis-asansor", label: "Dış cephe eşya asansörü gerekebilir" },
  { id: "esya-alim", label: "İstemediğim eşyaları satmak istiyorum" },
] as const;

export type MovingExtraId = (typeof MOVING_EXTRAS)[number]["id"];

/* ------------------------------------------------------------------ */
/* Hesaplayıcı                                                         */
/* ------------------------------------------------------------------ */

export interface MovingStop {
  district: string;
  /** Konya dışı ise il adı. */
  city?: string;
  floor: number;
  elevator: boolean;
}

export interface MovingPlanInput {
  service: MovingServiceId;
  homeSize?: HomeSizeId;
  furnishing?: FurnishingLevel;
  items: Record<string, number>;
  from: MovingStop;
  to: MovingStop;
  extras: string[];
}

export interface MovingVehicle {
  id: "panelvan" | "kamyonet" | "kamyon" | "buyuk-kamyon" | "iki-arac";
  label: string;
  capacity: number;
}

export const VEHICLES: MovingVehicle[] = [
  { id: "panelvan", label: "Panelvan", capacity: 8 },
  { id: "kamyonet", label: "Kamyonet", capacity: 18 },
  { id: "kamyon", label: "Kamyon", capacity: 35 },
  { id: "buyuk-kamyon", label: "Büyük kamyon", capacity: 50 },
  { id: "iki-arac", label: "2 araç", capacity: 80 },
];

export interface MovingEstimate {
  volume: number;
  vehicle: MovingVehicle;
  /** Aracın doluluk oranı, 0–1. */
  fill: number;
  crew: number;
  /** Yaklaşık toplam süre, saat (yükleme + yol + boşaltma). */
  hoursMin: number;
  hoursMax: number;
  km: number;
  heavyCount: number;
  stairFloors: number;
}

function stopKm(stop: MovingStop): number {
  if (stop.district === OUTSIDE_KONYA) return 0;
  return getKonyaDistrict(stop.district)?.km ?? 8;
}

/** İki nokta arasındaki yaklaşık yol (ilçe merkezleri mağazaya göre). */
export function estimateDistanceKm(from: MovingStop, to: MovingStop): number {
  if (from.district === OUTSIDE_KONYA || to.district === OUTSIDE_KONYA) return 0;
  if (from.district === to.district) {
    return getKonyaDistrict(from.district)?.central ? 6 : 5;
  }
  const a = stopKm(from);
  const b = stopKm(to);
  const fromCentral = getKonyaDistrict(from.district)?.central ?? true;
  const toCentral = getKonyaDistrict(to.district)?.central ?? true;
  // İkisi de merkezdeyse şehir içi; biri ilçeyse merkezden ilçeye.
  if (fromCentral && toCentral) return Math.max(6, Math.round((a + b) * 0.8));
  if (fromCentral || toCentral) return Math.max(a, b);
  return Math.round(Math.max(a, b) + Math.min(a, b) * 0.6);
}

export function computeVolume(input: MovingPlanInput): number {
  const itemsVolume = MOVING_ITEMS.reduce(
    (sum, item) => sum + (input.items[item.id] || 0) * item.volume,
    0,
  );
  if (input.service === "parca-esya") return itemsVolume;

  const base = HOME_SIZES.find((size) => size.id === input.homeSize)?.volume ?? 0;
  const factor = FURNISHING.find((level) => level.id === input.furnishing)?.factor ?? 1;
  // Ofis: ev boyutu "oda sayısı" yerine kullanılır, biraz daha seyrek.
  const scaled = base * factor * (input.service === "ofis" ? 0.85 : 1);
  return scaled + itemsVolume;
}

export function estimateMoving(input: MovingPlanInput): MovingEstimate {
  const volume = Math.round(computeVolume(input) * 10) / 10;
  const vehicle = VEHICLES.find((v) => volume <= v.capacity) ?? VEHICLES[VEHICLES.length - 1];
  const fill = volume > 0 ? Math.min(1, volume / vehicle.capacity) : 0;

  const heavyCount = MOVING_ITEMS.reduce(
    (sum, item) => sum + (item.heavy ? input.items[item.id] || 0 : 0),
    0,
  );
  const stairFloors =
    (input.from.elevator ? 0 : Math.max(0, input.from.floor)) +
    (input.to.elevator ? 0 : Math.max(0, input.to.floor));

  let crew = volume <= 4 ? 2 : volume <= 15 ? 3 : volume <= 30 ? 4 : 5;
  if (stairFloors >= 4 && volume > 4) crew += 1;
  if (vehicle.id === "iki-arac") crew = Math.max(crew, 6);
  crew = Math.min(crew, 7);

  const km = input.service === "sehirlerarasi" ? 0 : estimateDistanceKm(input.from, input.to);

  // Yükleme + boşaltma: ekip başına ~3,5 m³/saat; merdiven katı başına %8 ek.
  const handling = volume > 0 ? (volume / (crew * 3.5)) * 2 * (1 + stairFloors * 0.08) : 0;
  const extras = input.extras.includes("paketleme") ? volume * 0.06 : 0;
  const assembly = input.extras.includes("sokum") ? 0.5 + volume * 0.02 : 0;
  const drive = km > 0 ? km / 55 + 0.25 : input.service === "sehirlerarasi" ? 0 : 0.4;
  const total = handling + extras + assembly + drive;

  const round = (value: number) => Math.max(1, Math.round(value * 2) / 2);
  return {
    volume,
    vehicle,
    fill,
    crew,
    hoursMin: volume > 0 ? round(total * 0.85) : 0,
    hoursMax: volume > 0 ? round(total * 1.2) : 0,
    km,
    heavyCount,
    stairFloors,
  };
}

export function formatHours(min: number, max: number): string {
  const fmt = (v: number) => v.toLocaleString("tr-TR", { maximumFractionDigits: 1 });
  if (!min && !max) return "—";
  return min === max ? `~${fmt(min)} saat` : `${fmt(min)}–${fmt(max)} saat`;
}

export function districtLabel(stop: MovingStop): string {
  if (stop.district === OUTSIDE_KONYA) return stop.city?.trim() || "Konya dışı";
  return getKonyaDistrict(stop.district)?.name ?? stop.district;
}

/* ------------------------------------------------------------------ */
/* SSS (sayfalarda ve FAQPage şemasında ortak)                         */
/* ------------------------------------------------------------------ */

export const MOVING_FAQ: { q: string; a: string }[] = [
  {
    q: "Nakliye fiyatı nasıl belirleniyor?",
    a: "Fiyatı eşya hacmi, mesafe, kat ve asansör durumu ile paketleme ya da söküm-takım ihtiyacı belirler. Hesaplayıcıyı doldurup talep bırakırsan ekibimiz kısa sürede arayıp net fiyat verir. Talep bırakmak ücretsizdir ve seni bağlamaz.",
  },
  {
    q: "Hesaplayıcının sonucu kesin mi?",
    a: "Hayır, yaklaşık bir plandır: hacmi, araç tipini, ekip sayısını ve süreyi tahmin eder. Kesin plan, gerekirse eşyaları görüntülü ya da yerinde gördükten sonra netleşir.",
  },
  {
    q: "Asansör yoksa ne oluyor?",
    a: "Asansörsüz katlarda ekip sayısı ve süre artar; hesaplayıcı bunu otomatik ekler. Çok yüksek katlarda ya da dar merdivenlerde dış cephe eşya asansörü gerekebilir, bunu da talepte işaretleyebilirsin.",
  },
  {
    q: "Taşınmadan önce istemediğim eşyaları alıyor musunuz?",
    a: "Evet. Asıl işimiz ikinci el eşya alım satımı. Yeni evine götürmeyeceğin beyaz eşya, koltuk ya da mobilyaları taşımadan önce değerinde alabiliriz; hem taşıma hacmi küçülür hem eşyan değerlenir.",
  },
  {
    q: "Tek parça eşya için de geliyor musunuz?",
    a: "Evet. Bir buzdolabı, koltuk takımı ya da gardırop için de araç ve ekip planlıyoruz. Konya merkez ilçelerinde ekip uygunsa aynı gün taşıma yapılabilir.",
  },
  {
    q: "Hangi bölgelere hizmet veriyorsunuz?",
    a: "Karatay, Selçuklu ve Meram başta olmak üzere Konya'nın 31 ilçesine; ayrıca Konya'dan diğer illere şehirler arası nakliyat yapıyoruz.",
  },
];

/* ------------------------------------------------------------------ */
/* Türkçe ekler (ünlü uyumu + sertleşme): Akşehir'de, Meram'dan…       */
/* ------------------------------------------------------------------ */

const BACK_VOWELS = "aıou";
const FRONT_VOWELS = "eiöü";
const HARD_CONSONANTS = "fstkçşhp";

function lastVowel(word: string): string {
  const lower = word.toLocaleLowerCase("tr-TR");
  for (let i = lower.length - 1; i >= 0; i -= 1) {
    if (BACK_VOWELS.includes(lower[i]) || FRONT_VOWELS.includes(lower[i])) return lower[i];
  }
  return "a";
}

/** "bulunma" (-da/-de/-ta/-te) ya da "ayrılma" (-dan/-den/-tan/-ten) eki, kesme işaretiyle. */
export function placeSuffix(name: string, kind: "loc" | "abl"): string {
  const front = FRONT_VOWELS.includes(lastVowel(name));
  const lastChar = name.toLocaleLowerCase("tr-TR").slice(-1);
  const d = HARD_CONSONANTS.includes(lastChar) ? "t" : "d";
  const vowel = front ? "e" : "a";
  return `${name}'${d}${vowel}${kind === "abl" ? "n" : ""}`;
}
