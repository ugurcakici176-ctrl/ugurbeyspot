/**
 * Yerel SEO sayfalarının metinleri (saf). İlçe + tip + canlı stok özetinden
 * kurulur; kararlı karma ile her sayfa farklı şablon cümleleri seçer.
 * Kural: dürüst içerik — sahte yorum/puan yok, mesafeler "yaklaşık".
 */

import {
  STORE,
  distancePhrase,
  findDistrict,
  pick,
  stableHash,
  type LocalDistrict,
  type ProductType,
} from "./data";
import type { Faq } from "./schema";

const BRAND = " | Uğur Bey Spot";

/** Başlık + marka eki ~60 karakteri aşmasın: sığan en uzun eki seç. */
export function fitTitle(base: string, tails: string[], max = 60): string {
  for (const tail of tails) {
    if (base.length + tail.length + BRAND.length <= max) return `${base}${tail}${BRAND}`;
  }
  return base.length + BRAND.length <= max + 8 ? `${base}${BRAND}` : base;
}

/** Açıklama 160 karakteri aşmasın: sığan en uzun kuyruğu ekle. */
export function fitDescription(body: string, tails: string[], max = 160): string {
  for (const tail of [...tails, ""]) {
    const text = tail ? `${body} ${tail}` : body;
    if (text.length <= max) return text;
  }
  return body;
}

const isStoreDistrict = (d: LocalDistrict) => d.slug === STORE.district.toLocaleLowerCase("tr-TR");

export function whereFromStore(d: LocalDistrict): string {
  return isStoreDistrict(d) ? "mağazamızın bulunduğu ilçe" : distancePhrase(d);
}

/* ------------------------------------------------------------------ */
/* /spot/<ilce>                                                        */
/* ------------------------------------------------------------------ */

export function spotTitle(d: LocalDistrict): string {
  return fitTitle(`${d.name} Spot Eşya`, [" – Spotçu, İkinci El Eşya", " – Spotçu", ""]);
}

export function spotDescription(d: LocalDistrict, total: number): string {
  const body = `${d.de} spot eşya ve ikinci el beyaz eşya, mobilya arayanlar için Uğur Bey Spot: ${whereFromStore(d)}.`;
  return fitDescription(body, [
    total > 0 ? `Stokta ${total} ürün, eşya alımı ve teslimat.` : "Eşya alımı, teslimat ve WhatsApp ile hızlı bilgi.",
    "Eşya alımı ve teslimat.",
  ]);
}

export function spotIntro(d: LocalDistrict, total: number): string[] {
  const seed = `spot/${d.slug}`;
  const openers = [
    `${d.de} "spotçu" diye aratanların çoğu aynı şeyi arıyor: çalıştığı kontrol edilmiş, fiyatı makul ikinci el beyaz eşya ve mobilya, bir de evdeki fazla eşyayı değerinde alacak bir yer. Uğur Bey Spot, Karatay'daki mağazasıyla ${d.ye} bu iki işi birden yapıyor.`,
    `Uğur Bey Spot, Konya Karatay'da ikinci el eşya alıp satan bir spot mağazası. ${d.name}, ${isStoreDistrict(d) ? "mağazamızın bulunduğu ilçe" : `${whereFromStore(d)} uzaklıkta`}; buzdolabından koltuk takımına kadar ürünleri gelip yerinde görebilir ya da fotoğraf ve videoyla uzaktan inceleyebilirsiniz.`,
    `${d.de} spot eşya almak ya da satmak isteyenler için kısa yol: ürünleri bu sayfada güncel stoktan görün, satmak istediğiniz eşyanın fotoğrafını WhatsApp'tan gönderin. Mağazamız Karatay Erenler'de, ${d.dan} ${isStoreDistrict(d) ? "birkaç dakika" : d.time} mesafede.`,
  ];
  const stock =
    total > 0
      ? `Şu anda mağazada satışta ${total} ürün var; liste her ürün satıldığında ya da yeni ürün girdiğinde güncellenir.`
      : "Stok sık değiştiği için şu an listede ürün görünmüyorsa aradığınızı bırakın, uygun ürün gelince haber verelim.";
  return [pick(openers, seed), d.local, `${d.delivery} ${stock}`];
}

