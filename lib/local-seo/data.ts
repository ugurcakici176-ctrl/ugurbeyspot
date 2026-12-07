/**
 * Yerel SEO verisi (SAF: Firebase'e dokunmaz, sunucu ve istemcide kullanılabilir).
 *
 * Landing sayfaları (/spot/<ilce>, /ikinci-el/<ilce>-ikinci-el-<tip>,
 * /esya-alan/<ilce>-spot-esya-alanlar, /bolgeler), sitemap ve llms.txt buradan
 * beslenir. İlçe listesi nakliye verisindeki KONYA_DISTRICTS'ten türetilir.
 *
 * Mesafe ve süreler mağazaya (Erenler Mah., Karatay) göre YAKLAŞIK karayolu
 * değerleridir; sayfalarda hep "yaklaşık" diye sunulur, trafiğe göre değişir.
 */

import { KONYA_DISTRICTS, placeSuffix } from "@/lib/moving-data";

/* ------------------------------------------------------------------ */
/* Mağaza (NAP)                                                        */
/* ------------------------------------------------------------------ */

export const STORE = {
  name: "Uğur Bey Spot",
  street: "Erenler Mah. Keçeciler Cd. No:249",
  district: "Karatay",
  city: "Konya",
  postalCode: "42050",
  phoneDisplay: "0552 071 56 89",
  phoneE164: "+905520715689",
  whatsapp: "905520715689",
  hoursText: "Pazartesi–Cumartesi 08:00–19:00",
  openingHours: "Mo-Sa 08:00-19:00",
  lat: 37.875538,
  lng: 32.525627,
  instagram: "https://www.instagram.com/ugurbey_spot/",
  instagramHandle: "@ugurbey_spot",
} as const;

export const STORE_ADDRESS_LINE = `${STORE.street}, ${STORE.postalCode} ${STORE.district}/${STORE.city}`;

/** Google Haritalar yol tarifi (hedef: mağaza koordinatı). */
export const DIRECTIONS_URL = `https://www.google.com/maps/dir/?api=1&destination=${STORE.lat},${STORE.lng}`;

export function whatsappLink(message: string): string {
  return `https://wa.me/${STORE.whatsapp}?text=${encodeURIComponent(message)}`;
}

/* ------------------------------------------------------------------ */
/* Türkçe ekler                                                        */
/* ------------------------------------------------------------------ */

const VOWELS = "aeıioöuü";
const FRONT = "eiöü";

function lastVowelOf(word: string): string {
  const lower = word.toLocaleLowerCase("tr-TR");
  for (let i = lower.length - 1; i >= 0; i -= 1) {
    if (VOWELS.includes(lower[i])) return lower[i];
  }
  return "a";
}

/** Yönelme eki: Selçuklu'ya, Meram'a, Ereğli'ye, Karatay'a. */
export function dativeSuffix(name: string): string {
  const front = FRONT.includes(lastVowelOf(name));
  const endsWithVowel = VOWELS.includes(name.toLocaleLowerCase("tr-TR").slice(-1));
  return `${name}'${endsWithVowel ? "y" : ""}${front ? "e" : "a"}`;
}

/* ------------------------------------------------------------------ */
/* İlçeler                                                             */
/* ------------------------------------------------------------------ */

export type DistrictTier = "merkez" | "buyuk" | "diger";

export interface LocalNeighborhood {
  name: string;
  /** mağazadan yaklaşık km */
  km: number;
  /** "yaklaşık 15 dakika" gibi */
  time: string;
}

export interface LocalDistrict {
  slug: string;
  name: string;
  /** "Selçuklu'da" */
  de: string;
  /** "Selçuklu'ya" */
  ye: string;
  /** "Selçuklu'dan" */
  dan: string;
  km: number;
  /** "yaklaşık 20 dakika" */
  time: string;
  tier: DistrictTier;
  /** komşu ilçe slug'ları (iç link ağı) */
  neighbors: string[];
  /** ilçeye özgü kısa yerel bilgi (sayfada görünür) */
  local: string;
  /** teslimat/alım cümlesi */
  delivery: string;
  /** öne çıkan mahalleler, mağazaya yaklaşık mesafeyle (yalnız merkez ilçeler) */
  neighborhoods: LocalNeighborhood[];
}

