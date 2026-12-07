"use client";
// Admin › Google Ads › Analytics › Ayarlar ve Search Console › site haritası yönetimi.
// Yazma işlemleri sunucuda da super_admin / admin rolü ister; burada yalnız düğmeler gizlenir.
import { useCallback, useEffect, useState } from "react";
import { Link2, Plus, RefreshCw, Save, Settings2, Star, Trash2, Unlink } from "./icons";
import { Button, Field, Input, RowSkeleton, Select, Switch, cx, panelCall, useConfirm, useToast } from "./kit";
import { OLCUM_AD, type GaAyar, type GoogleVeriDurum, type OlcumAyar } from "@/lib/google-ads/ileri-model";
import { URL_, err, sayi } from "./ortak";

type Yanit = { ayar?: GaAyar; kurulum?: GoogleVeriDurum; hata?: string };

const SAAT = ["Europe/Istanbul", "Europe/London", "Europe/Berlin", "UTC"];
const PARA = ["TRY", "EUR", "USD"];
// sitenin gönderdiği / GA'nın kendiliğinden topladığı olayların Türkçe karşılığı
const OLAY_AD: Record<string, string> = {
  page_view: "Sayfa görüntüleme",
  session_start: "Oturum başlangıcı",
  first_visit: "İlk ziyaret",
  user_engagement: "Etkileşim",
  scroll: "Kaydırma",
  click: "Dış bağlantı tıklaması",
  view_search_results: "Site içi arama",
  form_start: "Form başlatma",
  form_submit: "Form gönderme",
  file_download: "Dosya indirme",
  purchase: "Satın alma",
  iletisim_tiklama: "Telefon / WhatsApp tıklaması",
  generate_lead: "Talep bırakma",
};
// önemli olay yapılması önerilenler
const ONERI = new Set(["purchase", "iletisim_tiklama", "generate_lead", "form_submit"]);