export function spotFaq(d: LocalDistrict): Faq[] {
  const nearest = d.neighbors.map((slug) => findDistrict(slug)?.name).filter(Boolean).slice(0, 2).join(" ve ");
  const items: Faq[] = [
    {
      q: `${d.de} spotçu var mı, en yakın spot mağazası nerede?`,
      a: `Uğur Bey Spot'un mağazası ${STORE.street}, ${STORE.district}/${STORE.city} adresinde; ${d.name}, ${whereFromStore(d)}. Pazartesi–Cumartesi 08:00–19:00 arası açığız; gelmeden önce aradığınız ürünün stokta olup olmadığını WhatsApp'tan sorabilirsiniz.`,
    },
    {
      q: `${d.de} spot eşyamı satmak istiyorum, evden alıyor musunuz?`,
      a: `Evet. Satmak istediğiniz eşyanın fotoğrafını, marka-modelini ve çalışma durumunu gönderin; ön fiyatı söyleyelim. Anlaşırsak ${d.ye} gelip eşyayı kendimiz söküp taşıyoruz.`,
    },
    {
      q: `${d.ye} teslimat yapıyor musunuz?`,
      a: `${d.delivery} Teslimat ücreti ürünün büyüklüğüne, kata ve adrese göre değişir; sipariş öncesi net olarak söylüyoruz.`,
    },
    {
      q: "Spot eşya ile ikinci el eşya aynı şey mi?",
      a: "Konya'da \"spot\" genellikle ikinci el ya da teşhir, kutusu açılmış ürün için kullanılır. Ürünün durumu her ürün sayfasında ayrıca yazılır; kullanılmış ürünü yeni gibi göstermeyiz.",
    },
  ];
  if (nearest) {
    items.push({
      q: `${nearest} tarafına da geliyor musunuz?`,
      a: `Evet, ${d.name} ile komşu ilçelere de alım ve teslimat yapıyoruz. Bölgeler sayfasında tüm ilçeleri ve yaklaşık mesafelerini görebilirsiniz.`,
    });
  }
  // Sıra karmayla değişsin (sayfalar birebir aynı görünmesin), ilk soru sabit.
  const [first, ...rest] = items;
  const shift = stableHash(`faq/${d.slug}`) % rest.length;
  return [first, ...rest.slice(shift), ...rest.slice(0, shift)];
}

/* ------------------------------------------------------------------ */
/* /ikinci-el/<ilce>-ikinci-el-<tip>                                   */
/* ------------------------------------------------------------------ */

export function saleTitle(d: LocalDistrict, t: ProductType): string {
  return fitTitle(`${d.name} İkinci El ${t.title}`, [` – Spot ${t.title}`, " – Spot", ""]);
}

export function saleDescription(d: LocalDistrict, t: ProductType, count: number, priceText: string | null): string {
  const body =
    count > 0
      ? `${d.de} ikinci el ${t.name}: stokta ${count} ürün${priceText ? `, ${priceText}` : ""}.`
      : `${d.de} ikinci el ve spot ${t.name} arayanlar için Uğur Bey Spot.`;
  return fitDescription(body, [
    `Durumu yazılı ürünler, ${d.ye} teslimat, WhatsApp ile hızlı bilgi.`,
    `${d.ye} teslimat ve hızlı bilgi.`,
    "Stokta yoksa haber veriyoruz.",
  ]);
}

export function saleIntro(
  d: LocalDistrict,
  t: ProductType,
  count: number,
  priceText: string | null,
): string[] {
  const seed = `sale/${d.slug}/${t.slug}`;
  const openers = [
    `${d.de} ikinci el ${t.name} arıyorsanız Uğur Bey Spot'ta ürünün durumu ve varsa kusuru ürün sayfasında açıkça yazar; isterseniz mağazada çalışırken görürsünüz. ${d.name}, ${whereFromStore(d)}.`,
    `İkinci el ${t.name}, doğru seçildiğinde sıfırına göre ciddi tasarruf sağlar. Uğur Bey Spot, Konya Karatay'da ikinci el eşya alıp satan bir spotçu; ${d.de} oturanlar ürünü mağazada görebilir ya da fotoğraf ve videoyla uzaktan karar verebilir.`,
    `${d.name} için spot ${t.name} seçenekleri bu sayfada mağazadaki güncel stoktan listelenir. Ürünü almadan önce aşağıdaki kontrol listesine göz atın; aklınıza takılanı WhatsApp'tan sorun, ürünün videosunu çekip gönderelim.`,
  ];
  const stock =
    count > 0
      ? `Şu anda stokta ${count} adet ikinci el ${t.name} var${priceText ? `; fiyatlar ${priceText} aralığında` : ""}. Fiyat ürünün yaşına, markasına ve durumuna göre değişir.`
      : `Şu anda stokta ikinci el ${t.name} görünmüyor; stok sık yenileniyor. Aradığınız ölçüyü ve bütçeyi bırakırsanız uygun ürün gelince ilk size haber veririz.`;
  return [pick(openers, seed), stock, d.delivery];
}

export function saleFaq(d: LocalDistrict, t: ProductType, priceText: string | null): Faq[] {
  const items: Faq[] = [
    {
      q: `${d.de} ikinci el ${t.name} fiyatları ne kadar?`,
      a: priceText
        ? `Mağazamızdaki ikinci el ${t.name} ürünlerinin fiyatları şu an ${priceText} aralığında. Fiyat; marka, yaş ve kondisyona göre değişir, güncel fiyat her ürün sayfasında yazar.`
        : `Fiyat; marka, yaş ve kondisyona göre değişir. Şu an stokta ${t.name} görünmüyor; ihtiyacınızı bırakırsanız uygun ürün geldiğinde fiyatıyla birlikte haber veririz.`,
    },
    {
      q: `İkinci el ${t.name} alırken nelere dikkat etmeliyim?`,
      a: `${t.checklist.slice(0, 2).join(" ")} Mağazada ürünü çalışırken görebilir, uzaktaysanız video isteyebilirsiniz.`,
    },
    {
      q: `${t.title} ${d.ye} nasıl teslim ediliyor?`,
      a: `${d.delivery} ${t.group === "beyaz-esya" ? "Beyaz eşyalar dik ve sabitlenmiş taşınır." : "Ürün battaniyeyle sarılarak taşınır."}`,
    },
    {
      q: `Eski ${t.name} ürünümü verip yenisini alabilir miyim?`,
      a: `Çoğu durumda evet. Eskisinin fotoğrafını gönderin; değerini söyleyelim, yeni ürünün fiyatından düşelim. Teslimat sırasında eskisini aynı araçla alırız.`,
    },
  ];
  const shift = stableHash(`faq/${d.slug}/${t.slug}`) % items.length;
  return [...items.slice(shift), ...items.slice(0, shift)];
}

