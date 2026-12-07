#!/usr/bin/env node
/**
 * Uğur Bey Spot — yerel emülatör tohum verisi.
 *
 * YALNIZCA Firebase emülatörlerine yazar (proje: demo-ugurbeyspot).
 * Canlı proje (ugurbeyspot-51329) ile hiçbir bağlantısı yoktur.
 *
 * Kullanım:
 *   npm run emu          # ayrı terminalde emülatörler
 *   npm run emu:seed     # bu betik
 *
 * Her çalıştırmada emülatördeki Firestore ve Auth verisi silinip baştan
 * yazılır (sabit belge kimlikleri, tekrar çalıştırmak güvenli).
 * --temizleme / --no-clear verilirse önce silme yapılmaz, sadece üzerine yazılır.
 *
 * Giriş: admin@test.local / Test12345!
 */

const PROJECT_ID = "demo-ugurbeyspot";
const PRODUCTION_PROJECT_ID = "ugurbeyspot-51329";

const DEFAULT_HOSTS = {
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8711",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9711",
  FIREBASE_STORAGE_EMULATOR_HOST: "127.0.0.1:9712",
};

function fail(tr, en) {
  console.error(`\n✖ ${tr}\n  ${en}\n`);
  process.exit(1);
}

/* ------------------------------------------------------------------ */
/* Güvenlik kontrolleri (firebase-admin yüklenmeden ÖNCE)              */
/* ------------------------------------------------------------------ */

for (const [key, value] of Object.entries(DEFAULT_HOSTS)) {
  if (!process.env[key]) process.env[key] = value;
}

