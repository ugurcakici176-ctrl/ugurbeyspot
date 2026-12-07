"use client";
// Google Ads paneli sekmelerinin ortak biçimleyicileri ve küçük parçaları
import { ArrowDownRight, ArrowUpRight } from "./icons";
import { cx } from "./kit";

export const URL_ = "/api/admin/google-ads";
export const tl = (n: number, k = 0) => `${n.toLocaleString("tr-TR", { maximumFractionDigits: k, minimumFractionDigits: k })} ₺`;
export const sayi = (n: number) => Math.round(n).toLocaleString("tr-TR");
export const ondalik = (n: number, k = 1) => n.toLocaleString("tr-TR", { maximumFractionDigits: k });
export const yuzde = (n: number, k = 1) => `%${(n * 100).toLocaleString("tr-TR", { maximumFractionDigits: k })}`;
export const err = (e: unknown) => (e instanceof Error ? e.message : String(e));
export const sure = (sn: number) => (sn >= 60 ? `${Math.floor(sn / 60)} dk ${Math.round(sn % 60)} sn` : `${Math.round(sn)} sn`);
export const kisaGun = (s: string) => new Date(s).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });

/** önceki döneme göre değişim rozeti; ters = düşmesi iyi (maliyet gibi) */
export function Degisim({ simdi, once, ters }: { simdi: number; once: number; ters?: boolean }) {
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

export type KutuVeri = { ad: string; deger: string; simdi?: number; once?: number; ters?: boolean; icon: React.ComponentType<{ className?: string }>; renk: string; alt?: string };
export function Kutular({ kutular }: { kutular: KutuVeri[] }) {
  return (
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
            {k.simdi != null && k.once != null ? <Degisim simdi={k.simdi} once={k.once} ters={k.ters} /> : k.alt ? <span className="kga-delta is-notr">{k.alt}</span> : null}
          </div>
        );
      })}
    </div>
  );
}

/** yatay çubuklu sıralı liste (kanallar, şehirler, konumlar…) */
export function CubukListe({ satirlar, bos = "Bu aralıkta veri yok." }: { satirlar: { ad: React.ReactNode; deger: number; etiket: string; alt?: string; anahtar?: string }[]; bos?: string }) {
  const top = Math.max(1, ...satirlar.map((s) => s.deger));
  if (!satirlar.length) return <p className="adm-hint">{bos}</p>;
  return (
    <ol className="kgi-cubuklar">
      {satirlar.map((s, i) => (
        <li key={s.anahtar ?? i}>
          <span className="kgi-cubuklar__ad">
            <b>{s.ad}</b>
            {s.alt && <small>{s.alt}</small>}
          </span>
          <span className="kgi-cubuklar__deger">{s.etiket}</span>
          <span className="kgi-cubuklar__iz" aria-hidden>
            <span style={{ width: `${(s.deger / top) * 100}%` }} />
          </span>
        </li>
      ))}
    </ol>
  );
}

/** basit çizgi + alan grafiği (bir ya da iki seri) */
export function CizgiGrafik({ noktalar, seriler, etiket }: { noktalar: { x: string; [k: string]: number | string }[]; seriler: { anahtar: string; ad: string; renk: string; bicim: (n: number) => string }[]; etiket?: (x: string) => string }) {
  const W = 720;
  const H = 200;
  const pad = { l: 8, r: 8, t: 12, b: 24 };
  const n = noktalar.length;
  const x = (i: number) => pad.l + (n <= 1 ? (W - pad.l - pad.r) / 2 : (i * (W - pad.l - pad.r)) / (n - 1));
  if (!n) return <p className="adm-hint">Bu aralıkta veri yok.</p>;
  return (
    <div className="kgi-cizgi">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={seriler.map((s) => s.ad).join(", ")}>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={pad.l} x2={W - pad.r} y1={pad.t + (H - pad.t - pad.b) * f} y2={pad.t + (H - pad.t - pad.b) * f} className="kga-izgara" />
        ))}
        {seriler.map((s, si) => {
          const max = Math.max(1, ...noktalar.map((p) => Number(p[s.anahtar]) || 0));
          const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
          const d = noktalar.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(Number(p[s.anahtar]) || 0).toFixed(1)}`).join(" ");
          return (
            <g key={s.anahtar}>
              {si === 0 && <path d={`${d} L${x(n - 1).toFixed(1)},${H - pad.b} L${x(0).toFixed(1)},${H - pad.b} Z`} fill={s.renk} opacity={0.12} />}
              <path d={d} fill="none" stroke={s.renk} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </g>
          );
        })}
        {noktalar.map((p, i) =>
          i % Math.max(1, Math.ceil(n / 7)) === 0 ? (
            <text key={p.x} x={x(i)} y={H - 6} className="kga-eksen" textAnchor="middle">
              {etiket ? etiket(p.x) : p.x}
            </text>
          ) : null,
        )}
      </svg>
      <div className="kga-lejant">
        {seriler.map((s) => (
          <span key={s.anahtar}>
            <i style={{ background: s.renk }} /> {s.ad}
          </span>
        ))}
      </div>
    </div>
  );
}