/* ------------------------------------------------------------------ */
/* /esya-alan/<ilce>-spot-esya-alanlar                                 */
/* ------------------------------------------------------------------ */

export function buyTitle(d: LocalDistrict): string {
  return fitTitle(`${d.name} Spot Eşya Alanlar`, [" – İkinci El Eşya Alımı", " – Spotçu", ""]);
}

export function buyDescription(d: LocalDistrict): string {
  return fitDescription(
    `${d.de} spot ve ikinci el eşya alan yer: beyaz eşya, koltuk, mobilya ve elektronik.`,
    [
      "Fotoğraf gönderin, ön fiyat verelim; evden söküp alıyoruz.",
      "Fotoğrafla ön fiyat, evden alım.",
    ],
  );
}

export function buyIntro(d: LocalDistrict): string[] {
  const seed = `buy/${d.slug}`;
  const openers = [
    `${d.de} eşyasını satmak isteyenler genelde iki şeyden çekinir: eşyanın değerinin altında gitmesi ve taşıma derdi. Uğur Bey Spot olarak ${d.ye} gelip eşyayı yerinde görüyor, anlaşırsak söküp taşımayı kendimiz yapıyoruz.`,
    `Taşınıyor, evi küçültüyor ya da eşyalarınızı yeniliyorsanız elinizdeki buzdolabı, çamaşır makinesi, koltuk ve dolabı tek tek ilana koymanıza gerek yok. ${d.de} spot eşya alan bir yer arıyorsanız fotoğrafları gönderin, ön fiyatı söyleyelim.`,
    `Spotçuya eşya satmanın en kolay yolu önce fotoğrafla fiyat konuşmak. ${d.name}, ${whereFromStore(d)}; fotoğraflara bakıp ön fiyat veriyor, gerekirse adrese gelip son fiyatı yerinde söylüyoruz.`,
  ];
  return [
    pick(openers, seed),
    d.local,
    "Aldığımız başlıca eşyalar: buzdolabı, çamaşır ve bulaşık makinesi, fırın, derin dondurucu, klima, televizyon, koltuk takımı, masa-sandalye ve küçük ev aletleri. Toplu ev boşaltmalarında tek tek değil, hepsine birlikte fiyat veriyoruz.",
  ];
}

export function buyFaq(d: LocalDistrict): Faq[] {
  const items: Faq[] = [
    {
      q: `${d.de} ikinci el eşya alan yerler hangileri?`,
      a: `Uğur Bey Spot, Konya Karatay'daki mağazasıyla ${d.de} de spot ve ikinci el eşya alıyor. Eşyanın fotoğrafını WhatsApp'tan ya da Eşyanı Sat sayfasından gönderin, ön fiyatı söyleyelim.`,
    },
    {
      q: "Eşyamın fiyatı nasıl belirleniyor?",
      a: "Marka, model, yaş, çalışma durumu ve görünüşe bakıyoruz; ürünün mağazada kaça satılabileceğine göre teklif veriyoruz. Fotoğraftan ön fiyat veriyoruz, son fiyat eşyayı gördükten sonra netleşir.",
    },
    {
      q: `${d.dan} eşyayı siz mi alıyorsunuz, taşıma ücreti var mı?`,
      a: `Anlaşırsak eşyayı ${d.ye} gelip kendimiz söküp taşıyoruz. Uzak ilçelerde aynı güne başka alım ya da teslimat denk getirerek yol masrafını düşük tutuyoruz; durum varsa önceden söylüyoruz.`,
    },
    {
      q: "Bozuk ya da çok eski eşya alıyor musunuz?",
      a: "Arızalı ya da yıpranmış eşyayı da fotoğrafına bakıp değerlendiriyoruz; değeri düşükse ya da alamayacaksak bunu baştan açıkça söylüyoruz.",
    },
    {
      q: "Ödemeyi ne zaman yapıyorsunuz?",
      a: "Ödeme, eşyayı teslim aldığımızda anlaştığımız tutar ve yöntemle yapılır; ayrıntıyı teklif sırasında konuşuyoruz.",
    },
  ];
  const [first, ...rest] = items;
  const shift = stableHash(`faq/buy/${d.slug}`) % rest.length;
  return [first, ...rest.slice(shift), ...rest.slice(0, shift)];
}