for (const key of Object.keys(DEFAULT_HOSTS)) {
  const value = String(process.env[key] || "").trim();
  const host = value.replace(/^https?:\/\//, "").split(":")[0];
  if (!value) {
    fail(`${key} tanımlı değil; betik yalnız emülatöre yazar.`, `${key} is not set; this script only writes to emulators.`);
  }
  if (!["127.0.0.1", "localhost", "0.0.0.0", "::1", "[::1]"].includes(host)) {
    fail(
      `${key}=${value} yerel bir adres değil. Güvenlik için durduruldu.`,
      `${key}=${value} is not a local address. Refusing to run.`,
    );
  }
}

for (const key of ["GCLOUD_PROJECT", "GOOGLE_CLOUD_PROJECT", "FIREBASE_PROJECT_ID", "NEXT_PUBLIC_FIREBASE_PROJECT_ID"]) {
  const value = process.env[key];
  if (value && value !== PROJECT_ID) {
    fail(
      `${key}=${value} ayarlı. Bu betik yalnız ${PROJECT_ID} projesinde çalışır.`,
      `${key}=${value} is set. This script only runs against ${PROJECT_ID}.`,
    );
  }
}

if (process.env.FIREBASE_CONFIG && process.env.FIREBASE_CONFIG.includes(PRODUCTION_PROJECT_ID)) {
  fail("FIREBASE_CONFIG canlı projeyi gösteriyor.", "FIREBASE_CONFIG points at the production project.");
}

if (!PROJECT_ID.startsWith("demo-")) {
  fail("Proje kimliği demo- ile başlamalı.", "Project id must start with demo-.");
}

process.env.GCLOUD_PROJECT = PROJECT_ID;

const { initializeApp, getApps } = await import("firebase-admin/app");
const { getAuth } = await import("firebase-admin/auth");
const { getFirestore, Timestamp } = await import("firebase-admin/firestore");

const app = getApps()[0] || initializeApp({ projectId: PROJECT_ID });

if (app.options.projectId !== PROJECT_ID) {
  fail("Admin SDK farklı bir projeyle başlatıldı.", "Admin SDK initialised with a different project id.");
}

const db = getFirestore(app);
const auth = getAuth(app);

const FIRESTORE_HOST = process.env.FIRESTORE_EMULATOR_HOST;
const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const SHOULD_CLEAR = !process.argv.includes("--temizleme") && !process.argv.includes("--no-clear");

/* ------------------------------------------------------------------ */
/* Yardımcılar                                                         */
/* ------------------------------------------------------------------ */

const NOW = Date.now();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** n gün (+ saat/dakika) önce, ISO metni */
function ago(days, hours = 0, minutes = 0) {
  return new Date(NOW - days * DAY - hours * HOUR - minutes * MIN).toISOString();
}

function ts(iso) {
  return Timestamp.fromDate(new Date(iso));
}

function istanbulDate(date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function pathKey(path) {
  return Buffer.from(path, "utf8").toString("base64url");
}

function img(id, url, alt, sortOrder = 0, width = 1254, height = 1254) {
  return { id, url, storagePath: "", alt, width, height, sortOrder };
}

function seo(title, description, keywords) {
  return { title, description, keywords, noIndex: false };
}

async function checkEmulator(url, label) {
  try {
    await fetch(url, { method: "GET" });
  } catch {
    fail(
      `${label} emülatörüne ulaşılamadı (${url}). Önce "npm run emu" çalıştırın.`,
      `Could not reach the ${label} emulator (${url}). Start it with "npm run emu".`,
    );
  }
}

async function clearEmulators() {
  const headers = { Authorization: "Bearer owner" };
  const fsRes = await fetch(
    `http://${FIRESTORE_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`,
    { method: "DELETE", headers },
  );
  if (!fsRes.ok) throw new Error(`Firestore temizlenemedi: HTTP ${fsRes.status}`);
  const authRes = await fetch(
    `http://${AUTH_HOST}/emulator/v1/projects/${PROJECT_ID}/accounts`,
    { method: "DELETE", headers },
  );
  if (!authRes.ok) throw new Error(`Auth temizlenemedi: HTTP ${authRes.status}`);
}

const counts = {};
let batch = db.batch();
let batchSize = 0;

async function put(path, data) {
  batch.set(db.doc(path), data);
  batchSize += 1;
  const collectionPath = path.split("/").slice(0, -1).join("/").replace(/\/[^/]+\/messages$/, "/*/messages");
  counts[collectionPath] = (counts[collectionPath] || 0) + 1;
  if (batchSize >= 400) await flush();
}

async function flush() {
  if (batchSize === 0) return;
  await batch.commit();
  batch = db.batch();
  batchSize = 0;
}

async function upsertUser({ uid, email, password, displayName, emailVerified = true, phoneNumber }) {
  try {
    await auth.deleteUser(uid);
  } catch {
    /* yoksa sorun değil */
  }
  try {
    const existing = await auth.getUserByEmail(email);
    await auth.deleteUser(existing.uid);
  } catch {
    /* yoksa sorun değil */
  }
  await auth.createUser({ uid, email, password, displayName, emailVerified, ...(phoneNumber ? { phoneNumber } : {}) });
}

/* ------------------------------------------------------------------ */
/* Başlat                                                              */
/* ------------------------------------------------------------------ */

await checkEmulator(`http://${FIRESTORE_HOST}/`, "Firestore");
await checkEmulator(`http://${AUTH_HOST}/`, "Auth");

if (SHOULD_CLEAR) {
  await clearEmulators();
}

/* ------------------------------------------------------------------ */
/* Kullanıcılar: admin + müşteriler                                    */
/* ------------------------------------------------------------------ */

const ADMIN = {
  uid: "test-admin-ugurbey",
  email: "admin@test.local",
  password: "Test12345!",
  displayName: "Uğur Bey (Test)",
};

await upsertUser(ADMIN);

await put(`admins/${ADMIN.uid}`, {
  uid: ADMIN.uid,
  email: ADMIN.email,
  displayName: ADMIN.displayName,
  role: "super_admin",
  status: "active",
  createdAt: ago(45),
  updatedAt: ago(0, 2),
  lastLoginAt: ago(0, 2),
});

const CUSTOMERS = [
  { uid: "test-musteri-ayse", fullName: "Ayşe Yılmaz", email: "ayse@test.local", phone: "0532 418 22 90", district: "Selçuklu", createdAt: ago(28) },
  { uid: "test-musteri-mehmet", fullName: "Mehmet Öztürk", email: "mehmet@test.local", phone: "0544 310 77 15", district: "Meram", createdAt: ago(19) },
  { uid: "test-musteri-ilkay", fullName: "İlkay Güneş Çağlar", email: "ilkay@test.local", phone: "0505 902 13 48", createdAt: ago(6) },
];

for (const customer of CUSTOMERS) {
  await upsertUser({ uid: customer.uid, email: customer.email, password: ADMIN.password, displayName: customer.fullName });
  await put(`customers/${customer.uid}`, {
    uid: customer.uid,
    fullName: customer.fullName,
    email: customer.email,
    phone: customer.phone,
    ...(customer.district ? { district: customer.district } : {}),
    createdAt: customer.createdAt,
    updatedAt: customer.createdAt,
  });
}

/* ------------------------------------------------------------------ */
/* Kategoriler                                                         */
/* ------------------------------------------------------------------ */

const CATEGORY_ROWS = [
  ["Buzdolabı", "buzdolabi", "Konya'da ikinci el ve spot buzdolabı seçeneklerini inceleyin.", 1, "active"],
  ["Çamaşır Makinesi", "camasir-makinesi", "Konya'da ikinci el ve spot çamaşır makinesi seçeneklerini inceleyin.", 2, "active"],
  ["Bulaşık Makinesi", "bulasik-makinesi", "Konya'da ikinci el ve spot bulaşık makinesi seçeneklerini inceleyin.", 3, "active"],
  ["Fırın ve Ocak", "firin-ocak", "İkinci el fırın, ocak ve pişirme ürünlerini keşfedin.", 4, "active"],
  ["Televizyon ve Elektronik", "televizyon-elektronik", "İkinci el televizyon ve elektronik ürün seçeneklerini keşfedin.", 5, "active"],
  ["Koltuk ve Mobilya", "koltuk-mobilya", "Konya'da ikinci el koltuk ve ev mobilyası seçeneklerini inceleyin.", 6, "active"],
  ["Masa ve Sandalye", "masa-sandalye", "İkinci el yemek masası, mutfak masası ve sandalye seçeneklerini inceleyin.", 7, "active"],
  ["Küçük Ev Aletleri", "kucuk-ev-aletleri", "İkinci el ve spot küçük ev aletlerini avantajlı fiyatlarla keşfedin.", 8, "active"],
  ["Klima", "klima", "Konya'da ikinci el ve spot klima seçeneklerini keşfedin (sezon dışı, pasif).", 9, "passive"],
];

const CATEGORIES = {};

for (const [index, [name, slug, description, sortOrder, status]] of CATEGORY_ROWS.entries()) {
  const id = `kat-${slug}`;
  const createdAt = ago(40 - index);
  CATEGORIES[slug] = { id, name, slug };
  await put(`categories/${id}`, {
    name,
    slug,
    description,
    image: img(`category-${slug}`, `/images/categories/${slug}.jpg`, `${name} kategorisi - Uğur Bey Spot Konya`),
    status,
    sortOrder,
    seo: seo(`${name} | Konya İkinci El ve Spot Ürünler`, description, [
      `${name} Konya`,
      `ikinci el ${name.toLocaleLowerCase("tr-TR")}`,
      `spot ${name.toLocaleLowerCase("tr-TR")}`,
      "Uğur Bey Spot",
    ]),
    createdAt,
    updatedAt: createdAt,
  });
}

/* ------------------------------------------------------------------ */
/* Ürünler (24)                                                        */
/* ------------------------------------------------------------------ */

// [başlık, slug, kategori, fiyat, eskiFiyat|null, durum, stok, öneÇıkan, yeni, görselVar, günÖnce, specs]
const PRODUCT_ROWS = [
  ["Arçelik 570 lt No-Frost Buzdolabı", "arcelik-570-lt-no-frost-buzdolabi", "buzdolabi", 14500, 17900, "active", "in_stock", true, true, true, 0.3, [["Marka", "Arçelik"], ["Hacim", "570 lt"], ["Enerji sınıfı", "A+"]]],
  ["Beko 9 kg Çamaşır Makinesi", "beko-9-kg-camasir-makinesi", "camasir-makinesi", 8750, null, "active", "in_stock", true, false, true, 1, [["Marka", "Beko"], ["Kapasite", "9 kg"], ["Devir", "1200"]]],
  ["Bosch Serie 4 Bulaşık Makinesi", "bosch-serie-4-bulasik-makinesi", "bulasik-makinesi", 9900, 11500, "active", "low_stock", true, true, true, 1.5, [["Marka", "Bosch"], ["Program", "6"], ["Garanti", "Yok"]]],
  ["Vestel 55\" 4K Smart Televizyon", "vestel-55-4k-smart-televizyon", "televizyon-elektronik", 12250, null, "active", "in_stock", true, false, true, 2, [["Ekran", "55 inç"], ["Çözünürlük", "4K UHD"]]],
  ["Çekyatlı 3+3+1 Koltuk Takımı (Gri)", "cekyatli-3-3-1-koltuk-takimi-gri", "koltuk-mobilya", 16500, 21000, "active", "in_stock", true, false, true, 3, [["Renk", "Antrasit gri"], ["Durum", "Çok iyi"]]],
  ["Ahşap Yemek Masası + 6 Sandalye", "ahsap-yemek-masasi-6-sandalye", "masa-sandalye", 7400, null, "active", "in_stock", false, true, true, 3.5, [["Malzeme", "Masif kayın"], ["Ölçü", "180 x 90 cm"]]],
  ["Siemens Ankastre Fırın", "siemens-ankastre-firin", "firin-ocak", 6300, null, "active", "low_stock", false, false, true, 4, [["Marka", "Siemens"], ["Tip", "Ankastre"]]],
  ["Profilo Çamaşır Makinesi 7 kg", "profilo-camasir-makinesi-7-kg", "camasir-makinesi", 5200, null, "active", "in_stock", false, false, true, 5, [["Marka", "Profilo"], ["Kapasite", "7 kg"]]],
  ["Samsung Side by Side Buzdolabı — Su Pınarlı, İnox Kasa, Neredeyse Hiç Kullanılmamış, Faturalı ve Garantili Spot Ürün", "samsung-side-by-side-buzdolabi-su-pinarli-inox", "buzdolabi", 32900, 38500, "active", "in_stock", true, true, true, 5.5, [["Marka", "Samsung"], ["Hacim", "617 lt"], ["Not", "Fatura mevcut, garanti 8 ay"]]],
  ["Philips Buharlı Ütü", "philips-buharli-utu", "kucuk-ev-aletleri", 650, null, "active", "in_stock", false, false, false, 6, [["Marka", "Philips"]]],
  ["Arzum Okka Türk Kahvesi Makinesi", "arzum-okka-turk-kahvesi-makinesi", "kucuk-ev-aletleri", 1450, 1900, "active", "in_stock", false, true, true, 7, [["Marka", "Arzum"]]],
  ["İstikbal Baza + Yatak (160x200)", "istikbal-baza-yatak-160x200", "koltuk-mobilya", 6900, null, "active", "in_stock", false, false, true, 8, [["Ölçü", "160 x 200"], ["Marka", "İstikbal"]]],
  ["LG 43\" Full HD Televizyon", "lg-43-full-hd-televizyon", "televizyon-elektronik", 5800, null, "sold_out", "out_of_stock", false, false, true, 9, [["Ekran", "43 inç"]]],
  ["Regal Derin Dondurucu 5 Çekmeceli", "regal-derin-dondurucu-5-cekmeceli", "buzdolabi", 4200, null, "sold_out", "out_of_stock", false, false, true, 10, [["Çekmece", "5"]]],
  ["Grundig Bulaşık Makinesi", "grundig-bulasik-makinesi", "bulasik-makinesi", 5600, null, "sold_out", "out_of_stock", false, false, false, 11, [["Marka", "Grundig"]]],
  ["Köşe Koltuk L Model (Krem)", "kose-koltuk-l-model-krem", "koltuk-mobilya", 11900, 13500, "sold_out", "out_of_stock", true, false, true, 12, [["Renk", "Krem"]]],
  ["Mutfak Masası 4 Sandalyeli", "mutfak-masasi-4-sandalyeli", "masa-sandalye", 2900, null, "active", "in_stock", false, false, true, 13, [["Ölçü", "120 x 75 cm"]]],
  ["Fakir Dikey Süpürge", "fakir-dikey-supurge", "kucuk-ev-aletleri", 1750, null, "active", "low_stock", false, false, false, 14, [["Marka", "Fakir"]]],
  ["Altus Set Üstü Ocak (4 Gözlü)", "altus-set-ustu-ocak-4-gozlu", "firin-ocak", 1850, null, "active", "in_stock", false, false, true, 15, [["Göz", "4"]]],
  ["Toshiba Mikrodalga Fırın", "toshiba-mikrodalga-firin", "firin-ocak", 2100, null, "passive", "in_stock", false, false, true, 16, [["Marka", "Toshiba"]]],
  ["Sony Ses Sistemi (Taslak)", "sony-ses-sistemi-taslak", "televizyon-elektronik", 0, null, "passive", "out_of_stock", false, false, false, 18, []],
  ["Bellona Gardırop 3 Kapaklı", "bellona-gardirop-3-kapakli", "koltuk-mobilya", 4800, null, "passive", "in_stock", false, false, true, 21, [["Kapak", "3"], ["Renk", "Ceviz"]]],
  ["Electrolux 8 kg Kurutma Makinesi", "electrolux-8-kg-kurutma-makinesi", "camasir-makinesi", 9250, null, "active", "in_stock", false, false, false, 25, [["Kapasite", "8 kg"]]],
  ["Daikin 12000 BTU Inverter Klima", "daikin-12000-btu-inverter-klima", "klima", 13400, 15900, "active", "in_stock", false, false, true, 29, [["Kapasite", "12000 BTU"], ["Gaz", "R32"]]],
];

const PRODUCTS = [];

for (const [index, row] of PRODUCT_ROWS.entries()) {
  const [title, slug, catSlug, price, compareAtPrice, status, stockStatus, featured, isNew, hasImages, daysAgo, specs] = row;
  const category = CATEGORIES[catSlug];
  const id = `urun-${String(index + 1).padStart(2, "0")}`;
  const createdAt = ago(Math.floor(daysAgo), Math.round((daysAgo % 1) * 24), index);
  const images = hasImages
    ? [
        img(`${id}-1`, `/images/categories/${catSlug}.jpg`, `${title} - Uğur Bey Spot Konya`, 0),
        ...(index % 3 === 0
          ? [img(`${id}-2`, "/images/store/ugurbey-spot-magaza-ic-gorunus.jpg", `${title} mağazada`, 1, 1774, 887)]
          : []),
      ]
    : [];
  const shortDescription =
    status === "passive" && price === 0
      ? ""
      : `Konya mağazamızda, kontrol edilmiş ${category.name.toLocaleLowerCase("tr-TR")} ürünü. Yerinde görebilir, hızlı teklif alabilirsiniz.`;

  const product = {
    title,
    slug,
    categoryId: category.id,
    categoryName: category.name,
    shortDescription,
    description: shortDescription
      ? `${title}, Uğur Bey Spot güvencesiyle satışta. Ürün mağazamızda test edildi; temizliği ve bakımı yapıldı.\n\nKonya içi teslimat ve kurulum için bizimle iletişime geçin.`
      : "",
    price,
    compareAtPrice,
    status,
    stockStatus,
    featured,
    isNew,
    images,
    specifications: specs.map(([name, value], specIndex) => ({
      id: `${id}-spec-${specIndex + 1}`,
      name,
      value,
      sortOrder: specIndex,
    })),
    seo: seo(`${title.slice(0, 60)} | Uğur Bey Spot Konya`, shortDescription || title, [category.name, "Konya spot", "ikinci el"]),
    createdAt,
    updatedAt: createdAt,
  };

  PRODUCTS.push({ id, ...product });
  await put(`products/${id}`, product);
}

const activeProducts = PRODUCTS.filter((item) => item.status === "active");

/* ------------------------------------------------------------------ */
/* Bannerlar (3)                                                       */
/* ------------------------------------------------------------------ */

const BANNERS = [
  {
    id: "banner-kis-firsatlari",
    title: "Kış Fırsatları: Beyaz Eşyada Spot Fiyatlar",
    description: "Buzdolabı, çamaşır ve bulaşık makinelerinde mağazaya özel indirimler. Konya içi teslimat bizden.",
    button: { label: "Beyaz Eşyaları Gör", href: "/kategori/buzdolabi", target: "_self" },
    desktopImage: img("banner-kis-desktop", "/images/spot/ikinci-el-beyaz-esya.jpg", "İkinci el beyaz eşya fırsatları", 0),
    mobileImage: img("banner-kis-mobile", "/images/whatsapp-catalog/beyaz-esya.png", "Beyaz eşya fırsatları mobil", 0, 1080, 1080),
    status: "active",
    sortOrder: 1,
    createdAt: ago(12),
  },
  {
    id: "banner-esyani-sat",
    title: "Eşyanı Sat, Aynı Gün Nakit Teklif Al",
    description: "Kullanmadığınız koltuk, beyaz eşya ve elektroniği fotoğrafla gönderin; ekibimiz yerinde değerlendirsin.",
    button: { label: "Eşyanı Sat", href: "/esyani-sat", target: "_self" },
    desktopImage: img("banner-sat-desktop", "/images/spot/ikinci-el-koltuk.jpg", "İkinci el koltuk alımı", 0),
    status: "active",
    sortOrder: 2,
    createdAt: ago(9),
  },
  {
    id: "banner-yaz-klima",
    title: "Klima Sezonu (Pasif)",
    description: "Yaz kampanyası — sezon dışı olduğu için pasif.",
    button: { label: "Klimalar", href: "/kategori/klima", target: "_blank" },
    status: "passive",
    sortOrder: 3,
    createdAt: ago(30),
  },
];

for (const { id, ...banner } of BANNERS) {
  await put(`banners/${id}`, { ...banner, updatedAt: banner.createdAt });
}

/* ------------------------------------------------------------------ */
/* Tekil içerikler: homepage/main, about/main, site_settings/*         */
/* ------------------------------------------------------------------ */

const HERO_IMAGES = [
  img("spot-magaza-vitrini", "/images/spot/konya-ikinci-el-esya-magazasi.jpg", "Konya Uğur Bey Spot ikinci el mobilya ve beyaz eşya mağazası", 1, 1536, 1024),
  img("ikinci-el-koltuk", "/images/spot/ikinci-el-koltuk.jpg", "Konya'da satışa sunulan temiz ikinci el koltuk", 2),
  img("ikinci-el-beyaz-esya", "/images/spot/ikinci-el-beyaz-esya.jpg", "İkinci el buzdolabı çamaşır makinesi ve televizyon", 3),
];

const trust = (id, title, description, icon, sortOrder, status = "active") => ({ id, title, description, icon, sortOrder, status });

await put("homepage/main", {
  hero: {
    eyebrow: "UĞUR BEY SPOT · KONYA",
    title: "Konya'da İkinci El Eşya.",
    highlightedText: "Doğru Ürün, Doğru Fiyat.",
    description: "İkinci el mobilya, beyaz eşya, elektronik ve ev eşyalarında güncel seçenekleri keşfedin; eşyanızı satmak için hızlı teklif alın.",
    primaryButton: { label: "Ürünleri Keşfet", href: "/urunler", target: "_self" },
    secondaryButton: { label: "Eşyanı Sat", href: "/esyani-sat", target: "_self" },
    images: HERO_IMAGES,
    status: "active",
  },
  trustItems: [
    trust("genis-urun", "Seçilmiş İkinci El Ürünler", "Mobilyadan beyaz eşyaya güncel ürün seçenekleri.", "package", 1),
    trust("avantajli-fiyat", "Konya'da Avantajlı Fiyat", "Bütçenize uygun ikinci el ve spot alternatifleri.", "badge-percent", 2),
    trust("guvenilir-alisveris", "Güvenilir Alışveriş", "Gerçek mağaza, doğrudan iletişim ve şeffaf süreç.", "shield-check", 3),
    trust("hizli-iletisim", "Hızlı İletişim", "WhatsApp'tan dakikalar içinde dönüş.", "message-circle", 4),
  ],
  categoriesSection: { eyebrow: "KATEGORİLER", title: "İhtiyacınıza Göre Keşfedin", description: "İkinci el mobilya, beyaz eşya, elektronik ve ev ürünlerine kategorilerden hızla ulaşın." },
  featuredProductsSection: { eyebrow: "SEÇKİ", title: "Öne Çıkan Ürünler", description: "Konya mağazamızda satışta olan öne çıkan ikinci el ve spot ürünler." },
  campaignSection: { eyebrow: "FIRSATLAR", title: "Güncel Seçenekleri Kaçırmayın" },
  whyUsSection: {
    eyebrow: "NEDEN BİZ?",
    title: "Alışverişte Daha Net, Daha Ulaşılabilir Bir Deneyim",
    description: "Ürün çeşitliliğini hızlı iletişim ve Konya mağaza güveniyle bir araya getiriyoruz.",
    items: [
      trust("urun-secimi", "Ürün Seçeneği", "Farklı ihtiyaçlara hitap eden geniş ürün grupları.", "layers", 1),
      trust("dogrudan-iletisim", "Doğrudan İletişim", "Ürün hakkında hızlıca bilgi alabileceğiniz iletişim.", "phone", 2),
      trust("magaza-guveni", "Mağaza Güveni", "Gerçek mağaza deneyimi ve ulaşılabilir hizmet.", "store", 3),
    ],
  },
  storeSection: {
    eyebrow: "MAĞAZAMIZ",
    title: "Konya'da Ziyaret Edebileceğiniz Gerçek Bir Spot Mağaza",
    description: "Ürünlerimizi inceleyin, güncel stok bilgisi alın ve Karatay'daki mağazamıza gelerek seçenekleri yakından görün.",
    image: HERO_IMAGES[0],
    address: "Erenler Mahallesi, Keçeciler Caddesi No: 249, Karatay / Konya",
    workingHoursText: "Pazartesi – Cumartesi 09:00 – 19:30 · Pazar kapalı",
    directionsButton: { label: "Yol Tarifi Al", href: "https://www.google.com/maps/search/?api=1&query=U%C4%9Furbey%20Spot", target: "_blank" },
    status: "active",
  },
  socialSection: {
    eyebrow: "SOSYAL MEDYA",
    title: "Bizi Sosyal Medyada Takip Edin",
    description: "Yeni gelen ürünleri ve mağazadan güncel paylaşımları takip edin.",
    gallery: [
      img("sosyal-1", "/images/store/ugurbey-spot-magaza-ic-gorunus.jpg", "Mağaza içi", 1, 1774, 887),
      img("sosyal-2", "/images/store/ugurbey-spot-konya-magaza-dis-gorunus.jpg", "Mağaza dış görünüş", 2, 1448, 1086),
      img("sosyal-3", "/images/whatsapp-catalog/mobilya.png", "Mobilya kataloğu", 3, 1080, 1080),
      img("sosyal-4", "/images/whatsapp-catalog/elektronik.png", "Elektronik kataloğu", 4, 1080, 1080),
    ],
    button: { label: "Instagram'da Takip Et", href: "https://instagram.com/ugurbeyspot", target: "_blank" },
    status: "active",
  },
  finalCta: {
    eyebrow: "HIZLI İLETİŞİM",
    title: "İkinci El Eşya Almak veya Satmak İçin Bize Yazın",
    description: "Eşyanız için teklif almak veya güncel ürünleri sormak üzere bizimle doğrudan iletişime geçin.",
    primaryButton: { label: "WhatsApp'tan Sor", href: "/iletisim", target: "_self" },
    secondaryButton: { label: "Bizi Arayın", href: "tel:+905520715689", target: "_self" },
    status: "active",
  },
  updatedAt: ago(2),
});

await put("about/main", {
  hero: {
    eyebrow: "HAKKIMIZDA",
    title: "İhtiyacınız Olan Ürünü, Doğru Seçenekle Buluşturuyoruz.",
    description: "Uğur Bey Spot olarak ürün çeşitliliğini, ulaşılabilir iletişimi ve mağaza güvenini tek noktada sunuyoruz.",
    image: img("ugurbey-spot-magaza-ic-gorunus", "/images/store/ugurbey-spot-magaza-ic-gorunus.jpg", "Uğur Bey Spot mağaza iç görünüşü", 1, 1774, 887),
  },
  story: {
    eyebrow: "BİZİM HİKÂYEMİZ",
    title: "Konya'da Güvenilir İkinci El Alışveriş İçin",
    paragraphs: [
      "2014'te Karatay'da küçük bir dükkânla başladık; bugün ikinci el mobilya, beyaz eşya ve elektronikte Konya'nın bilinen spotçularından biriyiz.",
      "Aldığımız her ürünü test ediyor, temizliyor ve dürüstçe anlatıyoruz. Müşterimiz eve götürdüğü üründen emin olmalı.",
      "Şehir içi teslimat, kurulum ve eski eşya alımıyla süreci tek elden yönetiyoruz.",
    ],
    image: img("ugurbey-konya-magaza-dis-gorunus", "/images/store/ugurbey-spot-konya-magaza-dis-gorunus.jpg", "Konya Uğur Bey Spot mağazasının dış görünüşü", 1, 1448, 1086),
  },
  values: {
    eyebrow: "DEĞERLERİMİZ",
    title: "Her Temasta Aynı Yaklaşım",
    description: "İşimizi günlük satışın ötesinde, uzun vadeli güven ilişkisi olarak görüyoruz.",
    items: [
      { id: "guven", title: "Güven", description: "Açık iletişim ve ulaşılabilir mağaza anlayışı.", icon: "shield-check", sortOrder: 1 },
      { id: "ulasilebilirlik", title: "Ulaşılabilirlik", description: "Sorularınıza hızlı ve doğrudan yanıt.", icon: "message-circle", sortOrder: 2 },
      { id: "urun-cesitliligi", title: "Ürün Çeşitliliği", description: "Farklı ihtiyaçlara yönelik geniş seçenekler.", icon: "package", sortOrder: 3 },
      { id: "musteri-memnuniyeti", title: "Müşteri Memnuniyeti", description: "Süreç boyunca anlaşılır ve çözüm odaklı yaklaşım.", icon: "heart-handshake", sortOrder: 4 },
    ],
  },
  statistics: {
    eyebrow: "RAKAMLARLA BİZ",
    title: "Gerçek Verilerle Büyüyen Bir Mağaza",
    items: [
      { id: "yillik-deneyim", value: 12, suffix: "+", label: "Yıllık Deneyim", sortOrder: 1 },
      { id: "urun-secenegi", value: 500, suffix: "+", label: "Ürün Seçeneği", sortOrder: 2 },
      { id: "mutlu-musteri", value: 3200, suffix: "+", label: "Mutlu Müşteri", sortOrder: 3 },
      { id: "urun-kategorisi", value: 20, suffix: "+", label: "Ürün Kategorisi", sortOrder: 4 },
    ],
  },
  gallery: {
    eyebrow: "MAĞAZAMIZ",
    title: "Bizi Yakından Tanıyın",
    description: "Mağazamızdan kareleri ve ürün alanlarımızı keşfedin.",
    images: [
      img("galeri-1", "/images/store/ugurbey-spot-magaza-ic-gorunus.jpg", "Mağaza içi", 1, 1774, 887),
      img("galeri-2", "/images/spot/konya-ikinci-el-esya-magazasi.jpg", "Ürün alanı", 2, 1536, 1024),
      img("galeri-3", "/images/spot/ikinci-el-koltuk.jpg", "Koltuk bölümü", 3),
    ],
  },
  seo: seo(
    "Konya Spot Eşya Uzmanı – Hakkımızda | Uğur Bey Spot",
    "Konya'da ikinci el eşya alım satımında güvenilir adres Uğur Bey Spot.",
    ["Uğur Bey Spot hakkında", "Konya spot mağaza", "Konya ikinci el eşya mağazası"],
  ),
  updatedAt: ago(5),
});

const workingHours = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"].map((dayLabel, index) => ({
  id: `gun-${index + 1}`,
  dayLabel,
  ...(index === 6 ? {} : { openingTime: "09:00", closingTime: index === 5 ? "18:00" : "19:30" }),
  isClosed: index === 6,
  sortOrder: index + 1,
}));