/** Merkez dışı ilçelerde süre: ~70 km/sa ortalama + yükleme payı, 5 dk'ya yuvarlanır. */
function approxTime(km: number): string {
  if (km <= 5) return "yaklaşık 10 dakika";
  const minutes = Math.round(((km / 70) * 60 + 5) / 5) * 5;
  if (minutes < 60) return `yaklaşık ${minutes} dakika`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (rest === 0) return `yaklaşık ${hours} saat`;
  if (rest <= 20) return `yaklaşık ${hours} saat ${rest} dakika`;
  return `yaklaşık ${hours} buçuk saat`;
}

type Override = {
  tier?: DistrictTier;
  time?: string;
  neighbors: string[];
  local: string;
  delivery?: string;
  neighborhoods?: LocalNeighborhood[];
};

const OVERRIDES: Record<string, Override> = {
  karatay: {
    tier: "merkez",
    time: "yaklaşık 10 dakika",
    neighbors: ["selcuklu", "meram", "cumra", "karapinar"],
    local:
      "Mağazamız Karatay'da, Erenler Mahallesi Keçeciler Caddesi üzerinde. Karatay'dan gelenler ürünü mağazada çalışırken görüp aynı gün götürebiliyor; satmak istediğiniz eşyaya da çoğu zaman aynı gün bakmaya geliyoruz.",
    delivery:
      "Karatay içinde teslimatı kendi aracımızla yapıyoruz; uygun saat bulunursa aynı gün teslim mümkün.",
    neighborhoods: [
      { name: "Erenler", km: 0, time: "mağazamız burada" },
      { name: "Hamzaoğlu", km: 3, time: "yaklaşık 8 dakika" },
      { name: "Fetih", km: 3, time: "yaklaşık 8 dakika" },
      { name: "Akabe", km: 4, time: "yaklaşık 10 dakika" },
      { name: "Ulubatlı Hasan", km: 5, time: "yaklaşık 12 dakika" },
      { name: "Saraçoğlu", km: 6, time: "yaklaşık 12 dakika" },
      { name: "Karaaslan", km: 7, time: "yaklaşık 15 dakika" },
    ],
  },
  selcuklu: {
    tier: "merkez",
    time: "yaklaşık 20 dakika",
    neighbors: ["karatay", "meram", "kadinhani", "sarayonu"],
    local:
      "Selçuklu, Konya'nın en kalabalık ilçesi; yeni sitelerde ev kuranlar da taşınırken eşyasını elden çıkaranlar da en çok buradan yazıyor. Yüksek katlı binalarda buzdolabı, koltuk ve dolap için asansör ölçüsünü ve site yönetiminin taşıma saatini önceden konuşuyoruz.",
    delivery:
      "Selçuklu'ya teslimat kendi aracımızla; çoğu siparişte aynı ya da ertesi gün kapınızdayız.",
    neighborhoods: [
      { name: "Feritpaşa", km: 5, time: "yaklaşık 12 dakika" },
      { name: "Akşemsettin", km: 6, time: "yaklaşık 15 dakika" },
      { name: "Beyhekim", km: 8, time: "yaklaşık 18 dakika" },
      { name: "Buhara", km: 8, time: "yaklaşık 18 dakika" },
      { name: "Bosna Hersek", km: 9, time: "yaklaşık 20 dakika" },
      { name: "Sancak", km: 10, time: "yaklaşık 20 dakika" },
      { name: "Kosova", km: 10, time: "yaklaşık 22 dakika" },
      { name: "Yazır", km: 12, time: "yaklaşık 25 dakika" },
      { name: "Sille", km: 14, time: "yaklaşık 25 dakika" },
    ],
  },
  meram: {
    tier: "merkez",
    time: "yaklaşık 18 dakika",
    neighbors: ["karatay", "selcuklu", "seydisehir", "akoren"],
    local:
      "Meram'da müstakil evler ve bahçeli eski mahalleler çok; dar sokaklarda büyük kamyon yerine kamyonetle geliyoruz. Bağ evini boşaltanlardan toplu eşya alımı ve yeni eve geçenlere beyaz eşya teslimatı burada en sık yaptığımız iş.",
    delivery:
      "Meram'a teslimatı kendi aracımızla yapıyoruz; dar sokaklı adreslerde küçük araç planlıyoruz.",
    neighborhoods: [
      { name: "Hasanköy", km: 5, time: "yaklaşık 12 dakika" },
      { name: "Havzan", km: 6, time: "yaklaşık 15 dakika" },
      { name: "Lalebahçe", km: 6, time: "yaklaşık 15 dakika" },
      { name: "Kozağaç", km: 7, time: "yaklaşık 17 dakika" },
      { name: "Alavardı", km: 8, time: "yaklaşık 18 dakika" },
      { name: "Yaka", km: 11, time: "yaklaşık 25 dakika" },
      { name: "Dere", km: 12, time: "yaklaşık 25 dakika" },
    ],
  },
  eregli: {
    tier: "buyuk",
    neighbors: ["halkapinar", "emirgazi", "karapinar"],
    local:
      "Ereğli, Konya'nın en büyük ilçelerinden; ilçe merkezinde beyaz eşya ve mobilya ihtiyacı yüksek. Ereğli'den gelen siparişleri ve eşya alımlarını tam günlük planla, aynı rotada birleştirerek yapıyoruz.",
  },
  aksehir: {
    tier: "buyuk",
    neighbors: ["doganhisar", "tuzlukcu", "ilgin"],
    local:
      "Akşehir'e gidişlerimizi Ilgın ve Tuzlukçu hattıyla birleştiriyoruz. Akşehir'de ev boşaltan ailelerden toplu alım ve ilçeye beyaz eşya teslimatı için önceden gün belirlemek yeterli.",
  },
  beysehir: {
    tier: "buyuk",
    neighbors: ["seydisehir", "huyuk", "derebucak", "doganhisar"],
    local:
      "Beyşehir'de göl kıyısındaki yazlık ve bağ evleri için sezon başı eşyalama, sezon sonu eşya satışı çok soruluyor. Bu dönemlerde Beyşehir rotasını erken doldurduğumuz için birkaç gün önceden yazmanızı öneririz.",
  },
  seydisehir: {
    tier: "buyuk",
    neighbors: ["beysehir", "derebucak", "ahirli", "meram"],
    local:
      "Seydişehir'de lojman ve site taşınmaları sık; tayini çıkan ailelerin eşyasını toplu alıyor, yeni gelenlere ekonomik beyaz eşya götürüyoruz. Lojman girişi için saat ve izin bilgisini önceden almamız yeterli.",
  },
  cumra: {
    tier: "buyuk",
    neighbors: ["karatay", "guneysinir", "karapinar"],
    local:
      "Çumra, mağazamıza en yakın ilçelerden; köy ve kasabalardaki müstakil evlere derin dondurucu ve büyük hacimli buzdolabı en çok istediğiniz ürünler. Çumra'ya teslimat ve eşya alımı çoğu zaman yarım günde biter.",
  },
  ilgin: {
    tier: "buyuk",
    neighbors: ["kadinhani", "aksehir", "tuzlukcu", "sarayonu"],
    local:
      "Ilgın'a otoyol bağlantısı sayesinde rahat ulaşıyoruz. Ilgın'da kaplıca bölgesindeki apart ve pansiyonların yenilediği eşyaları da alıyoruz; büyük adetli alımlarda yerinde bakıp toplu fiyat veriyoruz.",
  },
  kulu: {
    tier: "buyuk",
    neighbors: ["cihanbeyli", "yunak"],
    local:
      "Kulu, Ankara yoluna yakın ve bize en uzak büyük ilçelerden. Kulu'ya teslimat ve alımları Cihanbeyli hattıyla aynı güne planlayarak yol masrafını düşük tutuyoruz.",
  },
  karapinar: {
    tier: "buyuk",
    neighbors: ["eregli", "emirgazi", "cumra", "karatay"],
    local:
      "Karapınar'a Adana yolu üzerinden düzenli ulaşıyoruz. Karapınar'da tarım işçileri ve yeni ev kuranlar için ekonomik beyaz eşya, derin dondurucu ve klima en çok sorulan ürünler.",
  },
  cihanbeyli: {
    tier: "buyuk",
    neighbors: ["kulu", "yunak", "altinekin", "sarayonu"],
    local:
      "Cihanbeyli'de geniş müstakil evlerde derin dondurucu ve büyük buzdolabı ihtiyacı fazla. Cihanbeyli'ye Ankara yolu üzerinden gidiyor, alım ve teslimatı Kulu rotasıyla birleştiriyoruz.",
  },
  sarayonu: {
    tier: "buyuk",
    neighbors: ["selcuklu", "kadinhani", "ilgin", "cihanbeyli"],
    local:
      "Sarayönü, Selçuklu'nun hemen kuzeyinde; mağazamıza yakın olduğu için Sarayönü'nden gelen ürün ve alım taleplerine çoğu zaman aynı gün dönüyoruz.",
  },
  kadinhani: {
    tier: "buyuk",
    neighbors: ["sarayonu", "ilgin", "selcuklu"],
    local:
      "Kadınhanı, Afyon yolu üzerinde ve bize yakın; sabah yüklenen ürün öğlene kadar Kadınhanı'nda olabiliyor. İlçeden gelen tek parça buzdolabı ya da koltuk alımlarını da değerlendiriyoruz.",
  },
};

