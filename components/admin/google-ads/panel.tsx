"use client";
// Admin › Google Ads: kurulum → bağlantı → hesap seçimi → rapor (özet, grafik, öneriler, kampanyalar, kelimeler, terimler, cihazlar).
// Kampanya durumu ve bütçe değişikliği gerçek reklam harcamasını etkiler: her biri onay ister. Bağlı değilken ÖRNEK veri.
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, ExternalLink, Link2, Lightbulb, LogOut, Monitor, MousePointerClick, RefreshCw, Smartphone, Tablet, Target, TrendingUp, Wallet, Eye, Percent, Coins, BadgePercent } from "./icons";
import { useAdminSession } from "@/hooks/use-admin-session";

import { Button, Empty, FeedbackProvider, Input, PageHead, RowSkeleton, Switch, Tabs, cx, panelCall, useConfirm, useToast } from "./kit";
import { ctr, dbm, oneriler, roas, tbm, type AdsDurum, type Kampanya, type Kelime, type Metrik, type Rapor } from "@/lib/google-ads/model";
import { KurulumRehberi } from "./rehber";
import { Derinlemesine } from "./ileri-panel";
import { KampanyaSihirbazi } from "./sihirbaz";
import { AnalitikSekmesi, AramaSekmesi } from "./google-panel";
import "./google-ads.css";

const URL_ = "/api/admin/google-ads";
const tl = (n: number, k = 0) => `${n.toLocaleString("tr-TR", { maximumFractionDigits: k, minimumFractionDigits: k })} ₺`;
const sayi = (n: number) => Math.round(n).toLocaleString("tr-TR");
const yuzde = (n: number) => `%${(n * 100).toLocaleString("tr-TR", { maximumFractionDigits: 2 })}`;
const err = (e: unknown) => (e instanceof Error ? e.message : String(e));
const ARALIK = [7, 14, 30, 90] as const;
const ESLESME: Record<string, string> = { EXACT: "Tam", PHRASE: "Sıralı", BROAD: "Geniş" };
const KAMP_TUR: Record<string, string> = { SEARCH: "Arama", PERFORMANCE_MAX: "Performance Max", DISPLAY: "Görüntülü", SHOPPING: "Alışveriş", VIDEO: "Video", LOCAL: "Yerel", SMART: "Akıllı" };

type Yanit = { durum: AdsDurum; rapor: Rapor | null; raporHata?: string | null; donus: string };
type Sekme = "ozet" | "detay" | "yeni" | "ga" | "sc";
const SEKMELER: { id: Sekme; label: string }[] = [
  { id: "ozet", label: "Reklam özeti" },
  { id: "detay", label: "Derinlemesine" },
  { id: "yeni", label: "Yeni kampanya" },
  { id: "ga", label: "Analytics" },
  { id: "sc", label: "Search Console" },
];

/** Admin › Google Ads sayfası: rol super_admin/admin → bağlar ve değiştirir; editor → yalnız raporları görür */
export default function GoogleAdsAdminClient() {
  const { session } = useAdminSession();
  const rol = session?.admin.role;
  return (
    <div className="kga-kok">
      <FeedbackProvider>{session ? <GoogleAdsSection canWrite={rol === "super_admin" || rol === "admin"} /> : <RowSkeleton n={8} />}</FeedbackProvider>
    </div>
  );
}