const pageSeo = {
  home: seo("Konya Spot Eşya | İkinci El Eşya – Uğur Bey Spot", "Konya'nın güvenilir spot mağazası Uğur Bey Spot'ta ikinci el mobilya, beyaz eşya ve elektronik alım satımı.", ["Konya spot", "Konya ikinci el eşya", "Uğur Bey Spot"]),
  about: seo("Hakkımızda | Uğur Bey Spot", "Konya'da ikinci el eşya alım satımında güvenilir adres.", ["Uğur Bey Spot hakkında"]),
  products: seo("Konya Spot Ürünler – İkinci El Mobilya ve Beyaz Eşya", "Konya'da satışa sunulan ikinci el ürünler.", ["Konya spot ürünler", "ikinci el beyaz eşya Konya"]),
  contact: seo("İletişim – Adres, Telefon | Uğur Bey Spot", "Uğur Bey Spot iletişim bilgileri ve yol tarifi.", ["Uğur Bey Spot iletişim"]),
};

await put("site_settings/global", {
  branding: { siteName: "Uğur Bey Spot", shortName: "Uğur Bey Spot", slogan: "Doğru ürün. Doğru fiyat." },
  header: {
    navLabels: { home: "Ana Sayfa", about: "Hakkımızda", products: "Ürünler", contact: "İletişim" },
    primaryCtaLabel: "Hızlı Teklif",
    primaryCtaHref: "/iletisim",
    showAuthButtons: true,
  },
  contact: {
    phone: "0552 071 56 89",
    whatsapp: "905520715689",
    email: "info@ugurbeyspot.com",
    address: "Erenler Mahallesi, Keçeciler Caddesi No: 249",
    city: "Konya",
    district: "Karatay",
    postalCode: "42030",
    googleMapsUrl: "https://www.google.com/maps/search/?api=1&query=U%C4%9Furbey%20Spot",
    socialLinks: [
      { platform: "instagram", label: "Instagram", url: "https://instagram.com/ugurbeyspot", status: "active" },
      { platform: "facebook", label: "Facebook", url: "https://facebook.com/ugurbeyspot", status: "active" },
      { platform: "tiktok", label: "TikTok", url: "https://tiktok.com/@ugurbeyspot", status: "passive" },
    ],
    workingHours,
    updatedAt: ago(3),
  },
  seo: {
    defaultSeo: pageSeo.home,
    homepageSeo: pageSeo.home,
    aboutSeo: pageSeo.about,
    productsSeo: pageSeo.products,
    contactSeo: pageSeo.contact,
  },
  announcement: { text: "Konya içi ücretsiz teslimat — 5.000 TL ve üzeri alışverişlerde!", href: "/urunler", status: "active" },
  footer: {
    quickLinksTitle: "Sayfalar",
    contactTitle: "İletişim",
    storeTitle: "Mağaza",
    description: "Konya'da ikinci el mobilya, beyaz eşya ve elektronik alım satımı.",
    copyrightText: "Uğur Bey Spot. Tüm hakları saklıdır.",
    bottomNote: "Uğur Bey Spot dijital mağaza deneyimi.",
    legalLinks: [
      { id: "kvkk", label: "KVKK", href: "/kvkk-aydinlatma-metni" },
      { id: "gizlilik", label: "Gizlilik", href: "/gizlilik-politikasi" },
      { id: "kullanim-kosullari", label: "Kullanım Koşulları", href: "/kullanim-kosullari" },
    ],
  },
  updatedAt: ago(3),
});

