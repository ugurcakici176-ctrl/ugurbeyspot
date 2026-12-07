"use client";
// Admin › Google Ads › "Yeni kampanya": şablon → hedef & bütçe → anahtar kelimeler (Google'dan fikir + hacim) → reklam metni
// (canlı Google önizlemesi) → önce Google'a DOĞRULAT, sonra oluştur. Kampanya her zaman DURAKLATILMIŞ açılır.
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock, Lightbulb, MapPin, Plus, Search, ShieldCheck, Sparkles, Trash2, X } from "./icons";
import { Button, Chips, Field, Input, Select, Switch, Textarea, cx, panelCall, useConfirm, useToast } from "./kit";
import { SABLONLAR, SINIR, taslakHatalari, type Eslesme, type KampanyaTaslak } from "@/lib/google-ads/ileri-model";
import { URL_, err, sayi, tl } from "./ortak";

const BOS: KampanyaTaslak = {
  ad: "",
  butce: 150,
  teklif: "tiklama",
  hedef: { tur: "yaricap", km: 25 },
  saatler: true,
  kelimeler: [],
  negatifler: [],
  url: "",
  yol1: "",
  yol2: "",
  basliklar: ["", "", ""],
  aciklamalar: ["", ""],
};
type Fikir = { metin: string; aylik: number; rekabet: string; tbmAlt: number; tbmUst: number };
const REKABET: Record<string, string> = { LOW: "düşük", MEDIUM: "orta", HIGH: "yüksek" };

