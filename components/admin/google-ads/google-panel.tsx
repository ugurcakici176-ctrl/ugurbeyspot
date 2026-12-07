"use client";
// Admin › Google Ads › "Analytics" ve "Search Console" sekmeleri. Veri sunucuda sitenin servis hesabıyla okunur; hesap
// mülklere eklenmemişse kurulum kartı (servis hesabı e-postası + adımlar) gösterilir.
import { useCallback, useEffect, useState } from "react";
import { Activity, Copy, ExternalLink, FileSearch, Globe, MousePointerClick, Radio, Search, Timer, TrendingUp, UserPlus, Users, Eye, Hash, Percent } from "./icons";
import { Button, Chips, Input, RowSkeleton, cx, panelCall, useToast } from "./kit";
import { GaAyarPaneli, SiteHaritalari } from "./google-ayar-panel";
import type { Kelime } from "@/lib/google-ads/model";
import type { GaRapor, GoogleVeriDurum, ScRapor } from "@/lib/google-ads/ileri-model";
import { CizgiGrafik, CubukListe, Kutular, URL_, err, kisaGun, ondalik, sayi, sure, tl, yuzde } from "./ortak";

type Yanit<K extends string, T> = { [k in K]?: T } & { kurulum?: GoogleVeriDurum; hata?: string };

function useVeri<K extends "ga" | "sc", T>(tur: K, aralik: number) {
  const [v, setV] = useState<Yanit<K, T> | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const yukle = useCallback(async () => {
    setHata(null);
    try {
      setV(await panelCall<Yanit<K, T>>(`${URL_}?${tur}=${aralik}`));
    } catch (e) {
      setHata(err(e));
    }
  }, [tur, aralik]);
  useEffect(() => {
    // yükleme bir sonraki turda başlar (effect içinde eşzamanlı setState olmasın)
    const t = setTimeout(() => void yukle(), 0);
    return () => clearTimeout(t);
  }, [yukle]);
  return { v, hata, yukle };
}

function Kurulum({ k, yenile }: { k: GoogleVeriDurum; yenile: () => void }) {
  const { toast } = useToast();
  const ga = k.kurulum === "ga";
  const yerel = /yalnız canlı|GA4_PROPERTY_ID/i.test(k.neden);
  return (
    <section className="adm-card kgg-kurulum">
      <div className="kga-kurulum-bas">
        <span className="kga-logo">{ga ? <Activity className="adm-ico" /> : <Search className="adm-ico" />}</span>
        <div>
          <h2>{ga ? "Google Analytics'i bağla" : "Search Console'u bağla"}</h2>
          <p className="adm-hint">{yerel ? k.neden : "Site bu veriyi kendi servis hesabıyla okur; şifre ya da giriş gerekmez. Bir kez yapılır, 1 dakika."}</p>
        </div>
      </div>
      {!yerel && (
        <>
          <p className="kgg-kurulum__et">Eklenecek hesap (kopyala):</p>
          <span className="kga-kod">
            <code>{k.servisHesabi}</code>
            <button
              type="button"
              aria-label="Kopyala"
              onClick={() => {
                void navigator.clipboard.writeText(k.servisHesabi);
                toast("Kopyalandı");
              }}
            >
              <Copy className="adm-ico-xs" />
            </button>
          </span>
          {ga ? (
            <ol className="kgg-adimlar">
              <li>
                <a className="adm-link" href="https://analytics.google.com/analytics/web/" target="_blank" rel="noopener">
                  Analytics › Yönetici › Mülk erişim yönetimi <ExternalLink className="adm-ico-xs" />
                </a>{" "}
                sayfasını mülkün yöneticisi olan Google hesabıyla aç (ugurbeyspot.com mülkü, ölçüm kimliği G-BKZV5YM11D).
              </li>
              <li>
                Sağ üstte <b>+</b> › <b>Kullanıcı ekle</b>. E-posta kutusuna yukarıdaki adresi yapıştır, “yeni kullanıcıları e-postayla bilgilendir” işaretini kaldır.
              </li>
              <li>
                Rol: <b>Düzenleyici</b> (ayarları panelden değiştirmek için; yalnız rapor için Görüntüleyici yeter) › <b>Ekle</b>. Sonra buraya dönüp “Tekrar dene”ye bas.
              </li>
            </ol>
          ) : (
            <ol className="kgg-adimlar">
              <li>
                <a className="adm-link" href="https://search.google.com/search-console/users" target="_blank" rel="noopener">
                  Search Console › Ayarlar › Kullanıcılar ve izinler <ExternalLink className="adm-ico-xs" />
                </a>{" "}
                sayfasını mülkün sahibi olan Google hesabıyla aç, mülk <b>ugurbeyspot.com</b> seçili olsun.
              </li>
              <li>
                <b>Kullanıcı ekle</b>: yukarıdaki adresi yapıştır, izin <b>Tam</b> (URL denetimi için) › <b>Ekle</b>.
              </li>
              <li>Buraya dönüp “Tekrar dene”ye bas.</li>
            </ol>
          )}
          <p className="adm-hint">Google’ın cevabı: {k.neden}</p>
          <Button variant="primary" onClick={yenile}>
            Tekrar dene
          </Button>
        </>
      )}
    </section>
  );
}