await put("site_settings/global_control_center", {
  branding: {
    logoMode: "image",
    logoUrl: "/branding/ugurbey-mark-512.png",
    logoStoragePath: "",
    logoAlt: "Uğur Bey Spot",
    monogram: "UB",
    siteName: "Uğur Bey Spot",
    slogan: "Spot Ürünler · Güncel Seçkiler",
    accentColor: "#e2b100",
  },
  integrations: {
    ga4: { enabled: false, measurementId: "" },
    gtm: { enabled: false, containerId: "", consentCategory: "analytics" },
    metaPixel: { enabled: false, pixelId: "" },
  },
  maintenance: {
    enabled: false,
    allowAdminBypass: true,
    eyebrow: "KISA BİR ARA",
    title: "Mağazamızı daha iyi bir deneyim için yeniliyoruz.",
    description: "Planlı bir çalışma yürütüyoruz. Çok yakında yeniden buradayız.",
    statusText: "Planlı bakım çalışması",
    estimatedEndText: "",
    showContactButton: true,
    contactButtonLabel: "Bizimle İletişime Geçin",
    contactButtonHref: "/iletisim",
  },
  business: {
    phone: "0552 071 56 89",
    email: "info@ugurbeyspot.com",
    whatsapp: "905520715689",
    address: "Erenler Mah. Keçeciler Cad. No: 249 Karatay / Konya",
    mapsUrl: "https://www.google.com/maps/search/?api=1&query=U%C4%9Furbey%20Spot",
    workingHours: "Pzt–Cmt 09:00–19:30",
  },
  social: {
    instagram: "https://instagram.com/ugurbeyspot",
    facebook: "https://facebook.com/ugurbeyspot",
    tiktok: "",
    youtube: "",
  },
  technical: {
    siteUrl: "http://localhost:3006",
    defaultLocale: "tr-TR",
    timezone: "Europe/Istanbul",
    currency: "TRY",
    enableAnimations: true,
    enablePageTransitions: true,
    enableImageLazyLoading: true,
    showAnnouncementBar: true,
  },
  updatedAt: ago(3),
});

/* ------------------------------------------------------------------ */
/* Yasal metinler (4)                                                  */
/* ------------------------------------------------------------------ */

const LEGAL = {
  privacy: ["GİZLİLİK", "Gizlilik Politikası", "Uğur Bey Spot web sitesindeki bilgi ve veri işleme süreçlerine ilişkin genel bilgilendirme.", [
    ["privacy-general", "1. Genel Bilgilendirme", "Uğur Bey Spot olarak ziyaretçilerimizin gizliliğine önem veriyoruz."],
    ["privacy-data", "2. İşlenebilecek Bilgiler", "İletişim formunda ad soyad, telefon, e-posta ve mesaj içeriği işlenebilir."],
    ["privacy-contact", "3. İletişim", "Sorularınızı İletişim sayfasındaki kanallardan iletebilirsiniz."],
  ]],
  kvkk: ["KİŞİSEL VERİLER", "KVKK Aydınlatma Metni", "6698 sayılı Kanun kapsamında kişisel verilerin işlenmesine ilişkin bilgilendirme.", [
    ["kvkk-controller", "1. Veri Sorumlusu", "Veri sorumlusu Uğur Bey Spot'tur (Karatay / Konya)."],
    ["kvkk-purpose", "2. İşleme Amaçları", "Talep yanıtlama, müşteri ilişkileri ve hukuki yükümlülükler."],
    ["kvkk-rights", "3. Haklarınız", "Verilerinizin işlenip işlenmediğini öğrenme, düzeltme ve silme talep etme hakkınız vardır."],
  ]],
  cookies: ["ÇEREZLER", "Çerez Politikası", "Web sitesindeki çerez ve benzeri teknolojilerin kullanımı.", [
    ["cookies-general", "1. Çerezler", "Çerezler temel işlevler ve tercihlerin hatırlanması için kullanılabilir."],
    ["cookies-analytics", "2. Analitik", "Analitik tercih varsayılan olarak kapalıdır."],
  ]],
  terms: ["KULLANIM", "Kullanım Koşulları", "Uğur Bey Spot web sitesinin kullanımına ilişkin temel koşullar.", [
    ["terms-scope", "1. Kapsam", "Bu koşullar web sitesinin kullanımını düzenler."],
    ["terms-products", "2. Ürün Bilgileri", "Spot ürünlerin stok ve fiyatları değişebilir; güncel bilgi için mağazaya ulaşın."],
  ]],
};

