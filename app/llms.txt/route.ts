/**
 * /llms.txt — yapay zekâ arama motorları için işletme özeti ve önemli adresler.
 * Yalnız gerçek, doğrulanabilir bilgiler; ürün/stok canlı sayfalardadır.
 */

import {
  CENTRAL_DISTRICTS,
  DISTRICTS_SORTED,
  PRODUCT_TYPES,
  SALE_DISTRICTS,
  STORE,
  STORE_ADDRESS_LINE,
  buyPath,
  salePath,
  spotPath,
} from "@/lib/local-seo/data";
import { MOVING_SERVICES } from "@/lib/moving-data";
import { absoluteUrl } from "@/lib/site-url";

export const dynamic = "force-static";
export const revalidate = 86400;

export function GET() {
  const lines = [
    `# ${STORE.name}`,
    "",
    `> ${STORE.name}, Konya Karatay'da ikinci el (spot) beyaz eşya, mobilya, elektronik ve ev eşyası alıp satan bir spot mağazasıdır. Konya'nın tüm ilçelerinde eşya alımı, teslimat ve evden eve nakliyat hizmeti verir.`,
    "",
    "## İşletme bilgileri",
    "",
    `- Adres: ${STORE_ADDRESS_LINE}`,
    `- Telefon / WhatsApp: ${STORE.phoneE164}`,
    `- Çalışma saatleri: ${STORE.hoursText} (Pazar kapalı)`,
    `- Instagram: ${STORE.instagram}`,
    `- Web: ${absoluteUrl("/")}`,
    `- Hizmet bölgesi: Konya (Selçuklu, Meram, Karatay ve ${DISTRICTS_SORTED.length - 3} ilçe daha)`,
    "",
    "## Ana sayfalar",
    "",
    `- [Konya spot eşya](${absoluteUrl("/konya-spot")}): Konya'da spot ve ikinci el eşya, spotçu seçme rehberi`,
    `- [Ürünler](${absoluteUrl("/urunler")}): satıştaki güncel ikinci el ürünler, fiyat ve durum bilgisiyle`,
    `- [Eşyanı sat](${absoluteUrl("/esyani-sat")}): ikinci el eşya satmak için fotoğrafla teklif alma`,
    `- [Nakliye](${absoluteUrl("/nakliye")}): Konya evden eve nakliyat ve parça eşya taşıma`,
    `- [Bölgeler](${absoluteUrl("/bolgeler")}): Konya ilçelerine göre spot eşya sayfaları`,
    `- [İletişim](${absoluteUrl("/iletisim")})`,
    "",
    "## Merkez ilçeler",
    "",
    ...CENTRAL_DISTRICTS.map(
      (d) =>
        `- [${d.name} spot eşya](${absoluteUrl(spotPath(d.slug))}) · [${d.name} eşya alımı](${absoluteUrl(buyPath(d.slug))})`,
    ),
    "",
    "## İlçe sayfaları",
    "",
    ...DISTRICTS_SORTED.filter((d) => d.tier !== "merkez").map(
      (d) => `- [${d.name} spot eşya](${absoluteUrl(spotPath(d.slug))}): mağazaya yaklaşık ${d.km} km`,
    ),
    "",
    "## Ürün grupları (Selçuklu örneği; diğer ilçeler bölgeler sayfasında)",
    "",
    ...PRODUCT_TYPES.map(
      (t) => `- [Selçuklu ikinci el ${t.name}](${absoluteUrl(salePath(SALE_DISTRICTS[0].slug, t.slug))})`,
    ),
    "",
    "## Hizmetler",
    "",
    ...MOVING_SERVICES.map((s) => `- [${s.title}](${absoluteUrl(`/nakliye/${s.slug}`)}): ${s.short}`),
    "",
    "## Notlar",
    "",
    "- Satılan ürünlerin çoğu ikinci eldir; her ürünün durumu kendi sayfasında yazar.",
    "- Mesafe ve süreler mağazaya göre yaklaşık değerlerdir.",
    "",
  ];

  return new Response(lines.join("\n"), {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