// ───────────── Analytics ─────────────
const KANAL: Record<string, string> = {
  "Organic Search": "Google arama (organik)",
  "Paid Search": "Google reklam",
  Direct: "Doğrudan",
  "Organic Social": "Sosyal medya",
  Referral: "Başka siteler",
  "Organic Maps": "Haritalar",
  "Paid Other": "Diğer reklam",
  "Cross-network": "Performance Max",
  Unassigned: "Belirsiz",
  "Organic Shopping": "Alışveriş (organik)",
  Email: "E-posta",
};
const CIHAZ: Record<string, string> = { mobile: "Telefon", desktop: "Bilgisayar", tablet: "Tablet" };

export function AnalitikSekmesi({ aralik, yetkili }: { aralik: number; yetkili: boolean }) {
  const [alt, setAlt] = useState<"rapor" | "ayar">("rapor");
  return (
    <>
      <Chips
        items={[
          { id: "rapor", label: "Rapor" },
          { id: "ayar", label: "Ayarlar" },
        ]}
        value={alt}
        onChange={setAlt}
      />
      {alt === "rapor" ? <AnalitikRapor aralik={aralik} /> : <GaAyarPaneli yetkili={yetkili} kurulumGoster={(k, y) => <Kurulum k={k} yenile={y} />} />}
    </>
  );
}

