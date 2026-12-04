"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { BRAND_ASSETS } from "@/lib/branding";
import { DEFAULT_SITE_SETTINGS } from "@/lib/default-content";
import { INSTAGRAM_USERNAME, QR_SOURCES } from "@/lib/qr-links";

import styles from "./qr-poster.module.css";

export type PosterFormat = "a5" | "masa" | "sticker";

const FORMAT_INFO: Record<PosterFormat, { label: string; size: string }> = {
  a5: { label: "A5 afiş", size: "148mm 210mm" },
  masa: { label: "Masa kartı (A6)", size: "105mm 148mm" },
  sticker: { label: "Sticker (9×9 cm)", size: "90mm 90mm" },
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function download(href: string, name: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export default function QrPoster({
  svg,
  target,
  source,
  format,
}: {
  svg: string;
  target: string;
  source: string;
  format: PosterFormat;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const contact = DEFAULT_SITE_SETTINGS.contact;
  const fileBase = `ugurbey-qr-${source}`;

  function go(next: { k?: string; f?: PosterFormat }) {
    const params = new URLSearchParams({ k: next.k ?? source, f: next.f ?? format });
    router.replace(`/qr/afis?${params.toString()}`, { scroll: false });
  }

  function downloadSvg() {
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    download(url, `${fileBase}.svg`);
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  // Logolu, baskıya uygun 1600 px PNG.
  async function downloadPng() {
    setBusy(true);
    try {
      const size = 1600;
      const pad = 96;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, size, size);

      const qrUrl = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      const qr = await loadImage(qrUrl);
      URL.revokeObjectURL(qrUrl);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(qr, pad, pad, size - pad * 2, size - pad * 2);
      ctx.imageSmoothingEnabled = true;

      const box = Math.round((size - pad * 2) * 0.24);
      const x = (size - box) / 2;
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.roundRect(x, x, box, box, box * 0.22);
      ctx.fill();
      const logo = await loadImage(BRAND_ASSETS.mark);
      const inset = box * 0.16;
      ctx.drawImage(logo, x + inset, x + inset, box - inset * 2, box - inset * 2);

      download(canvas.toDataURL("image/png"), `${fileBase}.png`);
    } finally {
      setBusy(false);
    }
  }

  const qrBlock = (
    <div className={styles.qrFrame}>
      <span className={styles.corner} data-pos="tl" />
      <span className={styles.corner} data-pos="tr" />
      <span className={styles.corner} data-pos="bl" />
      <span className={styles.corner} data-pos="br" />
      <div className={styles.qr} dangerouslySetInnerHTML={{ __html: svg }} />
      <div className={styles.qrLogo}>
        <img src={BRAND_ASSETS.mark} alt="" />
      </div>
    </div>
  );

  return (
    <div className={styles.page}>
      <style>{`@page { size: ${FORMAT_INFO[format].size}; margin: 0; }`}</style>

      <aside className={styles.toolbar}>
        <div className={styles.toolHead}>
          <strong>QR afişi</strong>
          <span>Okutunca açılan sayfa: <a href={target} target="_blank" rel="noreferrer">{target.replace(/^https?:\/\//, "")}</a></span>
        </div>

        <label className={styles.field}>
          <span>Nereye konacak?</span>
          <select value={source} onChange={(e) => go({ k: e.target.value })}>
            {QR_SOURCES.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </label>

        <div className={styles.field}>
          <span>Biçim</span>
          <div className={styles.segment}>
            {(Object.keys(FORMAT_INFO) as PosterFormat[]).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={format === key}
                onClick={() => go({ f: key })}
              >
                {FORMAT_INFO[key].label}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.actions}>
          <button type="button" className={styles.printBtn} onClick={() => window.print()}>
            Yazdır / PDF kaydet
          </button>
          <button type="button" onClick={downloadPng} disabled={busy}>
            {busy ? "Hazırlanıyor…" : "QR indir (PNG)"}
          </button>
          <button type="button" onClick={downloadSvg}>QR indir (SVG)</button>
        </div>

        <p className={styles.tip}>
          Her yer için ayrı QR basarsan Google Analytics&apos;te hangisinin daha çok okutulduğunu
          görürsün (<code>qr_open</code> olayı, <code>qr_source</code> = {source}).
        </p>
      </aside>

      <div className={styles.stage}>
        <article className={styles.sheet} data-format={format}>
          {format === "sticker" ? (
            <div className={styles.stickerInner}>
              {qrBlock}
              <p className={styles.stickerText}>
                <b>Okut</b> · Yorumla · Takip et
              </p>
            </div>
          ) : (
            <>
              <header className={styles.top}>
                        <img src={BRAND_ASSETS.mark} alt="" className={styles.topMark} />
                <span>UĞURBEY SPOT</span>
              </header>

              <div className={styles.headline}>
                <h1>
                  Memnun <em>kaldınız mı?</em>
                </h1>
                <p>Kameranızı QR koda tutun, 10 saniyede destek olun.</p>
              </div>

              {qrBlock}

              <div className={styles.pills}>
                <div className={styles.pill}>
                  <GoogleMark />
                  <div>
                    <b>Google&apos;da yorumlayın</b>
                    <span className={styles.stars}>★★★★★</span>
                  </div>
                </div>
                <div className={styles.pill}>
                  <span className={styles.igMark} aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#fff" strokeWidth="2.2">
                      <rect x="3" y="3" width="18" height="18" rx="5" />
                      <circle cx="12" cy="12" r="4.2" />
                      <circle cx="17.5" cy="6.5" r="1.2" fill="#fff" stroke="none" />
                    </svg>
                  </span>
                  <div>
                    <b>Instagram&apos;da takip edin</b>
                    <span>@{INSTAGRAM_USERNAME}</span>
                  </div>
                </div>
              </div>

              <footer className={styles.bottom}>
                <span>Teşekkür ederiz!</span>
                <span>ugurbeyspot.com · {contact.phone}</span>
              </footer>
            </>
          )}
        </article>
      </div>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path fill="#4285F4" d="M21.6 12.23c0-.68-.06-1.36-.18-2.02H12v3.83h5.39a4.6 4.6 0 01-2 3.02v2.5h3.23c1.9-1.75 2.98-4.33 2.98-7.33z" />
      <path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.62-2.43l-3.23-2.5c-.9.6-2.04.95-3.39.95-2.6 0-4.81-1.76-5.6-4.12H3.07v2.59A10 10 0 0012 22z" />
      <path fill="#FBBC05" d="M6.4 13.9a6 6 0 010-3.8V7.51H3.07a10 10 0 000 8.98z" />
      <path fill="#EA4335" d="M12 5.98c1.47 0 2.79.5 3.83 1.5l2.86-2.87A9.6 9.6 0 0012 2a10 10 0 00-8.93 5.51L6.4 10.1C7.19 7.74 9.4 5.98 12 5.98z" />
    </svg>
  );
}