function GoogleAdsSection({ canWrite }: { canWrite: boolean }) {
  // bağlantıyı ve hesap ayarlarını super_admin/admin yapar; sunucu da aynı kuralı uygular (lib/server/admin-guard.ts)
  const isSuper = canWrite;
  const { toast } = useToast();
  const [aralik, setAralik] = useState<number>(30);
  const [v, setV] = useState<Yanit | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);

  const yukle = useCallback(
    async (hesaplar = false) => {
      setYukleniyor(true);
      setHata(null);
      try {
        setV(await panelCall<Yanit>(`${URL_}?rapor=${aralik}${hesaplar ? "&hesaplar=1" : ""}`));
      } catch (e) {
        setHata(err(e));
      } finally {
        setYukleniyor(false);
      }
    },
    [aralik],
  );
  useEffect(() => {
    // yükleme bir sonraki turda başlar (effect içinde eşzamanlı setState olmasın)
    const t = setTimeout(() => void yukle(), 0);
    return () => clearTimeout(t);
  }, [yukle]);
  // OAuth dönüşü: ?bagli=1 / ?hata=…
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (q.get("bagli")) toast("Google hesabı bağlandı. Şimdi reklam hesabını seç.");
    if (q.get("hata")) toast(q.get("hata")!, "err");
    if (q.has("bagli") || q.has("hata")) history.replaceState(null, "", location.pathname);
  }, [toast]);

  // sekme adreste (?sekme=sc) tutulur: yenileyince/paylaşınca aynı sekme açılır
  // bu bileşen yalnız istemcide (oturum açılınca) çizilir; adres doğrudan okunabilir
  const [sekme, setSekmeHam] = useState<Sekme>(() => {
    const s = typeof window === "undefined" ? null : (new URLSearchParams(window.location.search).get("sekme") as Sekme | null);
    return s && SEKMELER.some((x) => x.id === s) ? s : "ozet";
  });
  const [tazele, setTazele] = useState(0);
  const setSekme = (s: Sekme) => {
    setSekmeHam(s);
    const u = new URL(location.href);
    if (s === "ozet") u.searchParams.delete("sekme");
    else u.searchParams.set("sekme", s);
    history.replaceState(null, "", u);
  };

  const d = v?.durum;
  const yapili = !!d && d.yapilandirma.clientId && d.yapilandirma.clientSecret;
  const adsHazir = !!d && yapili && d.bagli && !!d.hesap && !d.hata;
  const siteUrl = v?.donus ? v.donus.replace(/\/api\/admin\/google-ads\/donus$/, "") : "";
  return (
    <div className="kga">
      <PageHead
        title="Google Ads"
        sub={d?.hesap ? `${d.hesap.ad} · ${d.hesap.id.replace(/(\d{3})(\d{3})(\d{4})/, "$1-$2-$3")}` : "Reklam harcaması, kampanyalar, anahtar kelimeler ve akıllı öneriler tek ekranda"}
        action={
          <div className="kga-ust">
            <div className="kga-seg" role="radiogroup" aria-label="Tarih aralığı">
              {ARALIK.map((a) => (
                <button key={a} type="button" role="radio" aria-checked={aralik === a} className={cx(aralik === a && "is-on")} onClick={() => setAralik(a)}>
                  {a} gün
                </button>
              ))}
            </div>
            <Button
              size="sm"
              icon={RefreshCw}
              loading={yukleniyor}
              onClick={() => {
                setTazele((x) => x + 1);
                void yukle();
              }}
            >
              Yenile
            </Button>
          </div>
        }
      />
      <Tabs items={SEKMELER} value={sekme} onChange={setSekme} />
      {sekme === "detay" && (adsHazir || !d?.bagli ? <Derinlemesine key={`${aralik}-${tazele}`} aralik={aralik} canWrite={canWrite} isSuper={isSuper} /> : <AdsBekle />)}
      {sekme === "yeni" && (adsHazir ? <KampanyaSihirbazi siteUrl={siteUrl} yetkili={isSuper} onOlustu={() => void yukle()} /> : <AdsBekle />)}
      {sekme === "ga" && <AnalitikSekmesi key={`${aralik}-${tazele}`} aralik={aralik} yetkili={isSuper} />}
      {sekme === "sc" && <AramaSekmesi key={`${aralik}-${tazele}`} aralik={aralik} adsTerimler={v?.rapor && !v.rapor.demo ? v.rapor.terimler : []} yetkili={isSuper} />}
      {sekme === "ozet" && hata && <Empty title="Google Ads verisi alınamadı" text={hata} />}
      {sekme === "ozet" && !v && !hata && <RowSkeleton n={8} />}
      {sekme === "ozet" && v && d && (
        <>
          {!yapili && <Kurulum d={d} donus={v.donus} />}
          {yapili && !d.bagli && <Baglan isSuper={isSuper} />}
          {yapili && d.bagli && !d.hesap && <HesapSec d={d} isSuper={isSuper} onSecildi={() => void yukle()} onListe={() => void yukle(true)} />}
          {(d.hata || v.raporHata) && (
            <div className="kga-demo kga-uyari" role="alert">
              <b>Google Ads</b> {d.hata || v.raporHata}
              {isSuper && d.bagli ? " Gerekirse aşağıdan bağlantıyı kesip yeniden bağlan." : ""}
            </div>
          )}
          {v.rapor && <RaporGorunumu r={v.rapor} canWrite={canWrite && !v.rapor.demo} yenile={() => void yukle()} />}
          {d.bagli && isSuper && <BaglantiAlt d={d} onDegisti={() => void yukle(true)} />}
        </>
      )}
    </div>
  );
}