/** Diğer ilçeler için komşuluk (iç link ağı). */
const OTHER_NEIGHBORS: Record<string, string[]> = {
  akoren: ["meram", "cumra", "seydisehir"],
  altinekin: ["cihanbeyli", "karatay", "emirgazi"],
  bozkir: ["hadim", "ahirli", "seydisehir"],
  celtik: ["yunak", "kulu"],
  derbent: ["huyuk", "beysehir", "doganhisar"],
  derebucak: ["beysehir", "seydisehir"],
  doganhisar: ["aksehir", "beysehir", "huyuk"],
  emirgazi: ["karapinar", "eregli", "altinekin"],
  guneysinir: ["cumra", "bozkir", "akoren"],
  hadim: ["bozkir", "taskent"],
  halkapinar: ["eregli"],
  huyuk: ["beysehir", "derbent", "doganhisar"],
  taskent: ["hadim", "bozkir"],
  tuzlukcu: ["ilgin", "aksehir", "yunak"],
  yalihuyuk: ["seydisehir", "bozkir", "ahirli"],
  yunak: ["cihanbeyli", "kulu", "celtik", "tuzlukcu"],
  ahirli: ["seydisehir", "bozkir", "yalihuyuk"],
};

export const LOCAL_DISTRICTS: LocalDistrict[] = KONYA_DISTRICTS.map((d) => {
  const o = OVERRIDES[d.slug];
  const tier: DistrictTier = o?.tier ?? (d.central ? "merkez" : "diger");
  return {
    slug: d.slug,
    name: d.name,
    de: placeSuffix(d.name, "loc"),
    ye: dativeSuffix(d.name),
    dan: placeSuffix(d.name, "abl"),
    km: d.km,
    time: o?.time ?? approxTime(d.km),
    tier,
    neighbors: (o?.neighbors ?? OTHER_NEIGHBORS[d.slug] ?? ["karatay", "selcuklu", "meram"]).filter(
      (slug) => slug !== d.slug && KONYA_DISTRICTS.some((x) => x.slug === slug),
    ),
    local: o?.local ?? d.note,
    delivery:
      o?.delivery ??
      `${dativeSuffix(d.name)} teslimat ve eşya alımını rota günlerinde planlıyoruz; gün ve ücreti adresinizi duyunca netleştiriyoruz.`,
    neighborhoods: o?.neighborhoods ?? [],
  };
});