for (const [key, [eyebrow, title, description, sections]] of Object.entries(LEGAL)) {
  await put(`legal_pages/${key}`, {
    key,
    eyebrow,
    title,
    description,
    lastUpdatedLabel: "Son güncelleme: Aralık 2026",
    sections: sections.map(([id, sectionTitle, body]) => ({ id, title: sectionTitle, body })),
    updatedAt: ago(10),
  });
}

/* ------------------------------------------------------------------ */
/* Hızlı teklif talepleri (13)                                         */
/* ------------------------------------------------------------------ */

const pick = (...ids) =>
  ids.map((id) => PRODUCTS.find((item) => item.id === id)).map((item) => ({
    productId: item.id,
    title: item.title,
    slug: item.slug,
    price: item.price,
  }));

const googleTracking = (daysAgo) => ({
  firstTouch: {
    utmSource: "google",
    utmMedium: "cpc",
    utmCampaign: "konya-spot-arama",
    utmTerm: "konya ikinci el buzdolabı",
    gclid: "Cj0KCQiA-test-gclid-ugurbey",
    landingPage: "/",
    referrer: "https://www.google.com/",
    capturedAt: ago(daysAgo + 1),
  },
  lastTouch: {
    utmSource: "google",
    utmMedium: "cpc",
    utmCampaign: "konya-spot-arama",
    landingPage: "/urunler",
    capturedAt: ago(daysAgo),
  },
});

// [id, ad, telefon, e-posta|null, durum, ürünler, ihtiyaç, bütçe, aciliyet, not|null, satınAlma, durum2, teslimat, gün, saat, teklif]
const QUOTES = [
  ["teklif-01", "Hatice Şahin", "0532 111 22 33", "hatice.sahin@example.com", "new", pick("urun-01", "urun-02"), "Yeni evime buzdolabı ve çamaşır makinesi lazım.", "15000-50000", "acil", "Selçuklu'dayım, 3. kat asansörlü.", "bundle", "used", "installation", 0, 1, null],
  ["teklif-02", "Oğuz Kaya", "0505 222 33 44", null, "new", pick("urun-04"), "", "5000-15000", "1-7-gun", null, "single", "used", "store", 0, 5, null],
  ["teklif-03", "Gülşen Ünal", "0543 333 44 55", "gulsen@example.com", "new", [], "Öğrenci evi için komple eşya: koltuk, masa, buzdolabı, çamaşır makinesi.", "belirsiz", "esnek", "Toplam bütçe 30 bin civarı, pazarlık payı var mı?", "bundle", "mixed", "delivery", 1, 3, null],
  ["teklif-04", "Mustafa Çelik", "0533 444 55 66", "mcelik@example.com", "reviewing", pick("urun-05", "urun-06"), "Salon takımı + yemek masası", "15000-50000", "1-4-hafta", null, "bundle", "used", "delivery", 2, 0, null],
  ["teklif-05", "Şükran Doğan", "0555 555 66 77", null, "reviewing", pick("urun-03"), "Bulaşık makinesi", "5000-15000", "1-7-gun", "Kurulum dahil mi?", "single", "used", "installation", 4, 2, null],
  ["teklif-06", "İbrahim Aksoy", "0542 666 77 88", "ibrahim.aksoy@example.com", "offered", pick("urun-09"), "Side by side buzdolabı", "15000-50000", "acil", null, "single", "new", "installation", 5, 4, 31500],
  ["teklif-07", "Zeynep Arslan", "0536 777 88 99", "zeynep@example.com", "offered", pick("urun-01", "urun-03", "urun-07"), "Mutfak yenileme: buzdolabı, bulaşık, fırın", "50000+", "1-4-hafta", "Üçünü birlikte alırsam indirim olur mu?", "bundle", "used", "delivery", 7, 1, 28000],
  ["teklif-08", "Ali Rıza Polat", "0507 888 99 00", null, "offered", pick("urun-10"), "", "0-5000", "esnek", null, "single", "used", "store", 9, 6, 600],
  ["teklif-09", "Emine Kılıç", "0532 999 00 11", "emine.kilic@example.com", "closed", pick("urun-13"), "43 inç televizyon", "5000-15000", "1-7-gun", "Satıldı, benzeri gelirse haber verin.", "single", "used", "store", 12, 0, 5600],
  ["teklif-10", "Burak Yıldız", "0544 000 11 22", "burak@example.com", "closed", pick("urun-16", "urun-17"), "Köşe koltuk + mutfak masası", "15000-50000", "1-4-hafta", null, "bundle", "used", "delivery", 15, 2, 14000],
  ["teklif-11", "Çağrı Öz", "0538 121 21 21", null, "new", pick("urun-24"), "Klima", "15000-50000", "esnek", null, undefined, undefined, undefined, 18, 0, null],
  ["teklif-12", "Nurşen Ağaoğlu", "0535 232 32 32", "nursen.agaoglu@example.com", "reviewing", pick("urun-11", "urun-18", "urun-19"), "Küçük ev aletleri ve ocak", "0-5000", "acil", "Akşam 18:00'den sonra arayın lütfen.", "bundle", "used", "store", 22, 3, null],
  ["teklif-13", "Şeyma Gündoğdu", "0541 343 43 43", "seyma@example.com", "closed", [], "Bebek odası için gardırop ve şifonyer arıyorum.", "5000-15000", "1-4-hafta", "Fiyatta anlaşamadık, kapatıldı.", "unsure", "mixed", "delivery", 27, 1, null],
];

for (const [index, row] of QUOTES.entries()) {
  const [id, fullName, phone, email, status, selectedProducts, need, budgetRange, urgency, additionalNotes, purchaseType, condition, delivery, daysAgo, hoursAgo, offeredPrice] = row;
  const createdAt = ago(daysAgo, hoursAgo, index * 3);
  const total = selectedProducts.reduce((sum, item) => sum + item.price, 0);
  const answers = { need, budgetRange, urgency };
  if (additionalNotes) answers.additionalNotes = additionalNotes;
  if (purchaseType) answers.purchaseType = purchaseType;
  if (condition) answers.condition = condition;
  if (delivery) answers.delivery = delivery;

  const doc = {
    fullName,
    phone,
    ...(email ? { email } : {}),
    status,
    selectedProducts,
    answers,
    ...(total > 0 && id !== "teklif-11"
      ? { estimate: { min: Math.round(total * 0.9), max: Math.round(total * 1.05), currency: "TRY", calculatedAt: createdAt } }
      : {}),
    ...(id !== "teklif-11" ? { sourcePage: index % 2 ? "/urunler" : "/" } : {}),
    ...(index % 3 === 0 ? { tracking: googleTracking(daysAgo) } : {}),
    createdAt,
    updatedAt: status === "new" ? createdAt : ago(Math.max(daysAgo - 1, 0)),
  };
  if (status !== "new" && status !== "reviewing") doc.adminNote = status === "offered" ? "Telefonla görüşüldü, teklif WhatsApp'tan iletildi." : "Süreç kapatıldı.";
  if (status === "reviewing") doc.adminNote = "Stok ve kurulum durumu kontrol ediliyor.";
  if (offeredPrice !== null) {
    doc.offeredPrice = offeredPrice;
    doc.offeredAt = ago(Math.max(daysAgo - 1, 0));
  }
  await put(`quote_requests/${id}`, doc);
}

/* ------------------------------------------------------------------ */
/* Eşyanı sat talepleri (12)                                           */
/* ------------------------------------------------------------------ */

const sellImg = (id, url, alt, n = 0) => img(`${id}-foto-${n + 1}`, url, alt, n, 1080, 1080);

