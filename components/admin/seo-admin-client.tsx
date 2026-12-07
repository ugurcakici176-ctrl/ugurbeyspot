"use client";

import { type FormEvent, useEffect, useMemo, useState } from "react";

import { KeywordsField } from "@/components/admin/admin-form-utils";
import {
  Callout,
  DISCARD_CONFIRM,
  EditorCard,
  EditorLoading,
  FieldGrid,
  FieldHint,
  ImagePreview,
  LabelWithCounter,
  LengthMeter,
  NarrowBox,
  SaveBar,
  SectionedEditor,
  SerpCaption,
  SerpPreview,
  ToggleRow,
  useUnsavedChangesGuard,
  type SectionNavItem,
} from "@/components/admin/editor-kit";
import {
  EmptyState,
  PageHeader,
  useConfirm,
  useToast,
} from "@/components/admin/ui";
import { DEFAULT_SITE_SETTINGS } from "@/lib/default-content";
import { getSiteSettings, saveSiteSettings } from "@/lib/site-content";
import { SITE_URL } from "@/lib/site-url";
import type { SeoConfig, SiteSettings } from "@/lib/types";
import { deepClone } from "@/lib/utils";

type SeoKey =
  | "defaultSeo"
  | "homepageSeo"
  | "aboutSeo"
  | "productsSeo"
  | "contactSeo";

const PAGES: readonly {
  key: SeoKey;
  label: string;
  path: string;
  icon: string;
  description: string;
}[] = [
  {
    key: "homepageSeo",
    label: "Ana sayfa",
    path: "/",
    icon: "home",
    description: "Marka araması ve “Konya ikinci el” aramalarında görünen ana sonuç.",
  },
  {
    key: "productsSeo",
    label: "Ürünler",
    path: "/urunler",
    icon: "package",
    description: "Ürün kataloğu sayfası.",
  },
  {
    key: "aboutSeo",
    label: "Hakkımızda",
    path: "/hakkimizda",
    icon: "store",
    description: "Mağaza hikâyesi ve güven sayfası.",
  },
  {
    key: "contactSeo",
    label: "İletişim",
    path: "/iletisim",
    icon: "phone",
    description: "Adres, telefon ve yol tarifi sayfası.",
  },
  {
    key: "defaultSeo",
    label: "Varsayılan",
    path: "/",
    icon: "settings",
    description: "Kendi SEO ayarı olmayan sayfalarda kullanılır.",
  },
];

const TITLE_MIN = 30;
const TITLE_MAX = 60;
const DESCRIPTION_MIN = 70;
const DESCRIPTION_MAX = 160;

function serialize(settings: SiteSettings): string {
  return JSON.stringify(settings.seo);
}

function scoreOf(seo: SeoConfig): number {
  const title = seo.title.trim().length;
  const description = seo.description.trim().length;
  let score = 0;
  if (title >= TITLE_MIN && title <= TITLE_MAX) score += 1;
  if (description >= DESCRIPTION_MIN && description <= DESCRIPTION_MAX) score += 1;
  return score;
}