/** Merkez 3 ilçe önce, sonra büyük ilçeler, sonra diğerleri (mesafeye göre). */
const TIER_ORDER: Record<DistrictTier, number> = { merkez: 0, buyuk: 1, diger: 2 };
export const DISTRICTS_SORTED: LocalDistrict[] = [...LOCAL_DISTRICTS].sort(
  (a, b) =>
    TIER_ORDER[a.tier] - TIER_ORDER[b.tier] ||
    (a.tier === "merkez"
      ? ["selcuklu", "meram", "karatay"].indexOf(a.slug) - ["selcuklu", "meram", "karatay"].indexOf(b.slug)
      : a.km - b.km),
);

export const CENTRAL_DISTRICTS = DISTRICTS_SORTED.filter((d) => d.tier === "merkez");
/** İkinci el satış sayfaları yalnız bu ilçelerde üretilir (ince sayfa olmasın). */
export const SALE_DISTRICTS = DISTRICTS_SORTED.filter((d) => d.tier !== "diger");

export function findDistrict(slug: string): LocalDistrict | null {
  return LOCAL_DISTRICTS.find((d) => d.slug === slug) ?? null;
}

/** "mağazamıza yaklaşık 20 dakika (yaklaşık 9 km)" */
export function distancePhrase(d: LocalDistrict): string {
  return `mağazamıza ${d.time} (yaklaşık ${d.km} km)`;
}