export function GaAyarPaneli({ yetkili, kurulumGoster }: { yetkili: boolean; kurulumGoster: (k: GoogleVeriDurum, yenile: () => void) => React.ReactNode }) {
  const [v, setV] = useState<Yanit | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const yukle = useCallback(async () => {
    setHata(null);
    try {
      setV(await panelCall<Yanit>(`${URL_}?gaAyar=1`));
    } catch (e) {
      setHata(err(e));
    }
  }, []);
  useEffect(() => {
    // yükleme bir sonraki turda başlar (effect içinde eşzamanlı setState olmasın)
    const t = setTimeout(() => void yukle(), 0);
    return () => clearTimeout(t);
  }, [yukle]);
  if (hata) return <div className="kga-demo kga-uyari">{hata}</div>;
  if (!v) return <RowSkeleton n={6} />;
  if (v.kurulum) return <>{kurulumGoster(v.kurulum, () => void yukle())}</>;
  if (!v.ayar) return <div className="kga-demo kga-uyari">{v.hata ?? "Analytics ayarları alınamadı."}</div>;
  const a = v.ayar;
  return (
    <>
      {!yetkili && <p className="kga-demo">Ayarları görebilirsin; değiştirmek için Süper Admin ya da Yönetici rolü gerekir.</p>}
      {!!a.eksik.length && (
        <details className="kgi-eksik">
          <summary>{a.eksik.length} ayar okunamadı (servis hesabının rolü “Düzenleyici” mi?)</summary>
          <ul>
            {a.eksik.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </details>
      )}
      <OnemliOlaylar a={a} yetkili={yetkili} yenile={yukle} />
      <div className="kga-iki">
        <MulkKarti a={a} yetkili={yetkili} yenile={yukle} />
        <AdsBaglantisi a={a} yetkili={yetkili} yenile={yukle} />
      </div>
      <div className="kga-iki">
        <Saklama a={a} yetkili={yetkili} yenile={yukle} />
        {a.olcum && a.akis && <Olcum ilk={a.olcum} kaynak={a.akis.kaynak} yetkili={yetkili} />}
      </div>
    </>
  );
}

type Kart = { a: GaAyar; yetkili: boolean; yenile: () => Promise<void> };

function useIslem() {
  const { toast } = useToast();
  const [mesgul, setMesgul] = useState<string | null>(null);
  const yap = async (anahtar: string, govde: Record<string, unknown>, tamam: string, sonra?: () => Promise<void> | void) => {
    setMesgul(anahtar);
    try {
      await panelCall(URL_, govde);
      toast(tamam);
      await sonra?.();
      return true;
    } catch (e) {
      toast(err(e), "err");
      return false;
    } finally {
      setMesgul(null);
    }
  };
  return { mesgul, yap };
}

// ───────────── önemli olaylar ─────────────
function OnemliOlaylar({ a, yetkili, yenile }: Kart) {
  const { mesgul, yap } = useIslem();
  const [yeni, setYeni] = useState("");
  const onemliSayi = a.olaylar.filter((o) => o.onemli).length;
  return (
    <section className="adm-card">
      <div className="adm-card-head">
        <h2 className="adm-h2">
          <Star className="adm-ico-sm" /> Önemli olaylar (dönüşümler)
        </h2>
        <span className="adm-hint">{onemliSayi} önemli olay · son 30 gün</span>
      </div>
      <p className="adm-hint">
        Açtığın olaylar Analytics’te “önemli olay” sayılır; raporlardaki “Önemli olay” sütunu ve Google Ads’e aktarım bunlardan gelir. Telefon ve WhatsApp tıklamaları sitede <code>iletisim_tiklama</code> olarak gönderiliyor.
      </p>
      <ul className="kgg-olay-liste">
        {a.olaylar.map((o) => (
          <li key={o.ad} className={cx(o.onemli && "is-on")}>
            <span>
              <b>{OLAY_AD[o.ad] ?? o.ad}</b>
              <small>
                <code>{o.ad}</code> · {sayi(o.sayi)} kez
                {!o.onemli && ONERI.has(o.ad) && <em> · önerilir</em>}
              </small>
            </span>
            <Switch
              checked={o.onemli}
              disabled={!yetkili || mesgul === o.ad || (o.onemli && !o.silinebilir)}
              onChange={(acik) => void yap(o.ad, { islem: "ga-olay", ad: o.ad, acik, kaynak: o.kaynak }, acik ? `“${o.ad}” önemli olay yapıldı` : `“${o.ad}” önemli olaydan çıkarıldı`, yenile)}
            />
          </li>
        ))}
        {!a.olaylar.length && <li className="adm-hint">Son 30 günde olay yok.</li>}
      </ul>
      {yetkili && (
        <form
          className="kgs-kelime-ekle"
          onSubmit={(e) => {
            e.preventDefault();
            const ad = yeni.trim();
            if (ad) void yap("yeni", { islem: "ga-olay", ad, acik: true }, `“${ad}” önemli olay yapıldı`, async () => {
              setYeni("");
              await yenile();
            });
          }}
        >
          <Input value={yeni} onChange={(e) => setYeni(e.target.value.replace(/[^A-Za-z0-9_]/g, ""))} placeholder="Henüz görünmeyen olay adı, ör. generate_lead" maxLength={40} />
          <Button type="submit" icon={Plus} loading={mesgul === "yeni"} disabled={!yeni.trim()}>
            Önemli olay ekle
          </Button>
        </form>
      )}
    </section>
  );
}

// ───────────── mülk ─────────────
function MulkKarti({ a, yetkili, yenile }: Kart) {
  const { mesgul, yap } = useIslem();
  const [saat, setSaat] = useState(a.mulk.saatDilimi || "Europe/Istanbul");
  const [para, setPara] = useState(a.mulk.paraBirimi || "TRY");
  const degisti = saat !== a.mulk.saatDilimi || para !== a.mulk.paraBirimi;
  const yanlis = a.mulk.saatDilimi !== "Europe/Istanbul" || a.mulk.paraBirimi !== "TRY";
  return (
    <section className="adm-card">
      <div className="adm-card-head">
        <h2 className="adm-h2">
          <Settings2 className="adm-ico-sm" /> Mülk
        </h2>
      </div>
      <dl className="kgg-bilgi">
        <dt>Ad</dt>
        <dd>{a.mulk.ad || "—"}</dd>
        <dt>Mülk kimliği</dt>
        <dd>
          <code>{a.mulk.id}</code>
        </dd>
        {a.akis && (
          <>
            <dt>Ölçüm kimliği</dt>
            <dd>
              <code>{a.akis.olcumKimligi}</code>
            </dd>
            <dt>Web akışı</dt>
            <dd>{a.akis.adres || a.akis.ad}</dd>
          </>
        )}
      </dl>
      <div className="kgs-izgara kgg-iki-alan">
        <Field label="Saat dilimi" hint="Günlük raporlar bu saate göre kesilir">
          <Select value={saat} disabled={!yetkili} onChange={(e) => setSaat(e.target.value)}>
            {[...new Set([a.mulk.saatDilimi, ...SAAT])].filter(Boolean).map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
        </Field>
        <Field label="Para birimi" hint="Satış gelirleri bu birimle gösterilir">
          <Select value={para} disabled={!yetkili} onChange={(e) => setPara(e.target.value)}>
            {[...new Set([a.mulk.paraBirimi, ...PARA])].filter(Boolean).map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
        </Field>
      </div>
      {yanlis && !degisti && <p className="kgi-not">Mağaza Konya’da ve fiyatlar TL: saat dilimi Europe/Istanbul, para birimi TRY olmalı.</p>}
      {yetkili && (
        <Button icon={Save} disabled={!degisti} loading={mesgul === "mulk"} onClick={() => void yap("mulk", { islem: "ga-mulk", saatDilimi: saat, paraBirimi: para }, "Mülk ayarları kaydedildi", yenile)}>
          Kaydet
        </Button>
      )}
    </section>
  );
}

// ───────────── Google Ads bağlantısı ─────────────
function AdsBaglantisi({ a, yetkili, yenile }: Kart) {
  const { mesgul, yap } = useIslem();
  const { confirm } = useConfirm();
  const hedef = a.adsHesap?.id.replace(/\D/g, "") ?? "";
  const bagli = !!hedef && a.adsLinkleri.some((l) => l.musteri === hedef);
  const bicim = (id: string) => id.replace(/^(\d{3})(\d{3})(\d{4})$/, "$1-$2-$3");
  return (
    <section className="adm-card">
      <div className="adm-card-head">
        <h2 className="adm-h2">
          <Link2 className="adm-ico-sm" /> Google Ads bağlantısı
        </h2>
      </div>
      <p className="adm-hint">Bağlıyken Analytics’teki önemli olaylar Google Ads’e dönüşüm olarak aktarılabilir, ziyaretçi kitleleri reklamda kullanılır.</p>
      {a.adsLinkleri.length ? (
        <ul className="kgg-haritalar">
          {a.adsLinkleri.map((l) => (
            <li key={l.kaynak} className="kgg-satir">
              <span>
                <b>{bicim(l.musteri)}</b>
                <small>
                  {l.musteri === hedef ? `${a.adsHesap?.ad} · ` : ""}kişiselleştirilmiş reklam {l.kisisel ? "açık" : "kapalı"}
                  {l.tarih ? ` · ${new Date(l.tarih).toLocaleDateString("tr-TR")}` : ""}
                </small>
              </span>
              {yetkili && (
                <button
                  type="button"
                  className="adm-iconbtn"
                  aria-label="Bağlantıyı kaldır"
                  disabled={mesgul === l.kaynak}
                  onClick={async () => {
                    if (!(await confirm({ title: "Analytics ↔ Ads bağlantısı kaldırılsın mı?", text: "Dönüşüm ve kitle aktarımı durur. Kampanyalar etkilenmez.", danger: true, ok: "Kaldır" }))) return;
                    void yap(l.kaynak, { islem: "ga-ads-kaldir", kaynak: l.kaynak }, "Bağlantı kaldırıldı", yenile);
                  }}
                >
                  <Unlink className="adm-ico-xs" />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="kgi-not">Analytics, Google Ads’e bağlı değil.</p>
      )}
      {yetkili && a.adsHesap && !bagli && (
        <Button variant="primary" icon={Link2} loading={mesgul === "bagla"} onClick={() => void yap("bagla", { islem: "ga-ads-bagla" }, "Analytics, Google Ads'e bağlandı", yenile)}>
          {a.adsHesap.ad} ({bicim(hedef)}) hesabına bağla
        </Button>
      )}
      {!a.adsHesap && <p className="adm-hint">Önce “Reklam özeti” sekmesinden Google Ads hesabını bağla.</p>}
    </section>
  );
}

// ───────────── veri saklama ─────────────
function Saklama({ a, yetkili, yenile }: Kart) {
  const { mesgul, yap } = useIslem();
  const [sure, setSure] = useState(a.saklama.sure || "TWO_MONTHS");
  const [sifirla, setSifirla] = useState(a.saklama.sifirla);
  const degisti = sure !== a.saklama.sure || sifirla !== a.saklama.sifirla;
  return (
    <section className="adm-card">
      <div className="adm-card-head">
        <h2 className="adm-h2">Veri saklama</h2>
      </div>
      <Field label="Ziyaretçi düzeyindeki veri ne kadar saklansın?" hint="Özet raporlar etkilenmez; Keşif (ayrıntılı) raporları bu süreden eskiye gidemez.">
        <Select value={sure} disabled={!yetkili} onChange={(e) => setSure(e.target.value)}>
          <option value="TWO_MONTHS">2 ay</option>
          <option value="FOURTEEN_MONTHS">14 ay (önerilen)</option>
          {a.saklama.sure && !["TWO_MONTHS", "FOURTEEN_MONTHS"].includes(a.saklama.sure) && <option value={a.saklama.sure}>{a.saklama.sure}</option>}
        </Select>
      </Field>
      <div className="kgs-satir">
        <Switch checked={sifirla} disabled={!yetkili} onChange={setSifirla} label="" />
        <span>Ziyaretçi geri gelince süreyi sıfırla</span>
      </div>
      {a.saklama.sure === "TWO_MONTHS" && !degisti && <p className="kgi-not">2 ayda geçen yılın aynı dönemiyle kıyaslama yapılamaz; 14 ay seç.</p>}
      {yetkili && (
        <Button icon={Save} disabled={!degisti} loading={mesgul === "saklama"} onClick={() => void yap("saklama", { islem: "ga-saklama", sure, sifirla }, "Veri saklama süresi kaydedildi", yenile)}>
          Kaydet
        </Button>
      )}
    </section>
  );
}

// ───────────── gelişmiş ölçüm ─────────────
function Olcum({ ilk, kaynak, yetkili }: { ilk: OlcumAyar; kaynak: string; yetkili: boolean }) {
  const { toast } = useToast();
  const [o, setO] = useState<OlcumAyar>(ilk);
  const [mesgul, setMesgul] = useState<string | null>(null);
  const degistir = async (alan: keyof OlcumAyar, deger: boolean) => {
    setMesgul(alan);
    try {
      const r = await panelCall<{ olcum: OlcumAyar }>(URL_, { islem: "ga-olcum", kaynak, alanlar: { [alan]: deger } });
      setO(r.olcum);
      toast(`${OLCUM_AD[alan]?.[0] ?? alan} ${deger ? "açıldı" : "kapatıldı"}`);
    } catch (e) {
      toast(err(e), "err");
    } finally {
      setMesgul(null);
    }
  };
  return (
    <section className="adm-card">
      <div className="adm-card-head">
        <h2 className="adm-h2">Gelişmiş ölçüm</h2>
        <span className="adm-hint">Kod eklemeden otomatik toplanan olaylar</span>
      </div>
      <ul className="kgg-olay-liste">
        {Object.entries(OLCUM_AD).map(([alan, [ad, aciklama]]) => {
          const k = alan as keyof OlcumAyar;
          const ana = alan === "streamEnabled";
          return (
            <li key={alan} className={cx(ana && "is-ana")}>
              <span>
                <b>{ad}</b>
                <small>{aciklama}</small>
              </span>
              <Switch checked={!!o[k]} disabled={!yetkili || !!mesgul || (!ana && !o.streamEnabled)} onChange={(v) => void degistir(k, v)} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ───────────── Search Console › site haritaları ─────────────
export type Harita = { yol: string; gonderildi: number; dizinde: number | null; hata: number; uyari: number; son: string | null };

export function SiteHaritalari({ haritalar, yetkili, yenile }: { haritalar: Harita[]; yetkili: boolean; yenile: () => Promise<void> | void }) {
  const { mesgul, yap } = useIslem();
  const { confirm } = useConfirm();
  const [yeni, setYeni] = useState(haritalar.length ? "" : "/sitemap.xml");
  const kisa = (y: string) => y.replace(/^https?:\/\/[^/]+/, "");
  return (
    <>
      {!haritalar.length ? (
        <p className="kgi-not">Search Console’a gönderilmiş site haritası yok. Aşağıdan /sitemap.xml gönder: Google yeni sayfaları daha hızlı bulur.</p>
      ) : (
        <ul className="kgg-haritalar">
          {haritalar.map((s) => (
            <li key={s.yol} className="kgg-satir">
              <span>
                <b>{kisa(s.yol)}</b>
                <small>
                  {sayi(s.gonderildi)} adres{s.dizinde != null ? ` · ${sayi(s.dizinde)} dizinde` : ""}
                  {s.hata ? ` · ${s.hata} hata` : ""}
                  {s.uyari ? ` · ${s.uyari} uyarı` : ""}
                  {s.son ? ` · son okuma ${new Date(s.son).toLocaleDateString("tr-TR")}` : " · henüz okunmadı"}
                </small>
              </span>
              {yetkili && (
                <span className="kgg-dugmeler">
                  <button type="button" className="adm-iconbtn" aria-label="Yeniden gönder" title="Yeniden gönder (Google tekrar okusun)" disabled={!!mesgul} onClick={() => void yap(`g:${s.yol}`, { islem: "sc-harita-gonder", yol: s.yol }, "Site haritası yeniden gönderildi", yenile)}>
                    <RefreshCw className="adm-ico-xs" />
                  </button>
                  <button
                    type="button"
                    className="adm-iconbtn"
                    aria-label="Kaldır"
                    title="Search Console'dan kaldır"
                    disabled={!!mesgul}
                    onClick={async () => {
                      if (!(await confirm({ title: `${kisa(s.yol)} kaldırılsın mı?`, text: "Yalnız Search Console listesinden çıkar; sitedeki dosya ve dizindeki sayfalar etkilenmez.", danger: true, ok: "Kaldır" }))) return;
                      void yap(`s:${s.yol}`, { islem: "sc-harita-sil", yol: s.yol }, "Site haritası kaldırıldı", yenile);
                    }}
                  >
                    <Trash2 className="adm-ico-xs" />
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {yetkili && (
        <form
          className="kgs-kelime-ekle"
          onSubmit={(e) => {
            e.preventDefault();
            if (yeni.trim()) void yap("yeni", { islem: "sc-harita-gonder", yol: yeni.trim() }, "Site haritası gönderildi", async () => {
              setYeni("");
              await yenile();
            });
          }}
        >
          <Input value={yeni} onChange={(e) => setYeni(e.target.value)} placeholder="/sitemap.xml" />
          <Button type="submit" icon={Plus} loading={mesgul === "yeni"} disabled={!yeni.trim()}>
            Gönder
          </Button>
        </form>
      )}
    </>
  );
}
