"use client";
// Admin › Google Ads › "Derinlemesine": dönüşüm izleme, gösterim payı, saat × gün ısı haritası, anahtar kelimeler (kalite
// puanı + durdur/aç), arama terimleri (tek tıkla negatif), reklamlar (güç + onay), reklam grupları, konumlar.
// Her değişiklik gerçek hesabı etkiler: onay ister. Bağlı değilken ÖRNEK veri, işlemler kapalı.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Ban, CheckCircle2, Flame, MapPin, Target, Zap } from "./icons";
import { Button, Chips, RowSkeleton, Switch, cx, panelCall, useConfirm, useToast } from "./kit";
import { ctr, dbm, tbm } from "@/lib/google-ads/model";
import { GUC_AD, GUNLER, KALITE_AD, ONAY_AD, type Detay, type KelimeDetay, type TerimDetay } from "@/lib/google-ads/ileri-model";
import { CubukListe, URL_, err, ondalik, sayi, tl, yuzde } from "./ortak";

const ESLESME: Record<string, string> = { EXACT: "Tam", PHRASE: "Sıralı", BROAD: "Geniş" };

export function Derinlemesine({ aralik, canWrite, isSuper }: { aralik: number; canWrite: boolean; isSuper: boolean }) {
  const [d, setD] = useState<Detay | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const yukle = useCallback(async () => {
    setHata(null);
    try {
      const r = await panelCall<{ detay: Detay | null; hata?: string }>(`${URL_}?detay=${aralik}`);
      setD(r.detay);
      if (!r.detay) setHata(r.hata ?? "Ayrıntılı rapor alınamadı.");
    } catch (e) {
      setHata(err(e));
    }
  }, [aralik]);
  useEffect(() => {
    // yükleme bir sonraki turda başlar (effect içinde eşzamanlı setState olmasın)
    const t = setTimeout(() => void yukle(), 0);
    return () => clearTimeout(t);
  }, [yukle]);
  if (hata) return <div className="kga-demo kga-uyari">{hata}</div>;
  if (!d) return <RowSkeleton n={8} />;
  const yaz = canWrite && !d.demo;
  return (
    <>
      {d.demo && (
        <div className="kga-demo" role="note">
          <b>Örnek veri</b> Hesap bağlanınca gerçek ayrıntılar gelir.
        </div>
      )}
      {!!d.eksik.length && (
        <details className="kgi-eksik">
          <summary>
            <AlertTriangle className="adm-ico-xs" /> {d.eksik.length} alt rapor alınamadı (diğerleri aşağıda)
          </summary>
          <ul>
            {d.eksik.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </details>
      )}
      {!d.demo && <Donusumler d={d} yetkili={isSuper} yenile={yukle} />}
      <div className="kga-iki">
        <IsiHaritasi d={d} />
        <Paylar d={d} />
      </div>
      <Kelimeler d={d} yaz={yaz} yenile={yukle} />
      <Terimler d={d} yaz={yaz} yenile={yukle} />
      <Reklamlar d={d} />
      <div className="kga-iki">
        <section className="adm-card">
          <div className="adm-card-head">
            <h2 className="adm-h2">Reklam grupları</h2>
            <span className="adm-hint">Harcamaya göre</span>
          </div>
          <CubukListe
            satirlar={d.gruplar.slice(0, 12).map((g) => ({
              anahtar: g.id,
              ad: g.ad,
              alt: `${g.kampanya} · ${sayi(g.tiklama)} tık · ${ondalik(g.donusum)} dön.${g.durum !== "ENABLED" ? " · duraklatılmış" : ""}`,
              deger: g.harcama,
              etiket: tl(g.harcama),
            }))}
          />
        </section>
        <section className="adm-card">
          <div className="adm-card-head">
            <h2 className="adm-h2">
              <MapPin className="adm-ico-sm" /> Konumlar
            </h2>
            <span className="adm-hint">Tıklamaya göre ilçe/şehir</span>
          </div>
          <CubukListe
            satirlar={d.konumlar.slice(0, 12).map((k) => ({ anahtar: k.ad, ad: k.ad, alt: `${tl(k.harcama)} · ${ondalik(k.donusum)} dön.`, deger: k.tiklama, etiket: `${sayi(k.tiklama)} tık` }))}
          />
        </section>
      </div>
    </>
  );
}

// ───────────── dönüşüm izleme ─────────────
// Site etiketleri App Hosting ortam değişkenlerinden gelir (lib/analytics.ts); burada hesaptaki işlemlerle eşleştirilir.
// "Eksikleri oluştur" yalnız Google Ads'te işlem açar ve eklenecek ortam değişkenlerini gösterir; siteyi değiştirmez.
function Donusumler({ d, yetkili, yenile }: { d: Detay; yetkili: boolean; yenile: () => void }) {
  const { confirm } = useConfirm();
  const { toast } = useToast();
  const [mesgul, setMesgul] = useState(false);
  const [sonuc, setSonuc] = useState<{ aw: string; etiketler: Record<string, string> } | null>(null);
  const hesapEtiket = new Map(d.donusumler.filter((x) => x.sendTo).map((x) => [x.sendTo!.split("/")[1] ?? "", x]));
  const satirlar = d.site.donusumler.map((s) => ({ s, islem: s.etiket ? hesapEtiket.get(s.etiket) : undefined }));
  const eksik = satirlar.filter((x) => !x.s.etiket || x.s.ortak);
  const eslesmeyen = satirlar.filter((x) => x.s.etiket && !x.s.ortak && !x.islem);
  const kurulu = !!d.site.aw && !eksik.length && !eslesmeyen.length;
  async function kur() {
    if (
      !(await confirm({
        title: "Eksik dönüşüm işlemleri oluşturulsun mu?",
        text: `Google Ads hesabında ${eksik.map((x) => `“Uğur Bey Spot · ${x.s.ad}”`).join(", ")} işlemleri açılır (zaten varsa dokunulmaz). Site kendiliğinden değişmez: çıkan etiketleri App Hosting ortam değişkenlerine ekleyip yeniden yayınlamak gerekir. Harcama değişmez.`,
        ok: "Oluştur",
      }))
    )
      return;
    setMesgul(true);
    try {
      const r = await panelCall<{ olusturulan: string[]; aw: string; etiketler: Record<string, string> }>(URL_, { islem: "donusum-kur" });
      setSonuc({ aw: r.aw, etiketler: r.etiketler });
      toast(r.olusturulan.length ? `${r.olusturulan.length} dönüşüm işlemi oluşturuldu` : "Dönüşüm işlemleri zaten vardı; etiketler aşağıda");
      yenile();
    } catch (e) {
      toast(err(e), "err");
    } finally {
      setMesgul(false);
    }
  }
  return (
    <section className={cx("adm-card kgi-donusum", kurulu ? "is-ok" : "is-eksik")}>
      <span className="kgi-donusum__ikon">{kurulu ? <CheckCircle2 className="adm-ico" /> : <Target className="adm-ico" />}</span>
      <div className="kgi-donusum__metin">
        <h2 className="adm-h2">{kurulu ? "Dönüşüm izleme açık" : "Dönüşüm izlemede eksik var"}</h2>
        <p>
          {kurulu
            ? "Sitenin gönderdiği her dönüşüm (arama, WhatsApp, formlar) hesaptaki bir işlemle eşleşiyor. Google bu veriyle teklifleri daha akıllı verir."
            : !d.site.aw
              ? "Sitede Google Ads etiketi (NEXT_PUBLIC_GOOGLE_ADS_ID) tanımlı değil; reklamdan gelen arama ve formlar sayılmıyor."
              : "Bazı site olaylarının etiketi yok ya da etiket bu hesapta bulunamadı. Aşağıdaki listeye bak."}
        </p>
        <ul className="kgi-donusum__liste">
          {satirlar.map(({ s, islem }) => (
            <li key={s.olay}>
              <b>{s.ad}</b>
              <small>
                {!s.etiket
                  ? `etiket yok · ${s.env}`
                  : s.ortak
                    ? "hızlı teklif etiketiyle gidiyor"
                    : islem
                      ? `${islem.ad} · bu aralıkta ${ondalik(islem.sayi)}`
                      : "etiket bu hesapta bulunamadı"}
              </small>
            </li>
          ))}
        </ul>
        {!!d.donusumler.length && (
          <details className="kgi-eksik" style={{ marginTop: 10 }}>
            <summary>Hesaptaki tüm dönüşüm işlemleri ({d.donusumler.length})</summary>
            <ul>
              {d.donusumler.map((x) => (
                <li key={x.id}>
                  {x.ad} · {x.durum === "ENABLED" ? "açık" : x.durum.toLowerCase()} · bu aralıkta {ondalik(x.sayi)}
                </li>
              ))}
            </ul>
          </details>
        )}
        {sonuc && (
          <div className="kgi-not">
            App Hosting › Ortam değişkenlerine ekle, sonra siteyi yeniden yayınla:
            <ul>
              {!d.site.aw && (
                <li>
                  <code>NEXT_PUBLIC_GOOGLE_ADS_ID={sonuc.aw}</code>
                </li>
              )}
              {Object.entries(sonuc.etiketler).map(([k, v]) => (
                <li key={k}>
                  <code>
                    {k}={v}
                  </code>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {!!eksik.length && yetkili && (
        <Button variant="primary" icon={Zap} loading={mesgul} onClick={() => void kur()}>
          Eksikleri oluştur
        </Button>
      )}
    </section>
  );
}

// ───────────── ısı haritası ─────────────
function IsiHaritasi({ d }: { d: Detay }) {
  const [olcu, setOlcu] = useState<"tiklama" | "harcama" | "donusum">("tiklama");
  const hucre = useMemo(() => {
    const m = new Map(d.isi.map((h) => [`${h.gun}:${h.saat}`, h]));
    return (g: number, s: number) => m.get(`${g}:${s}`);
  }, [d.isi]);
  const max = Math.max(0.0001, ...d.isi.map((h) => h[olcu]));
  const enIyi = [...d.isi].sort((a, b) => b[olcu] - a[olcu]).slice(0, 3);
  const bicim = (v: number) => (olcu === "harcama" ? tl(v) : olcu === "donusum" ? ondalik(v) : sayi(v));
  return (
    <section className="adm-card kgi-isi">
      <div className="adm-card-head">
        <h2 className="adm-h2">
          <Flame className="adm-ico-sm" /> Saat × gün
        </h2>
        <Chips
          items={[
            { id: "tiklama", label: "Tıklama" },
            { id: "harcama", label: "Harcama" },
            { id: "donusum", label: "Dönüşüm" },
          ]}
          value={olcu}
          onChange={setOlcu}
        />
      </div>
      {!d.isi.length ? (
        <p className="adm-hint">Bu aralıkta veri yok.</p>
      ) : (
        <>
          <div className="kgi-isi__izgara" role="table" aria-label="Saate ve güne göre reklam yoğunluğu">
            <span />
            {Array.from({ length: 24 }, (_, s) => (
              <span key={s} className="kgi-isi__saat">
                {s % 3 === 0 ? s : ""}
              </span>
            ))}
            {GUNLER.map((g, gi) => (
              <div key={g} className="kgi-isi__satir" role="row">
                <span className="kgi-isi__gun">{g}</span>
                {Array.from({ length: 24 }, (_, s) => {
                  const h = hucre(gi, s);
                  const v = h ? h[olcu] : 0;
                  return <span key={s} className="kgi-isi__hucre" style={{ "--y": v / max } as React.CSSProperties} title={`${g} ${String(s).padStart(2, "0")}:00 · ${bicim(v)}`} />;
                })}
              </div>
            ))}
          </div>
          <p className="adm-hint">
            En yoğun: {enIyi.map((h) => `${GUNLER[h.gun]} ${String(h.saat).padStart(2, "0")}:00 (${bicim(h[olcu])})`).join(" · ")}
          </p>
        </>
      )}
    </section>
  );
}

// ───────────── gösterim payı ─────────────
function Paylar({ d }: { d: Detay }) {
  return (
    <section className="adm-card kgi-pay">
      <div className="adm-card-head">
        <h2 className="adm-h2">Gösterim payı</h2>
        <span className="adm-hint">Gösterilebileceğin aramaların ne kadarında çıktın</span>
      </div>
      {!d.paylar.length ? (
        <p className="adm-hint">Yayındaki arama kampanyası yok.</p>
      ) : (
        <ul>
          {d.paylar.map((p) => {
            const pay = p.pay ?? 0;
            const bk = p.butceKayip ?? 0;
            const sk = p.siraKayip ?? 0;
            return (
              <li key={p.id}>
                <div className="kgi-pay__bas">
                  <b>{p.kampanya}</b>
                  <em>{p.pay == null ? "—" : yuzde(pay, 0)}</em>
                </div>
                <div className="kgi-pay__cubuk" aria-hidden>
                  <span className="is-pay" style={{ width: `${pay * 100}%` }} />
                  <span className="is-butce" style={{ width: `${bk * 100}%` }} />
                  <span className="is-sira" style={{ width: `${sk * 100}%` }} />
                </div>
                <small>
                  Üstte çıkma {p.ustPay == null ? "—" : yuzde(p.ustPay, 0)} · bütçe yüzünden kaçan <b className="is-butce">{yuzde(bk, 0)}</b> · sıralama yüzünden kaçan <b className="is-sira">{yuzde(sk, 0)}</b>
                </small>
                {bk > 0.2 && <p className="kgi-not">Bütçe yetmiyor: aramaların %{Math.round(bk * 100)}’inde bütçe bittiği için çıkmadın.</p>}
                {sk > 0.3 && <p className="kgi-not">Sıralama düşük: kalite puanını (reklam metni + açılış sayfası) ya da teklifi artır.</p>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// ───────────── anahtar kelimeler ─────────────
function KalitePuani({ k }: { k: KelimeDetay }) {
  if (k.kalite == null) return <span className="kgi-kp is-yok">—</span>;
  const ton = k.kalite >= 7 ? "iyi" : k.kalite >= 5 ? "orta" : "kotu";
  return (
    <span className={`kgi-kp is-${ton}`} title={`Beklenen tıklama oranı: ${KALITE_AD[k.beklenenTo] ?? "—"}\nReklam alaka düzeyi: ${KALITE_AD[k.reklamAlaka] ?? "—"}\nAçılış sayfası deneyimi: ${KALITE_AD[k.sayfaDeneyimi] ?? "—"}`}>
      {k.kalite}
      <small>/10</small>
    </span>
  );
}

function Kelimeler({ d, yaz, yenile }: { d: Detay; yaz: boolean; yenile: () => void }) {
  const { confirm } = useConfirm();
  const { toast } = useToast();
  const [mesgul, setMesgul] = useState<string | null>(null);
  const [suz, setSuz] = useState<"hepsi" | "dusuk" | "bosa">("hepsi");
  const liste = d.kelimeler.filter((k) => (suz === "dusuk" ? k.kalite != null && k.kalite < 5 : suz === "bosa" ? k.donusum === 0 && k.tiklama >= 10 : true));
  async function degis(k: KelimeDetay, ac: boolean) {
    if (!(await confirm({ title: ac ? `“${k.metin}” açılsın mı?` : `“${k.metin}” durdurulsun mu?`, text: ac ? "Bu kelimeyle reklam yeniden gösterilir." : "Bu kelime için reklam gösterilmez, harcama durur.", ok: ac ? "Aç" : "Durdur", danger: !ac }))) return;
    setMesgul(k.rn);
    try {
      await panelCall(URL_, { islem: "kelime-durum", rn: k.rn, durum: ac ? "ENABLED" : "PAUSED" });
      toast(ac ? "Kelime açıldı" : "Kelime durduruldu");
      yenile();
    } catch (e) {
      toast(err(e), "err");
    } finally {
      setMesgul(null);
    }
  }
  return (
    <section className="adm-card">
      <div className="adm-card-head">
        <h2 className="adm-h2">Anahtar kelimeler</h2>
        <Chips
          items={[
            { id: "hepsi", label: "Tümü", count: d.kelimeler.length },
            { id: "dusuk", label: "Kalitesi düşük", count: d.kelimeler.filter((k) => k.kalite != null && k.kalite < 5).length },
            { id: "bosa", label: "Satışsız harcayan", count: d.kelimeler.filter((k) => k.donusum === 0 && k.tiklama >= 10).length },
          ]}
          value={suz}
          onChange={setSuz}
        />
      </div>
      <div className="adm-table-wrap">
        <table className="adm-table kgi-tablo">
          <thead>
            <tr>
              <th>Kelime</th>
              <th>Kalite</th>
              <th style={{ textAlign: "right" }}>Harcama</th>
              <th style={{ textAlign: "right" }}>Tıklama</th>
              <th style={{ textAlign: "right" }}>TO</th>
              <th style={{ textAlign: "right" }}>Ort. TBM</th>
              <th style={{ textAlign: "right" }}>Dönüşüm</th>
              <th>Durum</th>
            </tr>
          </thead>
          <tbody>
            {liste.slice(0, 60).map((k, i) => (
              <tr key={k.rn || i} className={cx(k.durum !== "ENABLED" && "kga-pasif")}>
                <td data-label="Kelime">
                  <div className="kga-kamp-ad">
                    <b>{k.metin}</b>
                    <small>
                      {ESLESME[k.eslesme] ?? k.eslesme} eşleme · {k.grup}
                    </small>
                  </div>
                </td>
                <td data-label="Kalite">
                  <KalitePuani k={k} />
                </td>
                <td data-label="Harcama" style={{ textAlign: "right" }}>
                  <b>{tl(k.harcama)}</b>
                </td>
                <td data-label="Tıklama" style={{ textAlign: "right" }}>{sayi(k.tiklama)}</td>
                <td data-label="TO" style={{ textAlign: "right" }}>{yuzde(ctr(k), 2)}</td>
                <td data-label="Ort. TBM" style={{ textAlign: "right" }}>{k.tiklama ? tl(tbm(k), 2) : "—"}</td>
                <td data-label="Dönüşüm" style={{ textAlign: "right" }}>{k.donusum ? `${ondalik(k.donusum)} · ${tl(dbm(k))}` : <span className="kgi-sifir">0</span>}</td>
                <td data-label="Durum">
                  <Switch checked={k.durum === "ENABLED"} disabled={!yaz || !k.rn || mesgul === k.rn} onChange={(on) => void degis(k, on)} label={k.durum === "ENABLED" ? "Açık" : "Durdu"} />
                </td>
              </tr>
            ))}
            {!liste.length && (
              <tr>
                <td colSpan={8} className="adm-hint">
                  Bu süzgeçte kelime yok.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ───────────── arama terimleri ─────────────
function Terimler({ d, yaz, yenile }: { d: Detay; yaz: boolean; yenile: () => void }) {
  const { confirm } = useConfirm();
  const { toast } = useToast();
  const [eklenen, setEklenen] = useState<Set<string>>(new Set());
  const [suz, setSuz] = useState<"bosa" | "donusen" | "hepsi">("bosa");
  const bosa = (t: TerimDetay) => t.donusum === 0 && t.harcama > 0;
  const liste = d.terimler.filter((t) => (suz === "bosa" ? bosa(t) : suz === "donusen" ? t.donusum > 0 : true)).sort((a, b) => b.harcama - a.harcama);
  const bosaToplam = d.terimler.filter(bosa).reduce((t, x) => t + x.harcama, 0);
  async function negatif(t: TerimDetay) {
    if (!(await confirm({ title: `“${t.metin}” negatif kelime olsun mu?`, text: `“${t.kampanya}” kampanyasında bu ifadeyi içeren aramalarda reklam artık çıkmaz (sıralı eşleme). Bu aralıkta ${tl(t.harcama)} harcatmış, ${ondalik(t.donusum)} dönüşüm.`, ok: "Negatif ekle", danger: true })))
      return;
    try {
      await panelCall(URL_, { islem: "negatif", kampanya: t.kampanyaId, metin: t.metin, eslesme: "PHRASE" });
      setEklenen((s) => new Set(s).add(`${t.kampanyaId}|${t.metin}`));
      toast("Negatif kelime eklendi");
      yenile();
    } catch (e) {
      toast(err(e), "err");
    }
  }
  return (
    <section className="adm-card">
      <div className="adm-card-head">
        <h2 className="adm-h2">
          <Ban className="adm-ico-sm" /> Arama terimleri
        </h2>
        <Chips
          items={[
            { id: "bosa", label: "Boşa harcayan", count: d.terimler.filter(bosa).length },
            { id: "donusen", label: "Dönüşen", count: d.terimler.filter((t) => t.donusum > 0).length },
            { id: "hepsi", label: "Tümü", count: d.terimler.length },
          ]}
          value={suz}
          onChange={setSuz}
        />
      </div>
      {suz === "bosa" && bosaToplam > 0 && (
        <p className="kgi-not">
          Satış/arama getirmeyen aramalara bu aralıkta <b>{tl(bosaToplam)}</b> gitti. İşle ilgisiz olanları negatif yap (ör. “tamir”, “ücretsiz”, “sıfır”).
        </p>
      )}
      <ol className="kga-kelime-liste kgi-terimler">
        {liste.slice(0, 40).map((t, i) => {
          const ekli = t.durum === "EXCLUDED" || t.durum === "ADDED_EXCLUDED" || eklenen.has(`${t.kampanyaId}|${t.metin}`);
          return (
            <li key={`${t.metin}-${i}`} className={cx(bosa(t) && t.tiklama >= 5 && "is-bosa")}>
              <span className="kga-kelime">
                <b>{t.metin}</b>
                <small>
                  {t.kampanya} · {t.grup}
                  {t.durum === "ADDED" && " · anahtar kelime olarak var"}
                </small>
              </span>
              <span className="kga-kelime-sayi">
                <b>{tl(t.harcama)}</b>
                <small>
                  {sayi(t.tiklama)} tık · {t.donusum ? `${ondalik(t.donusum)} dön.` : <em>0 dönüşüm</em>}
                </small>
              </span>
              {yaz &&
                (ekli ? (
                  <span className="kgi-rozet is-gri">Negatif</span>
                ) : (
                  <Button size="sm" variant="ghost" icon={Ban} onClick={() => void negatif(t)}>
                    Negatif
                  </Button>
                ))}
            </li>
          );
        })}
        {!liste.length && <p className="adm-hint">Bu süzgeçte arama terimi yok.</p>}
      </ol>
    </section>
  );
}

// ───────────── reklamlar ─────────────
function Reklamlar({ d }: { d: Detay }) {
  if (!d.reklamlar.length) return null;
  return (
    <section className="adm-card">
      <div className="adm-card-head">
        <h2 className="adm-h2">Reklamlar</h2>
        <span className="adm-hint">Reklam gücü “Zayıf” ise başlık sayısını 10+ yap, kelimeleri başlıklara koy</span>
      </div>
      <div className="kgi-reklamlar">
        {d.reklamlar.slice(0, 12).map((r) => (
          <article key={r.id} className={cx("kgi-reklam", r.durum !== "ENABLED" && "kga-pasif")}>
            <header>
              <span className={`kgi-rozet is-guc-${r.guc.toLowerCase()}`}>Güç: {GUC_AD[r.guc] ?? r.guc}</span>
              <span className={cx("kgi-rozet", r.onay === "DISAPPROVED" ? "is-kirmizi" : r.onay.startsWith("APPROVED") ? "is-yesil" : "is-gri")}>{ONAY_AD[r.onay] ?? r.onay}</span>
            </header>
            <p className="kgi-reklam__url">Sponsorlu · {r.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}</p>
            <h3>{r.basliklar.slice(0, 3).join(" | ")}</h3>
            <p>{r.aciklamalar.slice(0, 2).join(" ")}</p>
            <footer>
              <span>{r.grup}</span>
              <span>
                {sayi(r.gosterim)} gösterim · {sayi(r.tiklama)} tık · {yuzde(ctr(r), 2)}
              </span>
            </footer>
            <details>
              <summary>
                {r.basliklar.length} başlık, {r.aciklamalar.length} açıklama
              </summary>
              <ul>
                {r.basliklar.map((b) => (
                  <li key={b}>{b}</li>
                ))}
                {r.aciklamalar.map((b) => (
                  <li key={b} className="is-aciklama">
                    {b}
                  </li>
                ))}
              </ul>
            </details>
          </article>
        ))}
      </div>
    </section>
  );
}