export default function SeoAdminClient() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [settings, setSettings] = useState<SiteSettings>(() =>
    deepClone(DEFAULT_SITE_SETTINGS),
  );
  const [savedSnapshot, setSavedSnapshot] = useState(() =>
    serialize(DEFAULT_SITE_SETTINGS),
  );
  const [savedSeo, setSavedSeo] = useState(() =>
    deepClone(DEFAULT_SITE_SETTINGS.seo),
  );
  const [active, setActive] = useState<SeoKey>("homepageSeo");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;

    getSiteSettings()
      .then((data) => {
        if (!alive) return;
        setSettings(data);
        setSavedSnapshot(serialize(data));
        setSavedSeo(deepClone(data.seo));
      })
      .catch((reason: unknown) => {
        console.error("SEO settings load error:", reason);
        if (alive) {
          setLoadError(
            "SEO ayarları yüklenemedi. Mevcut ayarların üzerine yazılmaması için kaydetme kapatıldı; sayfayı yenileyip tekrar dene.",
          );
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, []);

  const dirty = !loading && !loadError && serialize(settings) !== savedSnapshot;
  useUnsavedChangesGuard(dirty, confirm);

  const navItems = useMemo<SectionNavItem<SeoKey>[]>(
    () =>
      PAGES.map((page) => ({
        value: page.key,
        label: page.label,
        description: page.key === "defaultSeo" ? "Yedek ayar" : page.path,
        icon: page.icon,
        badge: `${scoreOf(settings.seo[page.key])}/2`,
        dirty:
          JSON.stringify(settings.seo[page.key]) !==
          JSON.stringify(savedSeo[page.key]),
      })),
    [settings.seo, savedSeo],
  );

  function updateSeo<K extends keyof SeoConfig>(
    key: SeoKey,
    field: K,
    value: SeoConfig[K],
  ) {
    setSettings((current) => ({
      ...current,
      seo: {
        ...current.seo,
        [key]: {
          ...current.seo[key],
          [field]: value,
        },
      },
    }));
  }

  async function handleDiscard() {
    if (!(await confirm(DISCARD_CONFIRM))) return;
    setSettings((current) => ({ ...current, seo: deepClone(savedSeo) }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || loadError || saving) return;
    setSaving(true);

    try {
      await saveSiteSettings(settings);
      setSavedSnapshot(serialize(settings));
      setSavedSeo(deepClone(settings.seo));
      toast.success("SEO ayarları kaydedildi");
    } catch (reason: unknown) {
      toast.error(
        "SEO ayarları kaydedilemedi",
        reason instanceof Error ? reason.message : undefined,
      );
    } finally {
      setSaving(false);
    }
  }

  const page = PAGES.find((item) => item.key === active) ?? PAGES[0];
  const seo = settings.seo[active];
  const fullUrl = `${SITE_URL}${page.path === "/" ? "" : page.path}`;
  const siteName = settings.branding.siteName || "Uğur Bey Spot";

  return (
    <>
      {dialog}
      <PageHeader
        eyebrow="İÇERİK"
        title="SEO ayarları"
        description="Google’da sayfaların nasıl görüneceğini düzenle: başlık, açıklama ve anahtar kelimeler. Önizleme sen yazdıkça güncellenir."
      />

      {loading ? (
        <EditorLoading label="SEO ayarları yükleniyor" />
      ) : loadError ? (
        <EmptyState
          tone="error"
          icon="alert-circle"
          title="SEO ayarları açılamadı"
          description={loadError}
          action={
            <button
              type="button"
              className="admin-secondary-button"
              onClick={() => window.location.reload()}
            >
              Sayfayı yenile
            </button>
          }
        />
      ) : (
        <form className="admin-editor" onSubmit={handleSubmit}>
          <SectionedEditor
            title="Sayfalar"
            items={navItems}
            value={active}
            onChange={setActive}
          >
            <EditorCard
              title="Google önizlemesi"
              description={page.description}
            >
              <SerpPreview
                siteName={siteName}
                url={fullUrl}
                title={seo.title}
                description={seo.description}
              />
              <SerpCaption>
                <span>Yaklaşık görünüm; Google metni kısaltabilir ya da değiştirebilir.</span>
                <span>{scoreOf(seo)}/2 uzunluk uygun</span>
              </SerpCaption>
            </EditorCard>

            <EditorCard
              title="Başlık ve açıklama"
              description="Başlık 30–60, açıklama 70–160 karakter arasında olursa arama sonucunda kesilmeden görünür."
            >
              <label className="admin-field">
                <LabelWithCounter
                  label="SEO başlığı"
                  value={seo.title}
                  min={TITLE_MIN}
                  max={TITLE_MAX}
                />
                <input
                  value={seo.title}
                  placeholder="Örn. Konya İkinci El Eşya Alım Satım | Uğur Bey Spot"
                  onChange={(event) => updateSeo(active, "title", event.target.value)}
                />
                <LengthMeter value={seo.title} min={TITLE_MIN} max={TITLE_MAX} />
                <FieldHint>
                  En önemli kelimeyi başa yaz. Marka adını sona ekleyebilirsin.
                </FieldHint>
              </label>

              <label className="admin-field">
                <LabelWithCounter
                  label="Meta açıklaması"
                  value={seo.description}
                  min={DESCRIPTION_MIN}
                  max={DESCRIPTION_MAX}
                />
                <textarea
                  rows={4}
                  value={seo.description}
                  placeholder="Sayfada ne bulunduğunu bir iki cümleyle anlat; ziyaretçiyi tıklamaya davet et."
                  onChange={(event) =>
                    updateSeo(active, "description", event.target.value)
                  }
                />
                <LengthMeter
                  value={seo.description}
                  min={DESCRIPTION_MIN}
                  max={DESCRIPTION_MAX}
                />
              </label>

              <label className="admin-field">
                <span>Anahtar kelimeler</span>
                <KeywordsField
                  key={active}
                  value={seo.keywords}
                  placeholder="konya ikinci el, spot eşya, ikinci el beyaz eşya"
                  onKeywordsChange={(keywords) =>
                    updateSeo(active, "keywords", keywords)
                  }
                />
                <FieldHint>
                  Virgülle ayır. Google sıralamada kullanmaz ama site içi
                  aramalar ve diğer motorlar için faydalıdır.
                </FieldHint>
              </label>
            </EditorCard>

            <EditorCard
              title="Gelişmiş"
              description="Çoğu durumda boş bırakılabilir."
            >
              <FieldGrid>
                <label className="admin-field">
                  <span>Kanonik adres</span>
                  <input
                    type="url"
                    inputMode="url"
                    value={seo.canonicalUrl ?? ""}
                    placeholder={fullUrl}
                    onChange={(event) =>
                      updateSeo(active, "canonicalUrl", event.target.value)
                    }
                  />
                  <FieldHint>Boşsa sayfanın kendi adresi kullanılır.</FieldHint>
                </label>
                <label className="admin-field">
                  <span>Paylaşım görseli (OG) adresi</span>
                  <input
                    type="url"
                    inputMode="url"
                    value={seo.ogImageUrl ?? ""}
                    placeholder="https://… (1200×630 önerilir)"
                    onChange={(event) =>
                      updateSeo(active, "ogImageUrl", event.target.value)
                    }
                  />
                  <FieldHint>
                    WhatsApp, Facebook gibi yerlerde bağlantı paylaşılınca görünür.
                  </FieldHint>
                </label>
              </FieldGrid>
              {seo.ogImageUrl?.trim() && (
                <NarrowBox>
                  <ImagePreview url={seo.ogImageUrl} ratio="wide" />
                </NarrowBox>
              )}
              <ToggleRow
                label="Arama motorlarından gizle (noindex)"
                description="Açarsan bu sayfa Google sonuçlarında çıkmaz. Yalnızca bilerek kullan."
                checked={Boolean(seo.noIndex)}
                onChange={(checked) => updateSeo(active, "noIndex", checked)}
              />
              {seo.noIndex && (
                <Callout tone="warn">
                  Bu sayfa arama motorlarından gizlenecek. Kaydedersen
                  Google’daki sıralamasını kaybedebilir.
                </Callout>
              )}
            </EditorCard>
          </SectionedEditor>

          <SaveBar
            dirty={dirty}
            saving={saving}
            disabled={Boolean(loadError)}
            saveLabel="SEO’yu kaydet"
            onDiscard={() => void handleDiscard()}
          />
        </form>
      )}
    </>
  );
}