function AdsBekle() {
  return <Empty title="Önce Google Ads hesabını bağla" text="Bu sekme bağlı ve seçili bir reklam hesabıyla çalışır. “Reklam özeti” sekmesinden bağlantıyı kur." />;
}

// ───────────────────────── kurulum / bağlantı ─────────────────────────
function Kurulum({ d, donus }: { d: AdsDurum; donus: string }) {
  return (
    <section className="adm-card kga-kurulum">
      <div className="kga-kurulum-bas">
        <span className="kga-logo" aria-hidden>
          <Target className="adm-ico" />
        </span>
        <div>
          <h2>Google Ads bağlantısı adım adım</h2>
          <p>Her adıma tıklayınca ne yapacağın açılır. Bitene kadar aşağıda örnek verilerle ekranın nasıl görüneceğini görebilirsin.</p>
        </div>
      </div>
      <KurulumRehberi d={d} donus={donus} />
    </section>
  );
}

function Baglan({ isSuper }: { isSuper: boolean }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <section className="adm-card kga-baglan">
      <span className="kga-logo" aria-hidden>
        <Link2 className="adm-ico" />
      </span>
      <div>
        <h2>Google Ads hesabını bağla</h2>
        <p>Reklam hesabına erişimi olan Google hesabıyla giriş yap. Yalnız okuma ve kampanya yönetimi izni istenir; şifren buraya gelmez.</p>
      </div>
      {isSuper ? (
        <Button
          variant="primary"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const r = await panelCall<{ url: string }>(URL_, { islem: "baglan-url" });
              location.href = r.url;
            } catch (e) {
              toast(err(e), "err");
              setBusy(false);
            }
          }}
        >
          Google ile bağlan
        </Button>
      ) : (
        <span className="adm-hint">Bağlantıyı Süper Admin ya da Yönetici rolündeki bir hesap kurar.</span>
      )}
    </section>
  );
}