// [id, ad, telefon, ilçe|null, kategori, marka|null, durum, açıklama, beklenti|null, durum, teklif|null, gün, müşteriUid|null, görseller]
const SELLS = [
  ["satis-01", "Ayşe Yılmaz", "0532 418 22 90", "Selçuklu", "Beyaz Eşya", "Arçelik 5 kg Çamaşır Makinesi", "İyi", "3 yıllık, sorunsuz çalışıyor. Taşınma nedeniyle satılık. Faturası var.", 4000, "new", null, 0.1, "test-musteri-ayse", ["/images/categories/camasir-makinesi.jpg"]],
  ["satis-02", "Kemal Uçar", "0545 120 30 40", "Karatay", "Koltuk Takımı", "Bellona 3+2+1", "Çok iyi", "Sigara içilmeyen evden, 1 yıllık koltuk takımı. Kumaş lekesiz.", 15000, "new", null, 0.5, null, ["/images/spot/ikinci-el-koltuk.jpg", "/images/categories/koltuk-mobilya.jpg"]],
  ["satis-03", "Fatma Gül", "0537 654 32 10", null, "Televizyon & Elektronik", null, "Kullanılmış", "Eski tüplü olmayan LCD televizyon, kumandası yok.", null, "new", null, 1, null, ["/images/categories/televizyon-elektronik.jpg"]],
  ["satis-04", "Mehmet Öztürk", "0544 310 77 15", "Meram", "Mobilya", "Yemek odası takımı", "İyi", "Masa, 6 sandalye ve vitrin. Ceviz renk, küçük çizikler var.", 12000, "reviewing", null, 2, "test-musteri-mehmet", ["/images/categories/masa-sandalye.jpg"]],
  ["satis-05", "Selçuk Erdoğan", "0552 777 66 55", "Ereğli", "Beyaz Eşya", "Bosch Buzdolabı", "Tamir gerekli", "Soğutmuyor, gaz kaçağı olabilir. Parça olarak da verilir.", 1500, "reviewing", null, 3, null, ["/images/categories/buzdolabi.jpg"]],
  ["satis-06", "Gönül Aydın", "0533 909 80 70", "Selçuklu", "Yatak Odası", "İstikbal yatak odası takımı", "Çok iyi", "Baza, karyola, gardırop ve şifonyer. 2 yıllık, montajlı teslim alınabilir.", 25000, "offered", 19500, 5, null, ["/images/categories/koltuk-mobilya.jpg", "/images/store/ugurbey-spot-magaza-ic-gorunus.jpg"]],
  ["satis-07", "Hüseyin Tekin", "0506 101 20 30", "Çumra", "Küçük Ev Aleti", "Philips Airfryer", "Çok iyi", "Kutusunda, 3 kez kullanıldı.", 2500, "offered", 1800, 7, null, ["/images/categories/kucuk-ev-aletleri.jpg"]],
  ["satis-08", "İlkay Güneş Çağlar", "0505 902 13 48", "Karatay", "Beyaz Eşya", "Beko Bulaşık Makinesi", "İyi", "4 yıllık, düzenli bakımı yapıldı.", 5000, "completed", 4200, 9, "test-musteri-ilkay", ["/images/categories/bulasik-makinesi.jpg"]],
  ["satis-09", "Sevgi Kurt", "0532 404 50 60", "Beyşehir", "Koltuk Takımı", "Köşe koltuk", "Kullanılmış", "Köşe koltuk, kedi tırmalaması var.", 6000, "rejected", null, 11, null, ["/images/categories/koltuk-mobilya.jpg"]],
  ["satis-10", "Osman Şimşek", "0543 212 34 56", "Meram", "Diğer", null, "İyi", "Bisiklet ve kamp malzemeleri.", null, "rejected", null, 14, null, ["/images/spot/konya-ikinci-el-esya-magazasi.jpg"]],
  ["satis-11", "Derya Işık", "0535 678 90 12", "Selçuklu", "Televizyon & Elektronik", "Samsung 65\" QLED", "Çok iyi", "1 yıllık, garantisi devam ediyor, kutusu var.", 22000, "completed", 18000, 20, null, ["/images/categories/televizyon-elektronik.jpg", "/images/whatsapp-catalog/elektronik.png"]],
  ["satis-12", "Yusuf Ağar", "0554 333 22 11", null, "Beyaz Eşya", "Arçelik derin dondurucu", "İyi", "Çekmeceli derin dondurucu, sorunsuz çalışıyor.", 3500, "reviewing", null, 26, null, ["/images/categories/derin-dondurucu.jpg"]],
];

for (const [index, row] of SELLS.entries()) {
  const [id, fullName, phone, district, category, brandModel, condition, description, expectedPrice, status, offeredPrice, daysAgo, customerUid, urls] = row;
  const createdAt = ago(daysAgo, 0, index * 7);
  const customer = CUSTOMERS.find((item) => item.uid === customerUid);
  await put(`sell_requests/${id}`, {
    ...(customer ? { customerUid: customer.uid, customerEmail: customer.email } : {}),
    fullName,
    phone,
    ...(district ? { district } : {}),
    category,
    ...(brandModel ? { brandModel } : {}),
    condition,
    description,
    ...(expectedPrice ? { expectedPrice } : {}),
    images: urls.map((url, n) => sellImg(id, url, `${category} satış talebi`, n)),
    status,
    ...(status !== "new" ? { adminNote: status === "rejected" ? "Ürün durumu mağaza standardına uygun değil." : "Fotoğraflar incelendi, yerinde bakılacak." } : {}),
    ...(offeredPrice ? { offeredPrice } : {}),
    createdAt,
    updatedAt: status === "new" ? createdAt : ago(Math.max(daysAgo - 1, 0)),
  });
}

/* ------------------------------------------------------------------ */
/* Nakliye talepleri (11)                                              */
/* ------------------------------------------------------------------ */

const stop = (district, floor, elevator, address, city) => ({
  district,
  ...(city ? { city } : {}),
  ...(address ? { address } : {}),
  floor,
  elevator,
});

// [id, ad, telefon, hizmet, nereden, nereye, ev, eşya, eşyalar, ekstralar, tarih|null, esnek, saat|null, not|null, tahmin|null, durum, fiyat|null, planlanan|null, gün]
const MOVINGS = [
  ["nakliye-01", "Ramazan Yücel", "05321234567", "evden-eve", stop("selcuklu", 4, true, "Bosna Hersek Mah."), stop("meram", 2, false, "Yaka Mah."), "3+1", "normal", { buzdolabi: 1, camasir: 1, "koltuk-takimi": 1, "yatak-cift": 1, gardirop: 2, koli: 30 }, ["paketleme", "sokum"], ago(-6).slice(0, 10), false, "sabah", "Piyano yok, kırılacak eşya çok.", { volume: 28, vehicle: "Kamyon", crew: 4, hoursMin: 5, hoursMax: 7, km: 11 }, "new", null, null, 0.2],
  ["nakliye-02", "Elif Sarı", "05439876543", "parca-esya", stop("karatay", 0, false), stop("selcuklu", 6, true, "Yazır Mah. Sancak Sitesi"), undefined, undefined, { buzdolabi: 1 }, [], null, true, "farketmez", null, { volume: 1.2, vehicle: "Panelvan", crew: 2, hoursMin: 1, hoursMax: 1.5, km: 9 }, "new", null, null, 0.8],
  ["nakliye-03", "Hakan Öztaş", "05051112233", "ofis", stop("selcuklu", 1, false, "Feritpaşa Mah. iş hanı"), stop("karatay", 3, true, "Fetih Mah."), undefined, undefined, { calisma: 6, koli: 40, konsol: 2 }, ["paketleme"], ago(-10).slice(0, 10), false, "aksam", "Cumartesi akşamüstü olursa iyi olur.", { volume: 12, vehicle: "Kamyonet", crew: 3, hoursMin: 3, hoursMax: 4, km: 7 }, "contacted", null, null, 2],
  ["nakliye-04", "Gülay Taş", "05367778899", "sehirlerarasi", stop("meram", 3, false, "Havzan Mah."), stop("konya-disi", 5, true, "Çankaya", "Ankara"), "2+1", "dolu", { buzdolabi: 1, camasir: 1, bulasik: 1, "koltuk-takimi": 1, "yatak-cift": 1, gardirop: 1, yemek: 1, tv: 2, koli: 45 }, ["paketleme", "sokum", "dis-asansor"], ago(-14).slice(0, 10), false, "sabah", null, { volume: 26, vehicle: "Kamyon", crew: 4, hoursMin: 8, hoursMax: 10, km: 265 }, "quoted", 24500, null, 3],
  ["nakliye-05", "Murat Ekinci", "05554443322", "evden-eve", stop("cumra", 1, false), stop("karatay", 2, false), "2+1", "az", { buzdolabi: 1, "koltuk-takimi": 1, "yatak-cift": 1 }, ["esya-alim"], null, true, "ogle", "Eski koltuğu da satmak istiyorum.", { volume: 15, vehicle: "Kamyonet", crew: 3, hoursMin: 3, hoursMax: 4.5, km: 45 }, "quoted", 7800, null, 4],
  ["nakliye-06", "Songül Bayram", "05442221100", "evden-eve", stop("selcuklu", 8, true, "Beyhekim Mah."), stop("selcuklu", 2, true, "Sille Mah."), "4+1", "dolu", { buzdolabi: 1, camasir: 1, bulasik: 1, kurutma: 1, kose: 1, tekli: 2, "yatak-cift": 2, "yatak-tek": 2, gardirop: 3, yemek: 1, "tv-unitesi": 1, koli: 70 }, ["paketleme", "sokum"], ago(-3).slice(0, 10), false, "sabah", null, { volume: 49, vehicle: "Büyük kamyon", crew: 6, hoursMin: 7, hoursMax: 9, km: 6 }, "scheduled", 18000, "Cumartesi 09:00", 6],
  ["nakliye-07", "Tuncay Ateş", "05069990011", "parca-esya", stop("meram", 0, false), stop("meram", 1, false), undefined, undefined, { "koltuk-takimi": 1 }, [], ago(-1).slice(0, 10), false, "aksam", null, null, "scheduled", 1500, "Yarın 17:30", 8],
  ["nakliye-08", "Nazlı Coşkun", "05321010101", "evden-eve", stop("beysehir", 1, false), stop("selcuklu", 5, true), "1+1", "normal", { buzdolabi: 1, camasir: 1, "yatak-cift": 1, koli: 15 }, [], ago(10).slice(0, 10), false, "sabah", null, { volume: 13, vehicle: "Kamyonet", crew: 2, hoursMin: 4, hoursMax: 5, km: 95 }, "done", 9500, "Geçen Salı 08:00", 15],
  ["nakliye-09", "Erkan Dursun", "05435556677", "evden-eve", stop("eregli", 2, false), stop("karatay", 3, false), "3+1", "normal", { buzdolabi: 1, camasir: 1, "koltuk-takimi": 1, gardirop: 2 }, ["sokum"], null, true, "farketmez", "Fiyat yüksek geldi.", { volume: 28, vehicle: "Kamyon", crew: 4, hoursMin: 6, hoursMax: 8, km: 150 }, "cancelled", 21000, null, 19],
  ["nakliye-10", "Ş", "05000000000", "parca-esya", stop("karatay", 0, false), stop("konya-disi", 0, false, undefined, undefined), undefined, undefined, {}, [], null, false, null, null, null, "new", null, null, 23],
  ["nakliye-11", "Gökhan Özçelik", "05301234500", "ofis", stop("karatay", 2, false, "Akabe Mah."), stop("selcuklu", 0, false, "Organize Sanayi"), undefined, undefined, { calisma: 12, konsol: 4, koli: 80 }, ["paketleme", "sokum"], ago(25).slice(0, 10), false, "sabah", null, { volume: 22, vehicle: "Kamyon", crew: 5, hoursMin: 5, hoursMax: 6, km: 14 }, "done", 15500, "Ayın 12'si 08:00", 29],
];

