"use client";
// Admin › Google Ads › kurulum rehberi (Eylül 2026 sonrası düzen: jeton/MCC yok, erişim Cloud projesinde):
// API'yi aç → OAuth istemcisi → gizli kasa → Explorer erişimi → bağlan. Her adım açılır kapanır; tamamlanan adımlar (sunucunun bildiği kadarıyla) işaretli.
import { useState } from "react";
import { CheckCircle2, ChevronDown, Copy, ExternalLink } from "./icons";
import { cx, useToast } from "./kit";
import type { AdsDurum } from "@/lib/google-ads/model";

type Adim = { id: string; baslik: string; ozet: string; sure: string; ok: boolean; icerik: React.ReactNode };

const Dis = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noopener" className="kga-r-link">
    {children} <ExternalLink className="adm-ico-xs" />
  </a>
);

function Kopya({ metin }: { metin: string }) {
  const { toast } = useToast();
  return (
    <span className="kga-kod">
      <code>{metin}</code>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard.writeText(metin);
          toast("Kopyalandı");
        }}
        aria-label="Kopyala"
      >
        <Copy className="adm-ico-xs" />
      </button>
    </span>
  );
}

export function KurulumRehberi({ d, donus }: { d: AdsDurum; donus: string }) {
  const cfg = d.yapilandirma;
  const alan = (() => {
    try {
      return new URL(donus).hostname;
    } catch {
      return "ugurbeyspot.com";
    }
  })();
  const gercek = d.bagli && !!d.hesap && !d.hata;
  const adimlar: Adim[] = [
    {
      id: "api",
      baslik: "Google Cloud'da Google Ads API'yi aç",
      ozet: "Eylül 2026'dan beri geliştirici jetonu ve yönetici (MCC) hesabı gerekmiyor; erişim Cloud projesinden verilir.",
      sure: "1 dk",
      ok: gercek,
      icerik: (
        <ol>
          <li>
            <Dis href="https://console.cloud.google.com/apis/library/googleads.googleapis.com?project=ugurbeyspot-51329">Google Ads API</Dis> sayfasını Firebase projesinin sahibi olan Google hesabıyla aç, proje <b>ugurbeyspot-51329</b> seçili olsun.
          </li>
          <li>
            <b>Etkinleştir</b>’e bas. Proje bu hâliyle <b>Test erişimi</b> alır: yalnız deneme hesaplarına bağlanabilir, gerçek reklam hesabı için 4. adım gerekir.
          </li>
          <li>Google Ads’teki <b>API Merkezi</b> formunu doldurma: o artık yalnız mobil uygulama dönüşümleri için.</li>
        </ol>
      ),
    },
    {
      id: "cloud",
      baslik: "OAuth izin ekranı ve istemci oluştur",
      ozet: "Panelin Google hesabıyla güvenli giriş yapabilmesi için.",
      sure: "10 dk",
      ok: cfg.clientId && cfg.clientSecret,
      icerik: (
        <ol>
          <li>
            <Dis href="https://console.cloud.google.com/auth/branding?project=ugurbeyspot-51329">OAuth izin ekranı (Markalama)</Dis>: kullanıcı türü <b>Harici</b>, uygulama adı <b>Uğur Bey Spot Panel</b>, destek e-postası, yetkili alan adı <b>{alan}</b>.
          </li>
          <li>
            <b>Kitle</b> bölümünde uygulamayı <b>Üretime al (Publish)</b>. Test modunda kalırsa Google bağlantıyı 7 günde bir düşürür.
          </li>
          <li>
            <Dis href="https://console.cloud.google.com/auth/clients?project=ugurbeyspot-51329">İstemciler</Dis> › <b>İstemci oluştur</b> › tür <b>Web uygulaması</b>. Yetkili yönlendirme URI’si olarak şunu ekle:
            <Kopya metin={donus} />
          </li>
          <li>Oluşturunca çıkan <b>İstemci kimliği</b> ve <b>İstemci gizli anahtarı</b>nı 3. adımdaki gibi ilet.</li>
        </ol>
      ),
    },
    {
      id: "kasa",
      baslik: "İki değeri gizli kasaya koy",
      ozet: "Bu adımı geliştiricin yapar; değerler panelde hiç görünmez.",
      sure: "geliştirici",
      ok: cfg.clientId && cfg.clientSecret,
      icerik: (
        <ol>
          <li>İstemci kimliği ve istemci gizli anahtarını geliştiricine güvenli yoldan gönder (WhatsApp’ta tek görüntülemeli mesaj ya da şifre yöneticisi; e-postaya düz yazma).</li>
          <li>
            Geliştirici bunları Firebase konsolunda App Hosting › <b>ugurbeyspot</b> › Ayarlar › Ortam değişkenlerine <code>GOOGLE_ADS_CLIENT_ID</code>, <code>GOOGLE_ADS_CLIENT_SECRET</code> adlarıyla ekler (gizli anahtarı “gizli/secret” olarak) ve siteyi yeniden yayınlar.
          </li>
          <li>Yayın bitince bu adım yeşil olur ve “Google ile bağlan” düğmesi çıkar.</li>
        </ol>
      ),
    },
    {
      id: "explorer",
      baslik: "Gerçek hesaplar için Explorer erişimine başvur",
      ozet: "Otomatik incelenir, çoğu zaman dakikalar içinde onaylanır. Günde 2.880 işlem: bu panel için fazlasıyla yeter.",
      sure: "5 dk",
      ok: gercek,
      icerik: (
        <ol>
          <li>
            <Dis href="https://console.cloud.google.com/google/ads-apis/overview?project=ugurbeyspot-51329">Google Ads API › Genel bakış</Dis> sayfasını aç.
          </li>
          <li>
            <b>Erişim düzeyini yükselt (Upgrade access level)</b> bölümünü aç; <b>Sonraki erişim düzeyi: Explorer</b> yazdığını gör ve <b>Erişim için başvur (Apply for access)</b>’a bas.
          </li>
          <li>Kısa formda kullanım amacı: “Kendi işletmemizin reklam hesabını kendi yönetim panelimizden raporlamak, kampanya durdurup başlatmak ve günlük bütçe değiştirmek.”</li>
          <li>
            Proje ücretsiz denemedeyse ya da faturalandırması askıdaysa başvuru reddedilebilir; ugurbeyspot-51329 Blaze planındaysa sorun olmaz.
          </li>
          <li>
            <b>Basic</b> düzeyi (günde 15.000 işlem) yalnız çok yoğun kullanımda gerekir; önce marka doğrulaması ister, şimdilik gerekmez.
          </li>
        </ol>
      ),
    },
    {
      id: "bagla",
      baslik: "Google ile bağlan ve reklam hesabını seç",
      ozet: "Süper Admin ya da Yönetici bir kez yapar.",
      sure: "2 dk",
      ok: d.bagli && !!d.hesap,
      icerik: (
        <ol>
          <li>
            <b>Google ile bağlan</b>’a bas, Uğur Bey Spot reklam hesabına (AW-18346973435) erişimi olan Google hesabıyla gir. “Google bu uygulamayı doğrulamadı” uyarısı çıkarsa <b>Gelişmiş › Uğur Bey Spot Panel’e git</b> de (kendi uygulaman olduğu için güvenli).
          </li>
          <li>İzinleri onayla; panele dönünce hesap listesi gelir.</li>
          <li>Uğur Bey Spot’un reklam hesabını seç. Explorer onayı gelmeden “onaylı değil” uyarısı görürsen 4. adımı bekle, sonra sayfayı yenile.</li>
        </ol>
      ),
    },
  ];
  const ilk = adimlar.findIndex((a) => !a.ok);
  const [acik, setAcik] = useState<string | null>(adimlar[ilk === -1 ? 0 : ilk]!.id);
  const biten = adimlar.filter((a) => a.ok).length;
  return (
    <div className="kga-rehber">
      <div className="kga-r-ilerleme" aria-label={`${biten}/${adimlar.length} adım tamam`}>
        <span style={{ width: `${(biten / adimlar.length) * 100}%` }} />
      </div>
      <ol className="kga-r-adimlar">
        {adimlar.map((a, i) => {
          const on = acik === a.id;
          return (
            <li key={a.id} className={cx("kga-r-adim", a.ok && "is-ok", on && "is-acik")}>
              <button type="button" className="kga-r-bas" aria-expanded={on} onClick={() => setAcik(on ? null : a.id)}>
                <span className="kga-r-no">{a.ok ? <CheckCircle2 className="adm-ico" /> : <span>{i + 1}</span>}</span>
                <span className="kga-r-metin">
                  <b>{a.baslik}</b>
                  <small>{a.ozet}</small>
                </span>
                <em className="kga-r-sure">{a.sure}</em>
                <ChevronDown className="adm-ico-sm kga-r-ok" />
              </button>
              {on && <div className="kga-r-icerik">{a.icerik}</div>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
