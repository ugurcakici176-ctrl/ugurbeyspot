#!/usr/bin/env node
/**
 * IndexNow: canlı sitemap'teki tüm adresleri Bing / Yandex ve IndexNow
 * ortaklarına bildirir (Google IndexNow kullanmaz; Google için Search Console).
 *
 * Kullanım:  node scripts/indexnow.mjs            → tüm sitemap
 *            node scripts/indexnow.mjs --dry      → yalnız listeler, göndermez
 *            node scripts/indexnow.mjs /spot/meram /bolgeler   → yalnız bu yollar
 *
 * Anahtar dosyası: public/<KEY>.txt (sır değildir, alan adı sahipliğinin kanıtı).
 */

const SITE = "https://ugurbeyspot.com";
const KEY = "ffae88fb9012f04cf0b7bffbdabdd3ef";
const ENDPOINT = "https://api.indexnow.org/indexnow";
const BATCH = 10000; // IndexNow tek istekte en çok 10.000 adres kabul eder

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const paths = args.filter((a) => !a.startsWith("--"));

async function sitemapUrls() {
  const res = await fetch(`${SITE}/sitemap.xml`, { headers: { "user-agent": "indexnow-script" } });
  if (!res.ok) throw new Error(`sitemap okunamadı: HTTP ${res.status}`);
  const xml = await res.text();
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) =>
    m[1].replace(/&amp;/g, "&"),
  );
}

async function main() {
  const host = new URL(SITE).host;

  // Anahtar dosyası canlıda erişilebilir mi?
  const keyRes = await fetch(`${SITE}/${KEY}.txt`);
  const keyText = keyRes.ok ? (await keyRes.text()).trim() : "";
  if (keyText !== KEY) {
    console.warn(`Uyarı: ${SITE}/${KEY}.txt canlıda bulunamadı ya da içerik farklı (HTTP ${keyRes.status}). Önce yayınlayın.`);
    if (!dry) process.exit(1);
  }

  const urls = [
    ...new Set(
      (paths.length ? paths.map((p) => new URL(p, SITE).toString()) : await sitemapUrls()).filter(
        (u) => new URL(u).host === host,
      ),
    ),
  ];
  console.log(`${urls.length} adres bulundu.`);
  if (dry) {
    for (const u of urls) console.log(u);
    return;
  }

  for (let i = 0; i < urls.length; i += BATCH) {
    const urlList = urls.slice(i, i + BATCH);
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList }),
    });
    // 200 = alındı, 202 = alındı (anahtar doğrulaması bekliyor)
    console.log(`Gönderildi ${i + 1}–${i + urlList.length}: HTTP ${res.status} ${res.statusText}`);
    if (res.status >= 400) {
      console.error(await res.text().catch(() => ""));
      process.exitCode = 1;
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