function HesapSec({ d, isSuper, onSecildi, onListe }: { d: AdsDurum; isSuper: boolean; onSecildi: () => void; onListe: () => void }) {
  const { toast } = useToast();
  const [elle, setElle] = useState("");
  const [mcc, setMcc] = useState("");
  const sec = async (id: string, ad: string, para: string, login: string | null) => {
    try {
      await panelCall(URL_, { islem: "hesap-sec", id, ad, para, mcc: login });
      toast("Reklam hesabı seçildi");
      onSecildi();
    } catch (e) {
      toast(err(e), "err");
    }
  };
  return (
    <section className="adm-card kga-hesaplar">
      <div className="adm-card-head">
        <h2 className="adm-h2">Reklam hesabını seç</h2>
        <Button size="sm" variant="ghost" icon={RefreshCw} onClick={onListe}>
          Hesapları getir
        </Button>
      </div>
      {d.eposta && <p className="adm-hint">Bağlı Google hesabı: {d.eposta}</p>}
      <div className="kga-hesap-liste">
        {(d.hesaplar ?? []).map((h) => (
          <button key={h.id} type="button" disabled={!isSuper || h.yonetici} className="kga-hesap" onClick={() => void sec(h.id, h.ad, h.para, h.mcc ?? null)}>
            <b>{h.ad}</b>
            <small>
              {h.id.replace(/(\d{3})(\d{3})(\d{4})/, "$1-$2-$3")} · {h.para}
              {h.yonetici ? " · yönetici hesap" : h.mcc ? ` · ${h.mcc.replace(/(\d{3})(\d{3})(\d{4})/, "$1-$2-$3")} altında` : ""}
            </small>
          </button>
        ))}
        {!d.hesaplar?.length && <p className="adm-hint">Liste boşsa “Hesapları getir”e bas ya da müşteri kimliğini elle yaz.</p>}
      </div>
      {isSuper && (
        <div className="kga-elle">
          <Input placeholder="Müşteri kimliği (123-456-7890)" value={elle} onChange={(e) => setElle(e.target.value)} />
          <Input placeholder="Yönetici (MCC) kimliği, varsa" value={mcc} onChange={(e) => setMcc(e.target.value)} />
          <Button variant="primary" disabled={elle.replace(/\D/g, "").length !== 10} onClick={() => void sec(elle, "Reklam hesabı", "TRY", mcc || null)}>
            Bu hesabı kullan
          </Button>
        </div>
      )}
    </section>
  );
}

function BaglantiAlt({ d, onDegisti }: { d: AdsDurum; onDegisti: () => void }) {
  const { confirm } = useConfirm();
  const { toast } = useToast();
  return (
    <div className="kga-alt">
      <span>
        Bağlı: <b>{d.eposta ?? "Google hesabı"}</b>
        {d.hesap ? ` · ${d.hesap.ad}` : ""}
      </span>
      <a href="https://ads.google.com/aw/overview" target="_blank" rel="noopener" className="adm-link">
        Google Ads’te aç <ExternalLink className="adm-ico-xs" />
      </a>
      <button
        type="button"
        className="kga-kes"
        onClick={async () => {
          if (!(await confirm({ title: "Google Ads bağlantısı kesilsin mi?", text: "Panel reklam verisini göremez; kampanyalar etkilenmez, yayında kalır.", danger: true, ok: "Bağlantıyı kes" }))) return;
          try {
            await panelCall(URL_, { islem: "baglanti-kes" });
            toast("Bağlantı kesildi");
            onDegisti();
          } catch (e) {
            toast(err(e), "err");
          }
        }}
      >
        <LogOut className="adm-ico-xs" /> Bağlantıyı kes
      </button>
    </div>
  );
}

// ───────────────────────── rapor ─────────────────────────
function Degisim({ simdi, once, ters }: { simdi: number; once: number; ters?: boolean }) {
  if (!once) return <span className="kga-delta is-notr">yeni</span>;
  const f = (simdi - once) / once;
  const iyi = ters ? f < 0 : f > 0;
  const I = f >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cx("kga-delta", Math.abs(f) < 0.005 ? "is-notr" : iyi ? "is-iyi" : "is-kotu")}>
      <I className="adm-ico-xs" />%{Math.abs(f * 100).toLocaleString("tr-TR", { maximumFractionDigits: 1 })}
    </span>
  );
}