/* ------------------------------------------------------------------ */
/* Ürün tipleri                                                        */
/* ------------------------------------------------------------------ */

export interface ProductType {
  slug: string;
  /** küçük harf, tekil: "buzdolabı" */
  name: string;
  /** başlık biçimi: "Buzdolabı" */
  title: string;
  /** Firestore kategori slug'ı */
  category: string;
  /** kategori bulunamazsa ürün adında aranacak kökler */
  keywords: string[];
  group: "beyaz-esya" | "mobilya" | "elektronik" | "ev-aletleri";
  /** alırken bakılacaklar (tipe özgü) */
  checklist: string[];
  /** ölçü notu */
  sizeNote: string;
}

export const PRODUCT_TYPES: ProductType[] = [
  {
    slug: "buzdolabi",
    name: "buzdolabı",
    title: "Buzdolabı",
    category: "buzdolabi",
    keywords: ["buzdolab", "no frost", "nofrost"],
    group: "beyaz-esya",
    checklist: [
      "Kompresör düzenli devreye giriyor ve sessiz çalışıyor mu?",
      "No-frost modelde arka duvarda buzlanma var mı?",
      "Kapı contaları her yerde tam kapatıyor mu?",
      "Hacim (litre) ve enerji sınıfı hanenize uygun mu?",
    ],
    sizeNote:
      "Buzdolabının arkasında ve üstünde birkaç santim hava payı bırakın. Taşımadan sonra cihazı birkaç saat dik bekletip öyle çalıştırın.",
  },
  {
    slug: "camasir-makinesi",
    name: "çamaşır makinesi",
    title: "Çamaşır Makinesi",
    category: "camasir-makinesi",
    keywords: ["çamaşır makine", "camasir makine"],
    group: "beyaz-esya",
    checklist: [
      "Sıkmada aşırı titreşim ya da yürüme var mı?",
      "Kazan dönerken rulmandan uğultu geliyor mu?",
      "Su alma ve tahliyede sızıntı var mı?",
      "Kapasite (kg) hane nüfusuna yetiyor mu?",
    ],
    sizeNote:
      "Standart çamaşır makinesi yaklaşık 60 cm genişliktedir. Banyo kapısını ve tezgâh altına girecekse yüksekliği ölçün.",
  },
  {
    slug: "bulasik-makinesi",
    name: "bulaşık makinesi",
    title: "Bulaşık Makinesi",
    category: "bulasik-makinesi",
    keywords: ["bulaşık makine", "bulasik makine"],
    group: "beyaz-esya",
    checklist: [
      "Pompa programın sonunda suyu tamamen boşaltıyor mu?",
      "Sepetler ve tekerlekleri sağlam mı?",
      "Rezistans suyu ısıtıyor, bulaşık kuru çıkıyor mu?",
      "Solo mu ankastre mi olduğu mutfağınıza uyuyor mu?",
    ],
    sizeNote:
      "Tezgâh altı modellerde genişlik genelde 60 ya da 45 cm'dir. Ankastre modellerde kapak paneli ölçüsünü de kontrol edin.",
  },
  {
    slug: "firin-ocak",
    name: "fırın ve ocak",
    title: "Fırın ve Ocak",
    category: "firin-ocak",
    keywords: ["fırın", "firin", "ocak", "set üstü", "mikrodalga"],
    group: "beyaz-esya",
    checklist: [
      "Termostat ayarlanan sıcaklığa çıkıyor mu?",
      "Fan, lamba ve zamanlayıcı çalışıyor mu?",
      "Ocak gözleri ve ateşleme sorunsuz mu?",
      "Doğalgaz ya da tüp dönüşümü gerekiyor mu?",
    ],
    sizeNote:
      "Ankastre fırınlarda dolap boşluğu genelde 56–60 cm'dir. Solo fırınlar 50 ya da 60 cm genişlikte olur.",
  },
  {
    slug: "televizyon",
    name: "televizyon",
    title: "Televizyon",
    category: "televizyon-elektronik",
    keywords: ["televizyon", "tv", "led tv", "smart tv"],
    group: "elektronik",
    checklist: [
      "Panelde ölü piksel, gölge ya da renk lekesi var mı?",
      "Uydu ve akıllı TV uygulamaları açılıyor mu?",
      "Kumanda ve ayaklar eksiksiz mi?",
      "HDMI ve USB girişleri sağlam mı?",
    ],
    sizeNote:
      "İzleme mesafesi kabaca ekran köşegeninin 1,5–2,5 katı olmalı. Duvara asılacaksa askı aparatının VESA ölçüsünü sorun.",
  },
  {
    slug: "koltuk-takimi",
    name: "koltuk takımı",
    title: "Koltuk Takımı",
    category: "koltuk-mobilya",
    keywords: ["koltuk", "kanepe", "köşe takım", "kose takim", "berjer"],
    group: "mobilya",
    checklist: [
      "İskelet sağlam mı, oturunca gıcırdıyor mu?",
      "Süngerler çökmüş mü?",
      "Kumaşta leke, yırtık ya da koku var mı?",
      "Yataklı modelde mekanizma rahat açılıyor mu?",
    ],
    sizeNote:
      "Üçlü koltuklar genelde 200–230 cm'dir. Kapıdan ve merdiven dönüşünden geçip geçmeyeceğini derinliğe göre ölçün.",
  },
  {
    slug: "masa-sandalye",
    name: "masa ve sandalye",
    title: "Masa ve Sandalye",
    category: "masa-sandalye",
    keywords: ["masa", "sandalye"],
    group: "mobilya",
    checklist: [
      "Masa ayakları sallanıyor mu?",
      "Sandalye oturumu ve bağlantıları sağlam mı?",
      "Tablada kabarma, çizik ya da su lekesi var mı?",
      "Açılır masada mekanizma rahat çalışıyor mu?",
    ],
    sizeNote:
      "Masanın çevresinde sandalye çekebilmek için her yandan yaklaşık 75 cm boşluk planlayın.",
  },
  {
    slug: "kucuk-ev-aletleri",
    name: "küçük ev aleti",
    title: "Küçük Ev Aletleri",
    category: "kucuk-ev-aletleri",
    keywords: ["süpürge", "supurge", "ütü", "utu", "blender", "tost", "çay makine", "kahve makine", "airfryer"],
    group: "ev-aletleri",
    checklist: [
      "Kablo ve fiş sağlam, ısınma yapıyor mu?",
      "Motor sesi normal mi, yanık kokusu var mı?",
      "Aksesuarlar (hazne, başlık, filtre) eksiksiz mi?",
      "Yedek parça ve filtre bulunabiliyor mu?",
    ],
    sizeNote:
      "Küçük ev aletlerinde ölçüden çok güç (watt) ve aksesuar önemlidir; ürün sayfasındaki teknik bilgiye bakın.",
  },
  {
    slug: "derin-dondurucu",
    name: "derin dondurucu",
    title: "Derin Dondurucu",
    category: "derin-dondurucu",
    keywords: ["derin dondurucu", "dondurucu", "sandık tipi"],
    group: "beyaz-esya",
    checklist: [
      "Kısa sürede −18 °C'ye iniyor mu?",
      "Çekmece ve kapaklar sağlam mı?",
      "Gövdede paslanma var mı?",
      "Sandık mı çekmeceli mi kullanımınıza uyuyor?",
    ],
    sizeNote:
      "Sandık tipte kapağın tam açılması için üstte boşluk bırakın. Garaj ya da depoya koyacaksanız havalandırma önemli.",
  },
  {
    slug: "klima",
    name: "klima",
    title: "Klima",
    category: "klima",
    keywords: ["klima", "btu"],
    group: "elektronik",
    checklist: [
      "Soğutma ve ısıtma yeterli, gaz basıncı normal mi?",
      "İç ünitede koku ya da damlama var mı?",
      "Dış ünite fanı sessiz çalışıyor mu?",
      "BTU değeri oda büyüklüğüne uyuyor mu?",
    ],
    sizeNote:
      "Kabaca 9.000 BTU 15–20 m², 12.000 BTU 20–30 m², 18.000 BTU 30–40 m² oda içindir. Montaj ayrıca planlanır.",
  },
];