export function KampanyaSihirbazi({ siteUrl, yetkili, onOlustu }: { siteUrl: string; yetkili: boolean; onOlustu: () => void }) {
  const { toast } = useToast();
  const { confirm } = useConfirm();
  const kok = siteUrl.replace(/\/$/, "");
  const [t, setT] = useState<KampanyaTaslak>({ ...BOS, url: `${kok}/` });
  const [sablon, setSablon] = useState<string>("");
  const [sayfalar, setSayfalar] = useState<string[]>([]);
  const [yeniKelime, setYeniKelime] = useState("");
  const [eslesme, setEslesme] = useState<Eslesme>("PHRASE");
  const [fikirler, setFikirler] = useState<Fikir[] | null>(null);
  const [fikirMesgul, setFikirMesgul] = useState(false);
  const [konumQ, setKonumQ] = useState("");
  const [konumSonuc, setKonumSonuc] = useState<{ rn: string; ad: string; tur: string }[]>([]);
  const [dogrulandi, setDogrulandi] = useState<string | null>(null);
  const [mesgul, setMesgul] = useState<"dogrula" | "olustur" | null>(null);
  const [sonuc, setSonuc] = useState<{ kampanya?: string; uyarilar: string[] } | null>(null);
  const set = <K extends keyof KampanyaTaslak>(k: K, v: KampanyaTaslak[K]) => {
    setT((x) => ({ ...x, [k]: v }));
    setDogrulandi(null);
  };
  const hatalar = useMemo(() => taslakHatalari(t, siteUrl), [t, siteUrl]);
  const imza = JSON.stringify(t);

  useEffect(() => {
    void panelCall<{ sayfalar: string[] }>(`${URL_}?sayfalar=1`)
      .then((r) => setSayfalar(r.sayfalar))
      .catch(() => null);
  }, []);
  useEffect(() => {
    if (konumQ.trim().length < 2) return;
    const id = setTimeout(() => {
      void panelCall<{ konumlar: { rn: string; ad: string; tur: string }[] }>(`${URL_}?konum=${encodeURIComponent(konumQ)}`)
        .then((r) => setKonumSonuc(r.konumlar))
        .catch(() => setKonumSonuc([]));
    }, 350);
    return () => clearTimeout(id);
  }, [konumQ]);

  function sablonUygula(id: string) {
    const s = SABLONLAR.find((x) => x.id === id);
    setSablon(id);
    if (!s) return;
    setT((x) => ({
      ...x,
      ad: `${s.ad} · ${new Date().toLocaleDateString("tr-TR", { month: "long", year: "numeric" })}`,
      url: `${kok}${s.yol}`,
      yol1: s.yol1,
      yol2: s.yol2,
      kelimeler: s.kelimeler.map((metin) => ({ metin, eslesme: "PHRASE" as Eslesme })),
      negatifler: s.negatifler,
      basliklar: s.basliklar,
      aciklamalar: s.aciklamalar,
    }));
    setFikirler(null);
    setDogrulandi(null);
  }
  function kelimeEkle(metinler: string[], es: Eslesme = eslesme) {
    const var_ = new Set(t.kelimeler.map((k) => `${k.metin.toLocaleLowerCase("tr")}|${k.eslesme}`));
    const yeni = metinler
      .map((m) => m.trim().toLocaleLowerCase("tr"))
      .filter((m) => m && !var_.has(`${m}|${es}`))
      .map((metin) => ({ metin, eslesme: es }));
    if (yeni.length) set("kelimeler", [...t.kelimeler, ...yeni].slice(0, SINIR.kelimeMax));
  }
  async function fikirAl() {
    setFikirMesgul(true);
    try {
      const r = await panelCall<{ fikirler: Fikir[] }>(URL_, { islem: "kelime-fikir", tohumlar: t.kelimeler.slice(0, 10).map((k) => k.metin), url: t.url });
      setFikirler(r.fikirler);
      if (!r.fikirler.length) toast("Google bu tohumlar için fikir vermedi; birkaç kelime daha ekle.");
    } catch (e) {
      toast(err(e), "err");
    } finally {
      setFikirMesgul(false);
    }
  }
  async function gonder(dogrula: boolean) {
    if (hatalar.length) return toast(hatalar[0]!, "err");
    if (!dogrula && !(await confirm({ title: "Kampanya oluşturulsun mu?", text: `“${t.ad}” DURAKLATILMIŞ olarak açılır, harcama başlamaz. Kampanyalar listesinden kontrol edip yayına aldığında günlük ${tl(t.butce)} (ayda en çok ~${tl(t.butce * 30.4)}) harcanabilir.`, ok: "Oluştur" })))
      return;
    setMesgul(dogrula ? "dogrula" : "olustur");
    try {
      const r = await panelCall<{ dogrulandi: boolean; kampanya?: string; uyarilar: string[] }>(URL_, { islem: "kampanya-olustur", taslak: t, dogrula });
      if (dogrula) {
        setDogrulandi(imza);
        toast("Google doğruladı: kampanya oluşturulmaya hazır");
      } else {
        setSonuc(r);
        toast("Kampanya oluşturuldu (duraklatılmış)");
        onOlustu();
      }
    } catch (e) {
      setDogrulandi(null);
      toast(err(e), "err");
    } finally {
      setMesgul(null);
    }
  }

  if (sonuc)
    return (
      <section className="adm-card kgs-bitti">
        <CheckCircle2 className="kgs-bitti__ikon" />
        <h2 className="adm-h2">Kampanya hazır, duraklatılmış bekliyor</h2>
        <p>
          “{t.ad}” Google Ads hesabında oluşturuldu{sonuc.kampanya ? ` (kimlik ${sonuc.kampanya})` : ""}. <b>Reklam özeti</b> sekmesindeki kampanyalar listesinde anahtarı açınca yayına girer. Google reklam metinlerini birkaç saat içinde inceler.
        </p>
        {sonuc.uyarilar.map((u) => (
          <p key={u} className="kgi-not">
            {u}
          </p>
        ))}
        <div className="kgs-bitti__dugmeler">
          <Button
            variant="primary"
            onClick={() => {
              setSonuc(null);
              setT({ ...BOS, url: `${kok}/` });
              setSablon("");
            }}
          >
            Yeni kampanya
          </Button>
          <a className="adm-link" href="https://ads.google.com/aw/campaigns" target="_blank" rel="noopener">
            Google Ads’te gör
          </a>
        </div>
      </section>
    );

  const basliklar = t.basliklar.map((b) => b.trim()).filter(Boolean);
  const aciklamalar = t.aciklamalar.map((b) => b.trim()).filter(Boolean);
  const gorunenYol = [kok.replace(/^https?:\/\//, ""), t.yol1, t.yol2].filter(Boolean).join(" › ");
  return (
    <div className="kgs">
      <div className="kgs-ana">
        {/* 1 · şablon */}
        <section className="adm-card">
          <div className="adm-card-head">
            <h2 className="adm-h2">
              <span className="kgs-no">1</span> Ne için reklam?
            </h2>
          </div>
          <div className="kgs-sablonlar">
            {SABLONLAR.map((s) => (
              <button key={s.id} type="button" className={cx("kgs-sablon", sablon === s.id && "is-on")} onClick={() => sablonUygula(s.id)}>
                <Sparkles className="adm-ico-sm" />
                <b>{s.ad}</b>
                <small>{s.ozet}</small>
              </button>
            ))}
            <button type="button" className={cx("kgs-sablon", sablon === "bos" && "is-on")} onClick={() => setSablon("bos")}>
              <Plus className="adm-ico-sm" />
              <b>Boş başla</b>
              <small>Her şeyi kendin yaz</small>
            </button>
          </div>
          <p className="adm-hint">Şablon yalnız başlangıç: aşağıdaki her alanı değiştirebilirsin.</p>
        </section>

        {/* 2 · hedef ve bütçe */}
        <section className="adm-card">
          <div className="adm-card-head">
            <h2 className="adm-h2">
              <span className="kgs-no">2</span> Kime, ne kadar?
            </h2>
          </div>
          <div className="kgs-izgara">
            <Field label="Kampanya adı">
              <Input value={t.ad} onChange={(e) => set("ad", e.target.value)} placeholder="Ör. Beyaz eşya · Aralık" />
            </Field>
            <Field label="Günlük bütçe (₺)" hint={`Ayda en çok ~${tl(t.butce * 30.4)}`}>
              <Input inputMode="numeric" value={String(t.butce || "")} onChange={(e) => set("butce", Number(e.target.value.replace(/\D/g, "")) || 0)} />
            </Field>
            <Field label="Teklif stratejisi" hint={t.teklif === "donusum" ? "Dönüşüm izleme açık olmalı; yoksa tıklama seç." : "Bütçe içinde en çok tıklamayı getirir. Yeni hesaplar için en güvenlisi."}>
              <Select value={t.teklif} onChange={(e) => set("teklif", e.target.value === "donusum" ? "donusum" : "tiklama")}>
                <option value="tiklama">En çok tıklama</option>
                <option value="donusum">En çok dönüşüm (arama, WhatsApp, satış)</option>
              </Select>
            </Field>
          </div>
          <Field label="Nerede gösterilsin?" group>
            <Chips
              items={[
                { id: "yaricap", label: "Mağaza çevresi" },
                { id: "konumlar", label: "İl / ilçe seç" },
              ]}
              value={t.hedef.tur}
              onChange={(v) => set("hedef", v === "yaricap" ? { tur: "yaricap", km: 25 } : { tur: "konumlar", konumlar: [] })}
            />
          </Field>
          {t.hedef.tur === "yaricap" ? (
            <div className="kgs-yaricap">
              <MapPin className="adm-ico-sm" />
              <span>Karatay mağazasının</span>
              <input type="range" min={3} max={80} step={1} value={t.hedef.km} onChange={(e) => set("hedef", { tur: "yaricap", km: Number(e.target.value) })} aria-label="Yarıçap (km)" />
              <b>{t.hedef.km} km</b>
              <span>çevresinde bulunanlar</span>
            </div>
          ) : (
            <div className="kgs-konum">
              <div className="kgs-etiketler">
                {t.hedef.konumlar.map((k) => (
                  <span key={k.rn} className="kgs-etiket">
                    {k.ad}
                    <button type="button" aria-label={`${k.ad} kaldır`} onClick={() => t.hedef.tur === "konumlar" && set("hedef", { tur: "konumlar", konumlar: t.hedef.konumlar.filter((x) => x.rn !== k.rn) })}>
                      <X className="adm-ico-xs" />
                    </button>
                  </span>
                ))}
              </div>
              <Input placeholder="İl ya da ilçe ara: Selçuklu, Meram, Karatay, Konya…" value={konumQ} onChange={(e) => setKonumQ(e.target.value)} />
              {konumQ.trim().length >= 2 && !!konumSonuc.length && (
                <ul className="kgs-oneri">
                  {konumSonuc.map((k) => (
                    <li key={k.rn}>
                      <button
                        type="button"
                        onClick={() => {
                          if (t.hedef.tur !== "konumlar" || t.hedef.konumlar.some((x) => x.rn === k.rn)) return;
                          set("hedef", { tur: "konumlar", konumlar: [...t.hedef.konumlar, { rn: k.rn, ad: k.ad }] });
                          setKonumQ("");
                        }}
                      >
                        <b>{k.ad}</b>
                        <small>{k.tur}</small>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <label className="kgs-satir">
            <Switch checked={t.saatler} onChange={(v) => set("saatler", v)} label="" />
            <span>
              <Clock className="adm-ico-xs" /> Yalnız mağaza açıkken göster <small>(Pzt–Cmt 09–20, Paz 11–18; telefon açılırken boşa tıklama olmasın)</small>
            </span>
          </label>
        </section>

        {/* 3 · anahtar kelimeler */}
        <section className="adm-card">
          <div className="adm-card-head">
            <h2 className="adm-h2">
              <span className="kgs-no">3</span> Anahtar kelimeler
            </h2>
            <Button size="sm" variant="ghost" icon={Lightbulb} loading={fikirMesgul} disabled={!t.kelimeler.length && !t.url} onClick={() => void fikirAl()}>
              Google’dan fikir al
            </Button>
          </div>
          <div className="kgs-kelime-ekle">
            <Input
              placeholder="Kelime yaz, Enter'a bas (virgülle birden çok)"
              value={yeniKelime}
              onChange={(e) => setYeniKelime(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                kelimeEkle(yeniKelime.split(","));
                setYeniKelime("");
              }}
            />
            <Select value={eslesme} onChange={(e) => setEslesme(e.target.value as Eslesme)} aria-label="Eşleme türü">
              <option value="PHRASE">Sıralı eşleme</option>
              <option value="EXACT">Tam eşleme</option>
              <option value="BROAD">Geniş eşleme</option>
            </Select>
          </div>
          <p className="adm-hint">Sıralı: bu ifadeyi içeren aramalar (önerilen). Tam: yalnız bu anlam. Geniş: Google benzerlerini de seçer (bütçeyi hızlı harcar).</p>
          <div className="kgs-etiketler">
            {t.kelimeler.map((k, i) => (
              <span key={`${k.metin}-${k.eslesme}`} className={`kgs-etiket is-${k.eslesme.toLowerCase()}`}>
                {k.eslesme === "EXACT" ? `[${k.metin}]` : k.eslesme === "PHRASE" ? `"${k.metin}"` : k.metin}
                <button type="button" aria-label={`${k.metin} kaldır`} onClick={() => set("kelimeler", t.kelimeler.filter((_, j) => j !== i))}>
                  <X className="adm-ico-xs" />
                </button>
              </span>
            ))}
            {!t.kelimeler.length && <span className="adm-hint">Henüz kelime yok.</span>}
          </div>
          {fikirler && (
            <div className="kgs-fikirler">
              <div className="kgs-fikirler__bas">
                <b>Google’ın fikirleri</b> <small>Türkiye, aylık ortalama arama</small>
                <button type="button" className="adm-iconbtn" aria-label="Kapat" onClick={() => setFikirler(null)}>
                  <X className="adm-ico-xs" />
                </button>
              </div>
              <ul>
                {fikirler.slice(0, 30).map((f) => {
                  const ekli = t.kelimeler.some((k) => k.metin === f.metin.toLocaleLowerCase("tr"));
                  return (
                    <li key={f.metin}>
                      <button type="button" disabled={ekli} onClick={() => kelimeEkle([f.metin])}>
                        <span>
                          <b>{f.metin}</b>
                          <small>
                            {sayi(f.aylik)}/ay · rekabet {REKABET[f.rekabet] ?? "—"}
                            {f.tbmUst ? ` · ilk sıra ${tl(f.tbmAlt, 1)}–${tl(f.tbmUst, 1)}` : ""}
                          </small>
                        </span>
                        {ekli ? <CheckCircle2 className="adm-ico-sm" /> : <Plus className="adm-ico-sm" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          <Field label="Negatif kelimeler" hint="Bu kelimeleri içeren aramalarda reklam çıkmaz. Virgülle ayır.">
            <Input value={t.negatifler.join(", ")} onChange={(e) => set("negatifler", e.target.value.split(",").map((x) => x.trimStart()))} placeholder="ücretsiz, tamir, sıfır, kiralık" />
          </Field>
        </section>

        {/* 4 · reklam metni */}
        <section className="adm-card">
          <div className="adm-card-head">
            <h2 className="adm-h2">
              <span className="kgs-no">4</span> Reklam metni
            </h2>
            <span className="adm-hint">Google başlıkları karıştırıp en iyi tutanı öne çıkarır</span>
          </div>
          <div className="kgs-izgara">
            <Field label="Açılış sayfası" className="kgs-genis">
              <Input list="kgs-sayfalar" value={t.url} onChange={(e) => set("url", e.target.value.trim())} />
              <datalist id="kgs-sayfalar">
                {sayfalar.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </Field>
            <Field label="Görünen yol 1" hint={`${t.yol1.length}/${SINIR.yolUzun}`}>
              <Input value={t.yol1} maxLength={SINIR.yolUzun} onChange={(e) => set("yol1", e.target.value.replace(/\s+/g, "-"))} />
            </Field>
            <Field label="Görünen yol 2" hint={`${t.yol2.length}/${SINIR.yolUzun}`}>
              <Input value={t.yol2} maxLength={SINIR.yolUzun} onChange={(e) => set("yol2", e.target.value.replace(/\s+/g, "-"))} />
            </Field>
          </div>
          <MetinListe baslik="Başlıklar" alt={`${SINIR.baslikMin}–${SINIR.baslikMax} adet, en çok ${SINIR.baslikUzun} karakter. 8+ başlık reklam gücünü yükseltir.`} liste={t.basliklar} max={SINIR.baslikMax} uzun={SINIR.baslikUzun} onChange={(v) => set("basliklar", v)} />
          <MetinListe baslik="Açıklamalar" alt={`${SINIR.aciklamaMin}–${SINIR.aciklamaMax} adet, en çok ${SINIR.aciklamaUzun} karakter.`} liste={t.aciklamalar} max={SINIR.aciklamaMax} uzun={SINIR.aciklamaUzun} onChange={(v) => set("aciklamalar", v)} cok />
        </section>
      </div>

      {/* yan: önizleme + özet */}
      <aside className="kgs-yan">
        <section className="adm-card kgs-onizleme">
          <small className="kgs-onizleme__et">Google’da böyle görünebilir</small>
          <div className="kgs-google">
            <p className="kgs-google__url">
              <b>Sponsorlu</b>
              <span>{gorunenYol}</span>
            </p>
            <h3>{basliklar.slice(0, 3).join(" | ") || "Başlık 1 | Başlık 2 | Başlık 3"}</h3>
            <p>{aciklamalar.slice(0, 2).join(" ") || "Açıklama metni burada görünür."}</p>
          </div>
          <div className="kgs-google is-mobil">
            <p className="kgs-google__url">
              <b>Sponsorlu</b>
              <span>{gorunenYol}</span>
            </p>
            <h3>{basliklar.slice(1, 3).join(" | ") || "Başlık 2 | Başlık 3"}</h3>
            <p>{aciklamalar[0] || "Açıklama metni"}</p>
          </div>
        </section>
        <section className="adm-card kgs-ozet">
          <h2 className="adm-h2">Özet</h2>
          <dl>
            <dt>Günlük bütçe</dt>
            <dd>{tl(t.butce)}</dd>
            <dt>Ayda en çok</dt>
            <dd>~{tl(t.butce * 30.4)}</dd>
            <dt>Hedef</dt>
            <dd>{t.hedef.tur === "yaricap" ? `Mağaza çevresi ${t.hedef.km} km` : t.hedef.konumlar.map((k) => k.ad.split(",")[0]).join(", ") || "—"}</dd>
            <dt>Saat</dt>
            <dd>{t.saatler ? "Mağaza açıkken" : "Tüm gün"}</dd>
            <dt>Kelime</dt>
            <dd>
              {t.kelimeler.length} + {t.negatifler.filter((x) => x.trim()).length} negatif
            </dd>
            <dt>Reklam</dt>
            <dd>
              {basliklar.length} başlık, {aciklamalar.length} açıklama
            </dd>
          </dl>
          {hatalar.length ? (
            <ul className="kgs-hatalar">
              {hatalar.slice(0, 5).map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          ) : dogrulandi === imza ? (
            <p className="kgs-tamam">
              <ShieldCheck className="adm-ico-sm" /> Google doğruladı
            </p>
          ) : (
            <p className="adm-hint">Önce “Doğrula”: Google kuralları kontrol eder, hiçbir şey oluşturmaz.</p>
          )}
          {yetkili ? (
            <div className="kgs-dugmeler">
              <Button icon={Search} disabled={!!hatalar.length} loading={mesgul === "dogrula"} onClick={() => void gonder(true)}>
                Doğrula
              </Button>
              <Button variant="primary" disabled={!!hatalar.length || dogrulandi !== imza} loading={mesgul === "olustur"} onClick={() => void gonder(false)}>
                Oluştur (duraklatılmış)
              </Button>
            </div>
          ) : (
            <p className="adm-hint">Kampanya oluşturmak için Google Ads yazma izni gerekir.</p>
          )}
        </section>
      </aside>
    </div>
  );
}

function MetinListe({ baslik, alt, liste, max, uzun, onChange, cok }: { baslik: string; alt: string; liste: string[]; max: number; uzun: number; onChange: (v: string[]) => void; cok?: boolean }) {
  return (
    <div className="kgs-metinler">
      <div className="kgs-metinler__bas">
        <b>{baslik}</b>
        <small>{alt}</small>
      </div>
      {liste.map((m, i) => (
        <div key={i} className="kgs-metin">
          {cok ? (
            <Textarea rows={2} value={m} invalid={m.length > uzun} onChange={(e) => onChange(liste.map((x, j) => (j === i ? e.target.value : x)))} />
          ) : (
            <Input value={m} invalid={m.length > uzun} onChange={(e) => onChange(liste.map((x, j) => (j === i ? e.target.value : x)))} />
          )}
          <span className={cx("kgs-sayac", m.length > uzun && "is-asim")}>
            {m.length}/{uzun}
          </span>
          <button type="button" className="adm-iconbtn" aria-label="Sil" onClick={() => onChange(liste.filter((_, j) => j !== i))}>
            <Trash2 className="adm-ico-xs" />
          </button>
        </div>
      ))}
      {liste.length < max && (
        <Button size="sm" variant="ghost" icon={Plus} onClick={() => onChange([...liste, ""])}>
          Ekle
        </Button>
      )}
    </div>
  );
}