function RaporGorunumu({ r, canWrite, yenile }: { r: Rapor; canWrite: boolean; yenile: () => void }) {
  const o = r.ozet;
  const p = r.onceki;
  const kutular: { ad: string; deger: string; simdi: number; once: number; ters?: boolean; icon: typeof Wallet; renk: string }[] = [
    { ad: "Harcama", deger: tl(o.harcama), simdi: o.harcama, once: p.harcama, ters: true, icon: Wallet, renk: "#e5484d" },
    { ad: "Tıklama", deger: sayi(o.tiklama), simdi: o.tiklama, once: p.tiklama, icon: MousePointerClick, renk: "#3b82f6" },
    { ad: "Gösterim", deger: sayi(o.gosterim), simdi: o.gosterim, once: p.gosterim, icon: Eye, renk: "#8b5cf6" },
    { ad: "Tıklama oranı", deger: yuzde(ctr(o)), simdi: ctr(o), once: ctr(p), icon: Percent, renk: "#0ea5e9" },
    { ad: "Ort. tıklama maliyeti", deger: tl(tbm(o), 2), simdi: tbm(o), once: tbm(p), ters: true, icon: Coins, renk: "#f59e0b" },
    { ad: "Dönüşüm", deger: o.donusum.toLocaleString("tr-TR", { maximumFractionDigits: 1 }), simdi: o.donusum, once: p.donusum, icon: Target, renk: "#1f9d61" },
    { ad: "Dönüşüm maliyeti", deger: o.donusum ? tl(dbm(o)) : "—", simdi: dbm(o), once: dbm(p), ters: true, icon: BadgePercent, renk: "#e08a12" },
    { ad: "Reklam getirisi (ROAS)", deger: o.harcama ? `${roas(o).toLocaleString("tr-TR", { maximumFractionDigits: 1 })}x` : "—", simdi: roas(o), once: roas(p), icon: TrendingUp, renk: "#10b981" },
  ];
  const oner = useMemo(() => oneriler(r), [r]);
  return (
    <>
      {r.demo && (
        <div className="kga-demo" role="note">
          <b>Örnek veri</b> Hesap bağlanana kadar ekranın nasıl çalıştığını göstermek için uydurma rakamlar. Gerçek reklam verisi değildir.
        </div>
      )}
      <div className="kga-kutular">
        {kutular.map((k, i) => {
          const I = k.icon;
          return (
            <div key={k.ad} className="kga-kutu" style={{ "--k": k.renk, "--i": i } as React.CSSProperties}>
              <span className="kga-kutu__ikon">
                <I className="adm-ico-sm" />
              </span>
              <small>{k.ad}</small>
              <b>{k.deger}</b>
              <Degisim simdi={k.simdi} once={k.once} ters={k.ters} />
            </div>
          );
        })}
      </div>

      <div className="kga-iki">
        <section className="adm-card kga-grafik-kart">
          <div className="adm-card-head">
            <h2 className="adm-h2">Günlük harcama ve tıklama</h2>
            <span className="kga-lejant">
              <i className="is-harcama" /> Harcama <i className="is-tiklama" /> Tıklama
            </span>
          </div>
          <Grafik gunler={r.gunluk} />
        </section>
        <section className="adm-card kga-oneriler">
          <div className="adm-card-head">
            <h2 className="adm-h2">
              <Lightbulb className="adm-ico-sm" /> Akıllı öneriler
            </h2>
          </div>
          <ul>
            {oner.map((x, i) => (
              <li key={i} className={`is-${x.ton}`}>
                <b>{x.baslik}</b>
                <p>{x.metin}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <Kampanyalar r={r} canWrite={canWrite} yenile={yenile} />

      <div className="kga-iki">
        <KelimeTablosu baslik="Anahtar kelimeler" satirlar={r.kelimeler} eslesme />
        <KelimeTablosu baslik="Arama terimleri" alt="İnsanların gerçekte ne yazdığı" satirlar={r.terimler} />
      </div>
      <Cihazlar r={r} />
    </>
  );
}

function Grafik({ gunler }: { gunler: Rapor["gunluk"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 720;
  const H = 220;
  const pad = { l: 8, r: 8, t: 14, b: 26 };
  const maxH = Math.max(1, ...gunler.map((g) => g.harcama));
  const maxT = Math.max(1, ...gunler.map((g) => g.tiklama));
  const bw = (W - pad.l - pad.r) / Math.max(1, gunler.length);
  const x = (i: number) => pad.l + i * bw + bw / 2;
  const yH = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / maxH);
  const yT = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / maxT);
  const cizgi = gunler.map((g, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${yT(g.tiklama).toFixed(1)}`).join(" ");
  const alan = `${cizgi} L${x(gunler.length - 1).toFixed(1)},${H - pad.b} L${x(0).toFixed(1)},${H - pad.b} Z`;
  const h = hover != null ? gunler[hover] : null;
  const etiket = (s: string) => new Date(s).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
  return (
    <div className="kga-grafik" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Günlük harcama ve tıklama grafiği">
        <defs>
          <linearGradient id="kga-alan" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#3b82f6" stopOpacity=".28" />
            <stop offset="1" stopColor="#3b82f6" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={pad.l} x2={W - pad.r} y1={pad.t + (H - pad.t - pad.b) * f} y2={pad.t + (H - pad.t - pad.b) * f} className="kga-izgara" />
        ))}
        {gunler.map((g, i) => (
          <rect key={g.gun} x={x(i) - bw * 0.32} width={bw * 0.64} y={yH(g.harcama)} height={Math.max(0, H - pad.b - yH(g.harcama))} rx={Math.min(4, bw * 0.2)} className={cx("kga-cubuk", hover === i && "is-on")} />
        ))}
        <path d={alan} fill="url(#kga-alan)" />
        <path d={cizgi} className="kga-cizgi" />
        {h && hover != null && <circle cx={x(hover)} cy={yT(h.tiklama)} r={4.5} className="kga-nokta" />}
        {gunler.map((g, i) => (
          <rect key={`h${g.gun}`} x={pad.l + i * bw} width={bw} y={0} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
        {gunler.map((g, i) =>
          i % Math.ceil(gunler.length / 7) === 0 ? (
            <text key={`t${g.gun}`} x={x(i)} y={H - 8} className="kga-eksen" textAnchor="middle">
              {etiket(g.gun)}
            </text>
          ) : null,
        )}
      </svg>
      {h && hover != null && (
        <div className="kga-ipucu" style={{ left: `${(x(hover) / W) * 100}%` }}>
          <b>{new Date(h.gun).toLocaleDateString("tr-TR", { weekday: "short", day: "numeric", month: "long" })}</b>
          <span>
            <i className="is-harcama" /> {tl(h.harcama)}
          </span>
          <span>
            <i className="is-tiklama" /> {sayi(h.tiklama)} tıklama
          </span>
          <span>{h.donusum.toLocaleString("tr-TR", { maximumFractionDigits: 1 })} dönüşüm</span>
        </div>
      )}
    </div>
  );
}

function Kampanyalar({ r, canWrite, yenile }: { r: Rapor; canWrite: boolean; yenile: () => void }) {
  const { confirm } = useConfirm();
  const { toast } = useToast();
  const [butceTaslak, setButceTaslak] = useState<Record<string, string>>({});
  const [mesgul, setMesgul] = useState<string | null>(null);
  const top = Math.max(1, ...r.kampanyalar.map((k) => k.harcama));
  async function durumDegis(k: Kampanya, ac: boolean) {
    if (!(await confirm({ title: ac ? `“${k.ad}” yayına alınsın mı?` : `“${k.ad}” duraklatılsın mı?`, text: ac ? `Reklamlar yeniden gösterilir ve günlük ${k.butce ? tl(k.butce) : "bütçe"} kadar harcama başlar.` : "Reklamlar gösterilmez, harcama durur. İstediğinde tekrar açabilirsin.", ok: ac ? "Yayına al" : "Duraklat", danger: !ac })))
      return;
    setMesgul(k.id);
    try {
      await panelCall(URL_, { islem: "kampanya-durum", id: k.id, durum: ac ? "ENABLED" : "PAUSED" });
      toast(ac ? "Kampanya yayında" : "Kampanya duraklatıldı");
      yenile();
    } catch (e) {
      toast(err(e), "err");
    } finally {
      setMesgul(null);
    }
  }
  async function butceKaydet(k: Kampanya) {
    const t = Number((butceTaslak[k.id] ?? "").replace(/\./g, "").replace(",", "."));
    if (!k.butceKaynak || !(t > 0)) return;
    if (!(await confirm({ title: "Günlük bütçe değişsin mi?", text: `“${k.ad}”: ${k.butce ? tl(k.butce) : "—"} → ${tl(t)} / gün. Aylık harcama yaklaşık ${tl(t * 30.4)} olabilir.${k.butcePaylasimli ? " Bu bütçe ortak: aynı bütçeyi kullanan diğer kampanyalar da etkilenir." : ""}`, ok: "Bütçeyi değiştir" }))) return;
    setMesgul(k.id);
    try {
      await panelCall(URL_, { islem: "butce", kaynak: k.butceKaynak, tutar: t });
      toast("Bütçe güncellendi");
      setButceTaslak((b) => ({ ...b, [k.id]: "" }));
      yenile();
    } catch (e) {
      toast(err(e), "err");
    } finally {
      setMesgul(null);
    }
  }
  return (
    <section className="adm-card kga-kampanyalar">
      <div className="adm-card-head">
        <h2 className="adm-h2">Kampanyalar</h2>
        <span className="adm-hint">{r.demo ? "Örnek veride değişiklik kapalı" : "Durum ve bütçe değişiklikleri onay ister"}</span>
      </div>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr>
              <th>Kampanya</th>
              <th>Durum</th>
              <th style={{ textAlign: "right" }}>Günlük bütçe</th>
              <th style={{ textAlign: "right" }}>Harcama</th>
              <th style={{ textAlign: "right" }}>Tıklama</th>
              <th style={{ textAlign: "right" }}>TO</th>
              <th style={{ textAlign: "right" }}>Dönüşüm</th>
              <th style={{ textAlign: "right" }}>Dön. maliyeti</th>
            </tr>
          </thead>
          <tbody>
            {r.kampanyalar.map((k) => (
              <tr key={k.id} className={cx(k.durum !== "ENABLED" && "kga-pasif")}>
                <td data-label="Kampanya">
                  <div className="kga-kamp-ad">
                    <b>{k.ad}</b>
                    <small>
                      {KAMP_TUR[k.tur] ?? k.tur}
                      {k.butceKisitli && <em className="kga-rozet is-turuncu">Bütçe kısıtlı</em>}
                      {k.butcePaylasimli && <em className="kga-rozet">Ortak bütçe</em>}
                    </small>
                    <span className="kga-pay" style={{ width: `${(k.harcama / top) * 100}%` }} aria-hidden />
                  </div>
                </td>
                <td data-label="Durum">
                  <Switch checked={k.durum === "ENABLED"} disabled={!canWrite || mesgul === k.id} onChange={(on) => void durumDegis(k, on)} label={k.durum === "ENABLED" ? "Yayında" : "Duraklatıldı"} />
                </td>
                <td data-label="Günlük bütçe" style={{ textAlign: "right" }}>
                  {canWrite && k.butceKaynak ? (
                    <span className="kga-butce">
                      <Input inputMode="decimal" value={butceTaslak[k.id] ?? ""} placeholder={k.butce != null ? sayi(k.butce) : "—"} onChange={(e) => setButceTaslak((b) => ({ ...b, [k.id]: e.target.value }))} onKeyDown={(e) => e.key === "Enter" && void butceKaydet(k)} aria-label={`${k.ad} günlük bütçe`} />
                      {butceTaslak[k.id] ? (
                        <Button size="sm" variant="primary" loading={mesgul === k.id} onClick={() => void butceKaydet(k)}>
                          Kaydet
                        </Button>
                      ) : (
                        <span className="kga-tl">₺</span>
                      )}
                    </span>
                  ) : k.butce != null ? (
                    tl(k.butce)
                  ) : (
                    "—"
                  )}
                </td>
                <td data-label="Harcama" style={{ textAlign: "right" }}>
                  <b>{tl(k.harcama)}</b>
                </td>
                <td data-label="Tıklama" style={{ textAlign: "right" }}>{sayi(k.tiklama)}</td>
                <td data-label="TO" style={{ textAlign: "right" }}>{yuzde(ctr(k))}</td>
                <td data-label="Dönüşüm" style={{ textAlign: "right" }}>{k.donusum.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}</td>
                <td data-label="Dön. maliyeti" style={{ textAlign: "right" }}>{k.donusum ? tl(dbm(k)) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function KelimeTablosu({ baslik, alt, satirlar, eslesme }: { baslik: string; alt?: string; satirlar: Kelime[]; eslesme?: boolean }) {
  return (
    <section className="adm-card kga-kelimeler">
      <div className="adm-card-head">
        <h2 className="adm-h2">{baslik}</h2>
        {alt && <span className="adm-hint">{alt}</span>}
      </div>
      {!satirlar.length ? (
        <p className="adm-hint">Bu aralıkta veri yok.</p>
      ) : (
        <ol className="kga-kelime-liste">
          {satirlar.slice(0, 12).map((k, i) => (
            <li key={`${k.metin}-${i}`} className={cx(!k.donusum && k.tiklama >= 8 && "is-bosa")}>
              <span className="kga-kelime">
                <b>{k.metin}</b>
                <small>
                  {eslesme && k.eslesme ? `${ESLESME[k.eslesme] ?? k.eslesme} eşleme · ` : ""}
                  {k.kampanya}
                </small>
              </span>
              <span className="kga-kelime-sayi">
                <b>{tl(k.harcama)}</b>
                <small>
                  {sayi(k.tiklama)} tık · {k.donusum ? `${k.donusum.toLocaleString("tr-TR", { maximumFractionDigits: 1 })} dön.` : <em>0 dönüşüm</em>}
                </small>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Cihazlar({ r }: { r: Rapor }) {
  const top = Math.max(1, r.cihazlar.reduce((t, c) => t + c.tiklama, 0));
  const AD: Record<string, [string, typeof Smartphone]> = { MOBILE: ["Telefon", Smartphone], DESKTOP: ["Bilgisayar", Monitor], TABLET: ["Tablet", Tablet] };
  return (
    <section className="adm-card kga-cihazlar">
      <div className="adm-card-head">
        <h2 className="adm-h2">Cihazlar</h2>
        <span className="adm-hint">Tıklamaların dağılımı</span>
      </div>
      <div className="kga-cihaz-izgara">
        {r.cihazlar
          .filter((c) => AD[c.cihaz])
          .map((c: { cihaz: string } & Metrik) => {
            const [ad, I] = AD[c.cihaz]!;
            const pay = c.tiklama / top;
            return (
              <div key={c.cihaz} className="kga-cihaz">
                <I className="adm-ico" />
                <span className="kga-cihaz-txt">
                  <b>{ad}</b>
                  <small>
                    {sayi(c.tiklama)} tık · {tl(c.harcama)} · {c.donusum.toLocaleString("tr-TR", { maximumFractionDigits: 1 })} dön.
                  </small>
                  <span className="kga-cubuk-yatay">
                    <span style={{ width: `${pay * 100}%` }} />
                  </span>
                </span>
                <em>%{Math.round(pay * 100)}</em>
              </div>
            );
          })}
      </div>
    </section>
  );
}