for (const [index, row] of MOVINGS.entries()) {
  const [id, fullName, phone, service, from, to, homeSize, furnishing, items, extras, moveDate, flexibleDate, timeSlot, note, estimate, status, quotedPrice, scheduledAt, daysAgo] = row;
  const createdAt = ago(Math.floor(daysAgo), Math.round((daysAgo % 1) * 24), index * 5);
  const customer = index === 0 ? CUSTOMERS[0] : null;
  await put(`moving_requests/${id}`, {
    ...(customer ? { customerUid: customer.uid, customerEmail: customer.email } : {}),
    fullName,
    phone,
    service,
    from,
    to,
    ...(homeSize ? { homeSize } : {}),
    ...(furnishing ? { furnishing } : {}),
    items,
    extras,
    ...(moveDate ? { moveDate } : {}),
    flexibleDate,
    ...(timeSlot ? { timeSlot } : {}),
    ...(note ? { note } : {}),
    ...(estimate ? { estimate } : {}),
    ...(id !== "nakliye-10" ? { sourcePage: "/nakliye" } : {}),
    status,
    ...(status !== "new" ? { adminNote: status === "cancelled" ? "Müşteri başka firmayla anlaştı." : "Arandı, detaylar teyit edildi." } : {}),
    ...(quotedPrice ? { quotedPrice } : {}),
    ...(scheduledAt ? { scheduledAt } : {}),
    createdAt,
    updatedAt: status === "new" ? createdAt : ago(Math.max(Math.floor(daysAgo) - 1, 0)),
  });
}

/* ------------------------------------------------------------------ */
/* İletişim sohbetleri (9) + mesajlar alt koleksiyonu                  */
/* ------------------------------------------------------------------ */

// Bazı sohbetler canlı sohbetten geldiği için Timestamp, bazıları form ile ISO metin.
// [id, ad, telefon, e-posta|null, konu, durum, müşteriUid|null, çevrimiçi, timestampKullan, kaynak, mesajlar [gönderen, metin, dakikaÖnce, okundu]]
const CHATS = [
  ["sohbet-01", "Ayşe Yılmaz", "0532 418 22 90", "ayse@test.local", "Canli sohbet", "new", "test-musteri-ayse", true, true, "/urunler/arcelik-570-lt-no-frost-buzdolabi", [
    ["customer", "Merhaba, Arçelik buzdolabı hâlâ satışta mı?", 6, false],
    ["customer", "Selçuklu'ya teslimat yapıyor musunuz?", 1, false],
  ]],
  ["sohbet-02", "Kerem Güler", "0544 909 12 12", "kerem.guler@example.com", "Koltuk takımı hakkında", "new", null, false, false, "/iletisim", [
    ["customer", "Gri çekyatlı koltuk takımının ölçülerini öğrenebilir miyim? Salonum 4x5 metre.", 95, false],
  ]],
  ["sohbet-03", "Dilek Özkan", "0507 303 40 50", null, "Eşya alımı", "new", null, false, false, "/esyani-sat", [
    ["customer", "Evimizi boşaltıyoruz, komple eşya alımı yapıyor musunuz? Karatay'dayız.", 60 * 5, false],
  ]],
  ["sohbet-04", "Mehmet Öztürk", "0544 310 77 15", "mehmet@test.local", "Canli sohbet", "read", "test-musteri-mehmet", false, true, "/urunler", [
    ["customer", "Yemek masası takımına pazarlık payı var mı?", 60 * 20, true],
  ]],
  ["sohbet-05", "Sibel Çakır", "0536 456 78 90", "sibel.cakir@example.com", "Teslimat süresi", "answered", null, false, false, "/sepet", [
    ["customer", "Bugün sipariş verirsem çamaşır makinesi ne zaman gelir?", 60 * 30, true],
    ["admin", "Merhaba Sibel Hanım, Konya içi aynı gün ya da ertesi gün teslim ediyoruz. Kurulum da bizden.", 60 * 29, true],
    ["customer", "Çok teşekkürler, yarın uğrayacağım.", 60 * 28, true],
    ["admin", "Rica ederiz, bekliyoruz 🙂", 60 * 27, false],
  ]],
  ["sohbet-06", "İsmail Börekçi", "0552 121 31 41", null, "Garanti", "replied", null, false, false, "/iletisim", [
    ["customer", "İkinci el ürünlerde garanti veriyor musunuz?", 60 * 24 * 3, true],
    ["admin", "Tüm ürünlerde 1 ay mağaza garantisi veriyoruz.", 60 * 24 * 3 - 30, true],
  ]],
  ["sohbet-07", "İlkay Güneş Çağlar", "0505 902 13 48", "ilkay@test.local", "Canli sohbet", "answered", "test-musteri-ilkay", false, true, "/hesabim", [
    ["customer", "Bulaşık makinemi teslim ettim, ödeme ne zaman yapılır?", 60 * 24 * 5, true],
    ["admin", "Ödemeniz bugün IBAN'ınıza gönderildi, iyi günlerde kullanın.", 60 * 24 * 5 - 45, true],
  ]],
  ["sohbet-08", "Özge Şen", "0533 818 28 38", "ozge@example.com", "Çok uzun bir konu başlığı: televizyon, ses sistemi, uydu alıcısı ve duvar askı aparatı hakkında toplu bilgi talebi", "read", null, false, false, "/kategori/televizyon-elektronik", [
    ["customer", "Merhaba,\n\nTelevizyon ünitesi, 55 inç TV ve ses sistemi birlikte alırsam toplam ne olur? Duvar askı aparatı ve montaj dahil mi? Ayrıca eski 32 inç televizyonumu takasa verebilir miyim? Teşekkürler, iyi çalışmalar.", 60 * 24 * 9, true],
  ]],
  ["sohbet-09", "Musteri", "", null, "Canli sohbet", "answered", null, false, true, undefined, [
    ["customer", "Pazar günü açık mısınız?", 60 * 24 * 21, true],
    ["admin", "Pazar günleri kapalıyız, Cumartesi 18:00'e kadar açığız.", 60 * 24 * 21 - 10, true],
  ]],
];