export function findType(slug: string): ProductType | null {
  return PRODUCT_TYPES.find((t) => t.slug === slug) ?? null;
}

/* ------------------------------------------------------------------ */
/* Spot eş anlamlıları                                                 */
/* ------------------------------------------------------------------ */

/** Konya'da aynı anlamda kullanılan aramalar; metin şablonlarında dönüşümlü kullanılır. */
export const SPOT_SYNONYMS = [
  "spot eşya",
  "ikinci el eşya",
  "2. el eşya",
  "kullanılmış eşya",
  "spotçu",
  "spot mağazası",
] as const;

/* ------------------------------------------------------------------ */
/* URL'ler                                                             */
/* ------------------------------------------------------------------ */

export const spotPath = (district: string) => `/spot/${district}`;
export const salePath = (district: string, type: string) => `/ikinci-el/${district}-ikinci-el-${type}`;
export const buyPath = (district: string) => `/esya-alan/${district}-spot-esya-alanlar`;
export const movingPath = (district: string) => `/nakliye/${district}-evden-eve-nakliyat`;
export const categoryPath = (category: string) => `/kategori/${category}`;

export function parseSaleSlug(slug: string): { district: LocalDistrict; type: ProductType } | null {
  const match = /^([a-z]+)-ikinci-el-([a-z-]+)$/.exec(slug);
  if (!match) return null;
  const district = findDistrict(match[1]);
  const type = findType(match[2]);
  if (!district || !type || district.tier === "diger") return null;
  return { district, type };
}

export function parseBuySlug(slug: string): LocalDistrict | null {
  const match = /^([a-z]+)-spot-esya-alanlar$/.exec(slug);
  return match ? findDistrict(match[1]) : null;
}

export const allSpotPaths = () => DISTRICTS_SORTED.map((d) => spotPath(d.slug));
export const allSalePaths = () =>
  SALE_DISTRICTS.flatMap((d) => PRODUCT_TYPES.map((t) => salePath(d.slug, t.slug)));
export const allBuyPaths = () => DISTRICTS_SORTED.map((d) => buyPath(d.slug));

/* ------------------------------------------------------------------ */
/* Kararlı karma                                                       */
/* ------------------------------------------------------------------ */

/** FNV-1a: aynı sayfa hep aynı şablonu seçsin, sayfalar birbirinden farklı olsun. */
export function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h = Math.imul(h ^ input.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

/** Karmaya göre listeden bir öğe seç (offset ile aynı sayfada farklı seçimler). */
export function pick<T>(items: readonly T[], seed: string, offset = 0): T {
  return items[(stableHash(seed) + offset) % items.length];
}

/** İçerik tarihi: veri dosyası elle güncellenince değiştir ("Son güncelleme" en az bu). */
export const DATA_DATE = "2026-12-07";