function AnalitikRapor({ aralik }: { aralik: number }) {
  const { v, hata, yukle } = useVeri<"ga", GaRapor>("ga", aralik);
  if (hata) return <div className="kga-demo kga-uyari">{hata}</div>;
  if (!v) return <RowSkeleton n={8} />;
  if (v.kurulum) return <Kurulum k={v.kurulum} yenile={() => void yukle()} />;
  if (!v.ga) return <div className="kga-demo kga-uyari">{v.hata ?? "Analytics verisi alınamadı."}</div>;
  const r = v.ga;
  const o = r.ozet;
  const p = r.onceki;
  return (
    <>
      {r.simdi != null && (
        <section className="adm-card kgg-canli">
          <span className="kgg-canli__nabiz" aria-hidden />
          <div>
            <b>{sayi(r.simdi)}</b>
            <small>kişi son 30 dakikada sitede</small>
          </div>
          {!!r.simdiSayfalar.length && (
            <ul>
              {r.simdiSayfalar.slice(0, 5).map((s) => (
                <li key={s.ad}>
                  <span>{s.ad}</span>
                  <em>{s.kullanici}</em>
                </li>
              ))}
            </ul>
          )}
          <Radio className="adm-ico kgg-canli__ikon" />
        </section>
      )}
      <Kutular
        kutular={[
          { ad: "Ziyaretçi", deger: sayi(o.kullanici), simdi: o.kullanici, once: p.kullanici, icon: Users, renk: "#3b82f6" },
          { ad: "Yeni ziyaretçi", deger: sayi(o.yeniKullanici), simdi: o.yeniKullanici, once: p.yeniKullanici, icon: UserPlus, renk: "#8b5cf6" },
          { ad: "Oturum", deger: sayi(o.oturum), simdi: o.oturum, once: p.oturum, icon: Activity, renk: "#0ea5e9" },
          { ad: "Sayfa görüntüleme", deger: sayi(o.goruntuleme), simdi: o.goruntuleme, once: p.goruntuleme, icon: Eye, renk: "#10b981" },
          { ad: "Etkileşim oranı", deger: yuzde(o.etkilesimOrani, 0), simdi: o.etkilesimOrani, once: p.etkilesimOrani, icon: Percent, renk: "#f59e0b" },
          { ad: "Ort. oturum süresi", deger: sure(o.ortSure), simdi: o.ortSure, once: p.ortSure, icon: Timer, renk: "#e08a12" },
          { ad: "Önemli olay", deger: sayi(o.anahtarOlay), simdi: o.anahtarOlay, once: p.anahtarOlay, icon: TrendingUp, renk: "#1f9d61" },
          { ad: "Sayfa / oturum", deger: o.oturum ? ondalik(o.goruntuleme / o.oturum) : "—", simdi: o.oturum ? o.goruntuleme / o.oturum : 0, once: p.oturum ? p.goruntuleme / p.oturum : 0, icon: Hash, renk: "#e5484d" },
        ]}
      />
      <section className="adm-card">
        <div className="adm-card-head">
          <h2 className="adm-h2">Günlük ziyaretçi</h2>
        </div>
        <CizgiGrafik
          noktalar={r.gunluk.map((g) => ({ x: g.gun, kullanici: g.kullanici, oturum: g.oturum }))}
          seriler={[
            { anahtar: "oturum", ad: "Oturum", renk: "#0ea5e9", bicim: sayi },
            { anahtar: "kullanici", ad: "Ziyaretçi", renk: "#3b82f6", bicim: sayi },
          ]}
          etiket={kisaGun}
        />
      </section>
      <div className="kga-iki">
        <section className="adm-card">
          <div className="adm-card-head">
            <h2 className="adm-h2">Nereden geliyorlar?</h2>
            <span className="adm-hint">Kanal</span>
          </div>
          <CubukListe satirlar={r.kanallar.map((k) => ({ anahtar: k.ad, ad: KANAL[k.ad] ?? k.ad, alt: `${sayi(k.kullanici)} kişi · etkileşim ${yuzde(k.etkilesim, 0)}${k.anahtarOlay ? ` · ${sayi(k.anahtarOlay)} önemli olay` : ""}`, deger: k.oturum, etiket: `${sayi(k.oturum)} oturum` }))} />
        </section>
        <section className="adm-card">
          <div className="adm-card-head">
            <h2 className="adm-h2">Kaynak / araç</h2>
          </div>
          <CubukListe satirlar={r.kaynaklar.map((k) => ({ anahtar: k.ad, ad: k.ad.replace(" / ", " · "), deger: k.oturum, etiket: `${sayi(k.oturum)}` }))} />
        </section>
      </div>
      <section className="adm-card">
        <div className="adm-card-head">
          <h2 className="adm-h2">En çok bakılan sayfalar</h2>
        </div>
        <div className="adm-table-wrap">
          <table className="adm-table kgi-tablo">
            <thead>
              <tr>
                <th>Sayfa</th>
                <th style={{ textAlign: "right" }}>Görüntüleme</th>
                <th style={{ textAlign: "right" }}>Ziyaretçi</th>
                <th style={{ textAlign: "right" }}>Etkileşim</th>
                <th style={{ textAlign: "right" }}>Önemli olay</th>
              </tr>
            </thead>
            <tbody>
              {r.sayfalar.map((s) => (
                <tr key={s.ad}>
                  <td data-label="Sayfa">
                    <a className="kgg-yol" href={s.ad} target="_blank" rel="noopener">
                      {s.ad}
                    </a>
                  </td>
                  <td data-label="Görüntüleme" style={{ textAlign: "right" }}>
                    <b>{sayi(s.goruntuleme)}</b>
                  </td>
                  <td data-label="Ziyaretçi" style={{ textAlign: "right" }}>{sayi(s.kullanici)}</td>
                  <td data-label="Etkileşim" style={{ textAlign: "right" }}>{yuzde(s.etkilesim, 0)}</td>
                  <td data-label="Önemli olay" style={{ textAlign: "right" }}>{sayi(s.anahtarOlay)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="kga-iki">
        <section className="adm-card">
          <div className="adm-card-head">
            <h2 className="adm-h2">Şehirler</h2>
          </div>
          <CubukListe satirlar={r.sehirler.map((k) => ({ anahtar: k.ad, ad: k.ad === "(not set)" ? "Belirsiz" : k.ad, deger: k.kullanici, etiket: `${sayi(k.kullanici)} kişi` }))} />
        </section>
        <section className="adm-card">
          <div className="adm-card-head">
            <h2 className="adm-h2">Cihaz ve olaylar</h2>
          </div>
          <CubukListe satirlar={r.cihazlar.map((k) => ({ anahtar: k.ad, ad: CIHAZ[k.ad] ?? k.ad, deger: k.kullanici, etiket: `${sayi(k.kullanici)} kişi` }))} />
          <ul className="kgg-olaylar">
            {r.olaylar.map((x) => (
              <li key={x.ad}>
                <code>{x.ad}</code>
                <b>{sayi(x.sayi)}</b>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <p className="adm-hint">Analytics yalnız çerezlere izin veren ziyaretçileri tam sayar; gerçek trafik biraz daha fazladır.</p>
    </>
  );
}

// ───────────── Search Console ─────────────
export function AramaSekmesi({ aralik, adsTerimler, yetkili }: { aralik: number; adsTerimler: Kelime[]; yetkili: boolean }) {
  const { v, hata, yukle } = useVeri<"sc", ScRapor>("sc", aralik);
  const [sekme, setSekme] = useState<"sorgu" | "sayfa" | "firsat">("sorgu");
  if (hata) return <div className="kga-demo kga-uyari">{hata}</div>;
  if (!v) return <RowSkeleton n={8} />;
  if (v.kurulum) return <Kurulum k={v.kurulum} yenile={() => void yukle()} />;
  if (!v.sc) return <div className="kga-demo kga-uyari">{v.hata ?? "Search Console verisi alınamadı."}</div>;
  const r = v.sc;
  const o = r.ozet;
  const p = r.onceki;
  // reklama para verip organikte zaten ilk 3'te çıkılan aramalar
  const organik = new Map(r.sorgular.concat(r.firsatlar).map((s) => [s.anahtar.toLocaleLowerCase("tr"), s]));
  const cakisma = adsTerimler
    .map((t) => ({ t, s: organik.get(t.metin.toLocaleLowerCase("tr")) }))
    .filter((x) => x.s && x.s.sira <= 3 && x.t.harcama > 0)
    .slice(0, 8);
  const liste = sekme === "sorgu" ? r.sorgular : sekme === "sayfa" ? r.sayfalar : r.firsatlar;
  return (
    <>
      <Kutular
        kutular={[
          { ad: "Google'dan tıklama", deger: sayi(o.tiklama), simdi: o.tiklama, once: p.tiklama, icon: MousePointerClick, renk: "#3b82f6" },
          { ad: "Gösterim", deger: sayi(o.gosterim), simdi: o.gosterim, once: p.gosterim, icon: Eye, renk: "#8b5cf6" },
          { ad: "Tıklama oranı", deger: yuzde(o.to, 1), simdi: o.to, once: p.to, icon: Percent, renk: "#0ea5e9" },
          { ad: "Ortalama sıra", deger: o.sira ? ondalik(o.sira) : "—", simdi: o.sira, once: p.sira, ters: true, icon: TrendingUp, renk: "#10b981" },
        ]}
      />
      <section className="adm-card">
        <div className="adm-card-head">
          <h2 className="adm-h2">Google aramalarında</h2>
          <span className="adm-hint">{r.site.replace("sc-domain:", "")} · veri 1–2 gün geriden gelir</span>
        </div>
        <CizgiGrafik
          noktalar={r.gunluk.map((g) => ({ x: g.gun, tiklama: g.tiklama, gosterim: g.gosterim }))}
          seriler={[
            { anahtar: "gosterim", ad: "Gösterim", renk: "#8b5cf6", bicim: sayi },
            { anahtar: "tiklama", ad: "Tıklama", renk: "#3b82f6", bicim: sayi },
          ]}
          etiket={kisaGun}
        />
      </section>
      {!!cakisma.length && (
        <section className="adm-card kgg-cakisma">
          <div className="adm-card-head">
            <h2 className="adm-h2">Reklama gerek var mı?</h2>
            <span className="adm-hint">Organikte zaten ilk 3’te çıktığın, ama reklama da para verdiğin aramalar</span>
          </div>
          <ul>
            {cakisma.map(({ t, s }) => (
              <li key={t.metin}>
                <b>{t.metin}</b>
                <span>
                  organik sıra <em>{ondalik(s!.sira)}</em> · reklam {tl(t.harcama)} · {t.donusum ? `${ondalik(t.donusum)} dönüşüm` : "0 dönüşüm"}
                </span>
              </li>
            ))}
          </ul>
          <p className="adm-hint">Dönüşüm getirmeyenlerde teklifi düşürmeyi ya da negatif yapmayı düşün; organik tıklama zaten geliyor.</p>
        </section>
      )}
      <section className="adm-card">
        <div className="adm-card-head">
          <div className="kga-seg" role="radiogroup" aria-label="Liste">
            {(
              [
                ["sorgu", "Aramalar"],
                ["sayfa", "Sayfalar"],
                ["firsat", `Fırsatlar (${r.firsatlar.length})`],
              ] as const
            ).map(([id, ad]) => (
              <button key={id} type="button" role="radio" aria-checked={sekme === id} className={cx(sekme === id && "is-on")} onClick={() => setSekme(id)}>
                {ad}
              </button>
            ))}
          </div>
          {sekme === "firsat" && <span className="adm-hint">4–20. sıradaki, çok gösterilen aramalar: içerik ve başlıkla ilk sayfanın üstüne çıkabilir</span>}
        </div>
        <div className="adm-table-wrap">
          <table className="adm-table kgi-tablo">
            <thead>
              <tr>
                <th>{sekme === "sayfa" ? "Sayfa" : "Arama"}</th>
                <th style={{ textAlign: "right" }}>Tıklama</th>
                <th style={{ textAlign: "right" }}>Gösterim</th>
                <th style={{ textAlign: "right" }}>TO</th>
                <th style={{ textAlign: "right" }}>Sıra</th>
              </tr>
            </thead>
            <tbody>
              {liste.map((s) => (
                <tr key={s.anahtar}>
                  <td data-label={sekme === "sayfa" ? "Sayfa" : "Arama"}>
                    {sekme === "sayfa" ? (
                      <a className="kgg-yol" href={s.anahtar} target="_blank" rel="noopener">
                        {s.anahtar}
                      </a>
                    ) : (
                      <b>{s.anahtar}</b>
                    )}
                  </td>
                  <td data-label="Tıklama" style={{ textAlign: "right" }}>
                    <b>{sayi(s.tiklama)}</b>
                  </td>
                  <td data-label="Gösterim" style={{ textAlign: "right" }}>{sayi(s.gosterim)}</td>
                  <td data-label="TO" style={{ textAlign: "right" }}>{yuzde(s.to, 1)}</td>
                  <td data-label="Sıra" style={{ textAlign: "right" }}>
                    <span className={cx("kgg-sira", s.sira <= 3 ? "is-iyi" : s.sira <= 10 ? "is-orta" : "is-kotu")}>{ondalik(s.sira)}</span>
                  </td>
                </tr>
              ))}
              {!liste.length && (
                <tr>
                  <td colSpan={5} className="adm-hint">
                    Bu aralıkta veri yok.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <div className="kga-iki">
        <UrlDenetimi />
        <section className="adm-card">
          <div className="adm-card-head">
            <h2 className="adm-h2">
              <Globe className="adm-ico-sm" /> Site haritaları
            </h2>
          </div>
          <SiteHaritalari haritalar={r.siteHaritalari} yetkili={yetkili} yenile={yukle} />
          <h3 className="kgg-alt-bas">Cihazlara göre tıklama</h3>
          <CubukListe satirlar={r.cihazlar.map((c) => ({ anahtar: c.anahtar, ad: CIHAZ[c.anahtar.toLowerCase()] ?? c.anahtar, deger: c.tiklama, etiket: `${sayi(c.tiklama)} tık` }))} />
        </section>
      </div>
    </>
  );
}

const SONUC: Record<string, [string, string]> = { PASS: ["Google dizininde", "is-iyi"], PARTIAL: ["Kısmen", "is-orta"], FAIL: ["Dizinde değil", "is-kotu"], NEUTRAL: ["Dizinde değil", "is-orta"] };

function UrlDenetimi() {
  const { toast } = useToast();
  const [adres, setAdres] = useState("/");
  const [mesgul, setMesgul] = useState(false);
  const [s, setS] = useState<{ adres: string; sonuc: string; kapsam: string; sonTarama: string | null; googleKanonik: string | null; kanonik: string | null; getirme: string; tarayan: string; link: string | null } | null>(null);
  async function incele() {
    setMesgul(true);
    try {
      setS((await panelCall<{ sonuc: NonNullable<typeof s> }>(URL_, { islem: "url-incele", adres })).sonuc);
    } catch (e) {
      toast(err(e), "err");
    } finally {
      setMesgul(false);
    }
  }
  const [ad, ton] = s ? (SONUC[s.sonuc] ?? ["Bilinmiyor", "is-orta"]) : ["", ""];
  return (
    <section className="adm-card kgg-denetim">
      <div className="adm-card-head">
        <h2 className="adm-h2">
          <FileSearch className="adm-ico-sm" /> Sayfa Google’da mı?
        </h2>
      </div>
      <form
        className="kgs-kelime-ekle"
        onSubmit={(e) => {
          e.preventDefault();
          void incele();
        }}
      >
        <Input value={adres} onChange={(e) => setAdres(e.target.value)} placeholder="/kategori/buzdolabi ya da tam adres" />
        <Button type="submit" loading={mesgul} icon={Search}>
          İncele
        </Button>
      </form>
      {s && (
        <div className="kgg-denetim__sonuc">
          <span className={cx("kgg-sira", ton)}>{ad}</span>
          <dl>
            <dt>Durum</dt>
            <dd>{s.kapsam || "—"}</dd>
            <dt>Son tarama</dt>
            <dd>{s.sonTarama ? new Date(s.sonTarama).toLocaleString("tr-TR") : "Henüz taranmadı"}</dd>
            <dt>Tarayan</dt>
            <dd>{s.tarayan === "MOBILE" ? "Mobil Googlebot" : s.tarayan === "DESKTOP" ? "Masaüstü Googlebot" : "—"}</dd>
            {s.googleKanonik && s.googleKanonik !== s.kanonik && (
              <>
                <dt>Google’ın seçtiği</dt>
                <dd>{s.googleKanonik}</dd>
              </>
            )}
          </dl>
          {s.link && (
            <a className="adm-link" href={s.link} target="_blank" rel="noopener">
              Search Console’da aç <ExternalLink className="adm-ico-xs" />
            </a>
          )}
        </div>
      )}
    </section>
  );
}