for (const row of CHATS) {
  const [id, fullName, phone, email, subject, status, customerUid, online, useTimestamp, sourcePage, messages] = row;
  const dateOf = (minutesAgo) => {
    const iso = new Date(NOW - minutesAgo * MIN).toISOString();
    return useTimestamp ? ts(iso) : iso;
  };
  const first = messages[0];
  const last = messages[messages.length - 1];
  const lastAdmin = [...messages].reverse().find((message) => message[0] === "admin");

  await put(`contact_messages/${id}`, {
    fullName,
    phone,
    ...(email ? { email } : {}),
    subject,
    message: first[1],
    status,
    ...(customerUid ? { customerUid } : {}),
    customerOnline: online,
    lastCustomerSeenAt: online ? ts(new Date(NOW - 10_000).toISOString()) : dateOf(first[2]),
    adminNotified: status !== "new",
    lastMessage: last[1],
    lastMessageAt: dateOf(last[2]),
    lastSender: last[0],
    ...(lastAdmin ? { adminReply: lastAdmin[1], repliedAt: dateOf(lastAdmin[2]) } : {}),
    ...(sourcePage ? { sourcePage } : {}),
    ...(useTimestamp ? {} : { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1" }),
    createdAt: dateOf(first[2]),
    updatedAt: dateOf(last[2]),
  });

  for (const [n, [sender, text, minutesAgo, read]] of messages.entries()) {
    await put(`contact_messages/${id}/messages/m${String(n + 1).padStart(2, "0")}`, {
      text,
      sender,
      createdAt: dateOf(minutesAgo),
      read,
    });
  }
}

/* ------------------------------------------------------------------ */
/* Ürün yorumları (11)                                                 */
/* ------------------------------------------------------------------ */

const product = (id) => PRODUCTS.find((item) => item.id === id);

// [id, ürünId, ad, puan, yorum, durum, gün, not|null]
const REVIEWS = [
  ["yorum-01", "urun-01", "Hatice Ş.", 5, "Buzdolabı tertemiz geldi, kurulumu da yaptılar. Çok memnunuz.", "pending", 0.2, null],
  ["yorum-02", "urun-02", "Oğuz K.", 4, "Makine sessiz çalışıyor, sadece kapak contasında küçük bir iz var.", "pending", 1, null],
  ["yorum-03", "urun-05", "Güler Ünlü", 5, "Koltuk takımı fotoğraftakinden bile güzel. Uğur Bey'e teşekkürler!", "pending", 2, null],
  ["yorum-04", "urun-09", "Çağatay İşçi", 3, "Ürün iyi ama teslimat bir gün gecikti.", "pending", 3, null],
  ["yorum-05", "urun-03", "Zeynep A.", 5, "Bulaşık makinesi pırıl pırıl, fiyatı da uygundu.", "approved", 5, "Onaylandı"],
  ["yorum-06", "urun-04", "Burak Y.", 4, "Görüntü kalitesi gayet iyi, kumandası orijinal değil.", "approved", 8, null],
  ["yorum-07", "urun-06", "Şerife Öğüt", 5, "Masif masa, sağlam. Sandalyeler de yeni gibi.", "approved", 11, null],
  ["yorum-08", "urun-01", "Ali R.", 5, "İkinci kez alışveriş yaptım, yine memnun kaldım.", "approved", 14, null],
  ["yorum-09", "urun-11", "Mehmet", 1, "SPAM içerik — linkli reklam yorumu www.ornek-spam.com", "rejected", 16, "Reklam / spam"],
  ["yorum-10", "urun-07", "Anonim", 2, "Fiyat pahalı.", "rejected", 20, "Ürünle ilgili somut bilgi yok"],
  ["yorum-11", "urun-08", "Nilgün Akgüç", 4, "Çamaşır makinesi sorunsuz çalışıyor. Teslimatı yapan arkadaşlar çok kibardı; eski makinemizi de aldılar ve ücretinden düştüler. Mağazada da çok ilgilendiler, her şeyi tek tek gösterdiler. Tavsiye ederim.", "approved", 25, null],
];

for (const [index, [id, productId, fullName, rating, comment, status, daysAgo, adminNote]] of REVIEWS.entries()) {
  const item = product(productId);
  const createdAt = ago(Math.floor(daysAgo), Math.round((daysAgo % 1) * 24), index * 11);
  await put(`product_reviews/${id}`, {
    productId: item.id,
    productSlug: item.slug,
    productTitle: item.title,
    fullName,
    rating,
    comment,
    status,
    sourcePage: `/urunler/${item.slug}`,
    ...(adminNote ? { adminNote } : {}),
    createdAt,
    updatedAt: status === "pending" ? createdAt : ago(Math.max(Math.floor(daysAgo) - 1, 0)),
  });
}

/* ------------------------------------------------------------------ */
/* Ürün talepleri / alarmları (9)                                      */
/* ------------------------------------------------------------------ */

// [id, ad, telefon, ilçe|null, kategoriSlug|"Diğer", açıklama, bütçe|null, durum, gün, not|null, müşteri]
const ALERTS = [
  ["talep-01", "Sevda Uysal", "0532 555 12 34", "Selçuklu", "buzdolabi", "No-frost, en az 500 litre, beyaz renk buzdolabı arıyorum.", 15000, "new", 0.3, null, null],
  ["talep-02", "Hasan Tuna", "0543 222 98 76", "Karatay", "camasir-makinesi", "9 kg çamaşır makinesi, kurutmalı olursa daha iyi.", 10000, "new", 1, null, null],
  ["talep-03", "Gizem Örs", "0505 888 77 66", null, "koltuk-mobilya", "Küçük salon için 2+2 koltuk takımı.", null, "new", 2.5, null, "test-musteri-ayse"],
  ["talep-04", "Bülent Çınar", "0536 101 01 01", "Meram", "televizyon-elektronik", "65 inç akıllı televizyon, 4K.", 20000, "contacted", 4, "Arandı, 2 hafta içinde gelecek ürünler için haber verilecek.", null],
  ["talep-05", "Pınar Ilgaz", "0542 343 56 78", "Ereğli", "masa-sandalye", "Açılır yemek masası + 6 sandalye", 8000, "contacted", 6, null, null],
  ["talep-06", "Recep Akdağ", "0555 909 09 09", "Karatay", "bulasik-makinesi", "Ankastre bulaşık makinesi, 60 cm.", 9000, "matched", 9, "Bosch Serie 4 önerildi (urun-03).", null],
  ["talep-07", "Ümran Kızıl", "0533 404 04 04", "Selçuklu", "kucuk-ev-aletleri", "Türk kahvesi makinesi", 2000, "matched", 13, "Arzum Okka uygun.", null],
  ["talep-08", "Cengiz Er", "0507 707 70 70", null, "Diğer", "Eski model dikiş makinesi (Singer) arıyorum.", null, "closed", 18, "Bulunamadı, kapatıldı.", null],
  ["talep-09", "Şule Güçlü", "0544 600 60 60", "Akşehir", "klima", "12000 BTU inverter klima, montaj dahil.", 16000, "closed", 28, "Müşteri başka yerden aldı.", null],
];

for (const [index, row] of ALERTS.entries()) {
  const [id, fullName, phone, district, catSlug, description, maxBudget, status, daysAgo, adminNote, customerUid] = row;
  const category = CATEGORIES[catSlug];
  const customer = CUSTOMERS.find((item) => item.uid === customerUid);
  const createdAt = ago(Math.floor(daysAgo), Math.round((daysAgo % 1) * 24), index * 9);
  await put(`product_alerts/${id}`, {
    ...(customer ? { customerUid: customer.uid, customerEmail: customer.email } : {}),
    fullName,
    phone,
    ...(district ? { district } : {}),
    category: category ? category.name : "Diğer",
    ...(category ? { categoryId: category.id } : {}),
    description,
    ...(maxBudget ? { maxBudget } : {}),
    sourcePage: category ? `/kategori/${category.slug}` : "/urunler",
    status,
    ...(adminNote ? { adminNote } : {}),
    createdAt,
    updatedAt: status === "new" ? createdAt : ago(Math.max(Math.floor(daysAgo) - 1, 0)),
  });
}

/* ------------------------------------------------------------------ */
/* Analitik: son 14 gün + şu an aktif oturumlar                        */
/* ------------------------------------------------------------------ */

const PATH_WEIGHTS = [
  ["/", 0.34],
  ["/urunler", 0.2],
  ["/kategori/buzdolabi", 0.08],
  ["/urunler/arcelik-570-lt-no-frost-buzdolabi", 0.07],
  ["/esyani-sat", 0.08],
  ["/nakliye", 0.06],
  ["/iletisim", 0.05],
  ["/hakkimizda", 0.04],
  ["/kategori/koltuk-mobilya", 0.04],
  ["/konya-spot", 0.03],
  ["/urunler/çekyatlı-ğüşıöç-İ", 0.01],
];

const dates = Array.from({ length: 14 }, (_, index) => {
  const date = new Date(NOW);
  date.setUTCDate(date.getUTCDate() - (14 - index - 1));
  return istanbulDate(date);
});

const todayDate = dates[dates.length - 1];

for (const [index, date] of dates.entries()) {
  const isToday = date === todayDate;
  const weekday = new Date(`${date}T12:00:00+03:00`).getUTCDay();
  const weekendBoost = weekday === 0 || weekday === 6 ? 1.35 : 1;
  const base = Math.round((60 + index * 4 + ((index * 37) % 23)) * weekendBoost);
  const visitors = isToday ? Math.round(base * 0.55) : base;
  const pageViews = Math.round(visitors * (2.6 + ((index * 13) % 9) / 10));
  const topPaths = {};
  let assigned = 0;
  for (const [path, weight] of PATH_WEIGHTS) {
    const views = Math.max(1, Math.round(pageViews * weight));
    topPaths[pathKey(path)] = views;
    assigned += views;
  }
  if (assigned < pageViews) {
    topPaths[pathKey("/(diğer sayfalar)")] = pageViews - assigned;
  }
  await put(`analytics_daily/${date}`, {
    date,
    visitors,
    pageViews,
    topPaths,
    updatedAt: isToday ? Timestamp.now() : Timestamp.fromDate(new Date(`${date}T20:59:00Z`)),
  });
}

const SESSIONS = [
  ["/", 5, null],
  ["/urunler", 20, "https://www.google.com/"],
  ["/urunler/arcelik-570-lt-no-frost-buzdolabi", 40, "https://www.google.com/"],
  ["/esyani-sat", 70, "https://www.instagram.com/"],
  ["/nakliye", 100, null],
  ["/iletisim", 15 * 60, null],
  ["/kategori/koltuk-mobilya", 50 * 60, "https://www.facebook.com/"],
];

for (const [index, [path, secondsAgo, referrer]] of SESSIONS.entries()) {
  const visitorId = `test-ziyaretci-${String(index + 1).padStart(2, "0")}-abcdef123456`;
  const lastSeen = Timestamp.fromMillis(NOW - secondsAgo * 1000);
  await put(`analytics_sessions/${todayDate}_${visitorId}`, {
    date: todayDate,
    visitorId,
    firstPath: index % 2 ? "/" : path,
    lastPath: path,
    firstSeenAt: Timestamp.fromMillis(NOW - secondsAgo * 1000 - (index + 1) * 4 * MIN),
    lastSeenAt: lastSeen,
    pageViews: index + 2,
    ...(referrer ? { firstReferrer: referrer, lastReferrer: referrer } : {}),
  });
}

await flush();

/* ------------------------------------------------------------------ */
/* Özet                                                                */
/* ------------------------------------------------------------------ */

const activeNow = SESSIONS.filter(([, secondsAgo]) => secondsAgo < 120).length;

console.log(`\n✔ Emülatör tohumlandı (${PROJECT_ID}${SHOULD_CLEAR ? ", önce temizlendi" : ""})`);
console.log(`  Firestore ${FIRESTORE_HOST} · Auth ${AUTH_HOST}\n`);
for (const [name, count] of Object.entries(counts).sort(([a], [b]) => a.localeCompare(b))) {
  console.log(`  ${name.padEnd(30)} ${count}`);
}
console.log(`\n  Ürünler: ${activeProducts.length} aktif, ${PRODUCTS.filter((item) => item.status === "sold_out").length} tükendi, ${PRODUCTS.filter((item) => item.status === "passive").length} pasif, ${PRODUCTS.filter((item) => item.featured).length} öne çıkan`);
console.log(`  Analitik: bugün ${todayDate}, aktif oturum ${activeNow} (2 dk penceresi; birkaç dakika sonra 0'a düşer)`);
console.log("\n  Admin girişi:  admin@test.local / Test12345!  (super_admin)");
console.log("  Müşteriler:    ayse@test.local, mehmet@test.local, ilkay@test.local / Test12345!\n");

process.exit(0);
