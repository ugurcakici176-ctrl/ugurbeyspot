"use client";

import { type FormEvent, useEffect, useMemo, useState } from "react";

import {
  AddItemButton,
  Callout,
  DISCARD_CONFIRM,
  EditorCard,
  EditorLoading,
  FieldGrid,
  FieldHint,
  IconSelect,
  ImageUrlField,
  InlineToggle,
  LabelWithCounter,
  RepeatableItem,
  RepeatableList,
  SaveBar,
  SectionedEditor,
  ToggleRow,
  bySortOrder,
  createEditorId,
  moveArrayItem,
  useUnsavedChangesGuard,
  withSortOrder,
  type SectionNavItem,
} from "@/components/admin/editor-kit";
import {
  EmptyState,
  PageHeader,
  useConfirm,
  useToast,
} from "@/components/admin/ui";
import { DEFAULT_HOMEPAGE_CONTENT } from "@/lib/default-content";
import { getHomepageContent, saveHomepageContent } from "@/lib/site-content";
import type {
  HomepageContent,
  ImageAsset,
  LinkConfig,
  TrustItem,
} from "@/lib/types";
import { deepClone } from "@/lib/utils";

type Section = "hero" | "trust" | "sections" | "whyUs" | "store" | "finalCta";

type ObjectKeys =
  | "hero"
  | "categoriesSection"
  | "featuredProductsSection"
  | "campaignSection"
  | "whyUsSection"
  | "storeSection"
  | "finalCta";

const SECTION_KEYS: Record<Section, (keyof HomepageContent)[]> = {
  hero: ["hero"],
  trust: ["trustItems"],
  sections: ["categoriesSection", "featuredProductsSection", "campaignSection"],
  whyUs: ["whyUsSection"],
  store: ["storeSection"],
  finalCta: ["finalCta"],
};

function serialize(content: HomepageContent): string {
  const { updatedAt: _ignored, ...rest } = content;
  void _ignored;
  return JSON.stringify(rest);
}

function sectionChanged(
  section: Section,
  current: HomepageContent,
  saved: HomepageContent,
): boolean {
  return SECTION_KEYS[section].some(
    (key) => JSON.stringify(current[key]) !== JSON.stringify(saved[key]),
  );
}

/* Bağlantı düğmesi alanları (metin + adres + yeni sekme) */
function LinkFields({
  legend,
  value,
  onChange,
  hint,
}: {
  legend: string;
  value: LinkConfig;
  onChange: (value: LinkConfig) => void;
  hint?: string;
}) {
  return (
    <FieldGrid>
      <label className="admin-field">
        <span>{legend} · metin</span>
        <input
          value={value.label}
          maxLength={40}
          onChange={(event) => onChange({ ...value, label: event.target.value })}
        />
      </label>
      <label className="admin-field">
        <span>{legend} · bağlantı</span>
        <input
          value={value.href}
          placeholder="/urunler veya https://…"
          onChange={(event) => onChange({ ...value, href: event.target.value })}
        />
        <FieldHint>
          {hint ?? "Site içi sayfa için / ile başla (ör. /iletisim)."}
        </FieldHint>
      </label>
    </FieldGrid>
  );
}

export default function HomepageAdminClient() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [content, setContent] = useState<HomepageContent>(() =>
    deepClone(DEFAULT_HOMEPAGE_CONTENT),
  );
  const [saved, setSaved] = useState<HomepageContent>(() =>
    deepClone(DEFAULT_HOMEPAGE_CONTENT),
  );
  const [section, setSection] = useState<Section>("hero");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    getHomepageContent()
      .then((data) => {
        if (!active) return;
        setContent(deepClone(data));
        setSaved(deepClone(data));
      })
      .catch((reason: unknown) => {
        console.error("Homepage content load error:", reason);
        if (active) {
          setLoadError(
            "Ana sayfa içeriği yüklenemedi. Mevcut içeriğin üzerine yazılmaması için kaydetme kapatıldı; sayfayı yenileyip tekrar dene.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const dirty =
    !loading && !loadError && serialize(content) !== serialize(saved);
  useUnsavedChangesGuard(dirty, confirm);

  const heroImages = useMemo(() => bySortOrder(content.hero.images), [content.hero.images]);
  const trustItems = useMemo(() => bySortOrder(content.trustItems), [content.trustItems]);
  const whyItems = useMemo(
    () => bySortOrder(content.whyUsSection.items),
    [content.whyUsSection.items],
  );

  const navItems: SectionNavItem<Section>[] = [
    { value: "hero", label: "Karşılama (hero)", description: "Başlık, butonlar, görseller", icon: "sparkles" },
    { value: "trust", label: "Güven maddeleri", description: "Hero altındaki kısa maddeler", icon: "shield-check", badge: content.trustItems.length },
    { value: "sections", label: "Bölüm başlıkları", description: "Kategori, ürün, kampanya", icon: "layers" },
    { value: "whyUs", label: "Neden biz", description: "Avantaj kartları", icon: "heart-handshake", badge: content.whyUsSection.items.length },
    { value: "store", label: "Mağaza alanı", description: "Adres, saat, yol tarifi", icon: "store" },
    { value: "finalCta", label: "Kapanış çağrısı", description: "Sayfa sonu butonları", icon: "megaphone" },
  ].map((item) => ({
    ...item,
    dirty: !loading && sectionChanged(item.value as Section, content, saved),
  })) as SectionNavItem<Section>[];

  function patch<K extends ObjectKeys>(key: K, value: Partial<HomepageContent[K]>) {
    setContent((current) => ({
      ...current,
      [key]: { ...current[key], ...value },
    }));
  }

  /* — Hero görselleri — */
  function setHeroImages(images: ImageAsset[]) {
    patch("hero", { images: withSortOrder(images) });
  }

  function addHeroImage() {
    setHeroImages([
      ...heroImages,
      { id: createEditorId("hero"), url: "", alt: "", storagePath: "", sortOrder: heroImages.length },
    ]);
  }

  async function removeHeroImage(id: string) {
    const ok = await confirm({
      title: "Görsel kaldırılsın mı?",
      description: "Kaydedene kadar sitede değişiklik olmaz.",
      confirmLabel: "Kaldır",
      tone: "danger",
    });
    if (ok) setHeroImages(heroImages.filter((image) => image.id !== id));
  }

  /* — Güven / neden biz maddeleri — */
  function setTrustItems(items: TrustItem[]) {
    setContent((current) => ({ ...current, trustItems: withSortOrder(items, 1) }));
  }

  function setWhyItems(items: TrustItem[]) {
    patch("whyUsSection", { items: withSortOrder(items, 1) });
  }

  function newTrustItem(): TrustItem {
    return {
      id: createEditorId("item"),
      title: "",
      description: "",
      icon: "shield-check",
      sortOrder: 0,
      status: "active",
    };
  }

  async function confirmRemove(title: string) {
    return confirm({
      title: `“${title || "Bu madde"}” silinsin mi?`,
      description: "Kaydedene kadar sitede değişiklik olmaz.",
      confirmLabel: "Sil",
      tone: "danger",
    });
  }

  function renderTrustList(
    items: TrustItem[],
    setItems: (items: TrustItem[]) => void,
    kind: string,
  ) {
    return (
      <RepeatableList>
        {items.map((item, index) => (
          <RepeatableItem
            key={item.id}
            index={index}
            total={items.length}
            kind={`${kind} · ${item.status === "active" ? "görünür" : "gizli"}`}
            title={item.title || "Başlıksız madde"}
            muted={item.status !== "active"}
            onMove={(direction) => setItems(moveArrayItem(items, index, index + direction))}
            onRemove={async () => {
              if (await confirmRemove(item.title)) {
                setItems(items.filter((entry) => entry.id !== item.id));
              }
            }}
            removeLabel="Sil"
            headerExtra={
              <InlineToggle
                label={`${item.title || "Madde"} sitede görünsün`}
                checked={item.status === "active"}
                onChange={(checked) =>
                  setItems(
                    items.map((entry) =>
                      entry.id === item.id
                        ? { ...entry, status: checked ? "active" : "passive" }
                        : entry,
                    ),
                  )
                }
              />
            }
          >
            <FieldGrid>
              <IconSelect
                value={item.icon}
                onChange={(icon) =>
                  setItems(items.map((entry) => (entry.id === item.id ? { ...entry, icon } : entry)))
                }
              />
              <label className="admin-field">
                <LabelWithCounter label="Başlık" value={item.title} max={50} />
                <input
                  value={item.title}
                  maxLength={80}
                  onChange={(event) =>
                    setItems(
                      items.map((entry) =>
                        entry.id === item.id ? { ...entry, title: event.target.value } : entry,
                      ),
                    )
                  }
                />
              </label>
            </FieldGrid>
            <label className="admin-field">
              <LabelWithCounter label="Açıklama" value={item.description} max={120} />
              <textarea
                rows={2}
                value={item.description}
                maxLength={240}
                onChange={(event) =>
                  setItems(
                    items.map((entry) =>
                      entry.id === item.id ? { ...entry, description: event.target.value } : entry,
                    ),
                  )
                }
              />
            </label>
          </RepeatableItem>
        ))}
      </RepeatableList>
    );
  }

  async function handleDiscard() {
    if (await confirm(DISCARD_CONFIRM)) setContent(deepClone(saved));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || loadError || saving) return;

    const missingImage = content.hero.images.findIndex((image) => !image.url.trim());
    if (missingImage >= 0) {
      setSection("hero");
      toast.error("Görsel adresi eksik", `${missingImage + 1}. hero görselinin adresini gir ya da görseli kaldır.`);
      return;
    }

    setSaving(true);
    try {
      const next: HomepageContent = {
        ...content,
        hero: {
          ...content.hero,
          images: withSortOrder(
            heroImages.map((image) => ({ ...image, url: image.url.trim(), alt: image.alt.trim() })),
          ),
        },
        storeSection: {
          ...content.storeSection,
          image: content.storeSection.image?.url.trim()
            ? {
                ...content.storeSection.image,
                url: content.storeSection.image.url.trim(),
                alt: content.storeSection.image.alt.trim(),
              }
            : undefined,
        },
      };
      await saveHomepageContent(next);
      setContent(deepClone(next));
      setSaved(deepClone(next));
      toast.success("Ana sayfa kaydedildi", "Değişiklikler sitede yayında.");
    } catch (reason: unknown) {
      toast.error(
        "Ana sayfa kaydedilemedi",
        reason instanceof Error ? reason.message : undefined,
      );
    } finally {
      setSaving(false);
    }
  }

  const storeImage = content.storeSection.image;

  return (
    <>
      {dialog}
      <PageHeader
        eyebrow="İÇERİK"
        title="Ana sayfa"
        description="Ziyaretçinin ilk gördüğü sayfadaki metinleri, butonları ve görselleri düzenle. Ürün, kategori ve kampanya kartları kendi menülerinden gelir."
        actions={
          <a className="admin-secondary-button" href="/" target="_blank" rel="noreferrer">
            Sitede gör
          </a>
        }
      />

      {loading ? (
        <EditorLoading label="Ana sayfa içeriği yükleniyor" />
      ) : loadError ? (
        <EmptyState
          tone="error"
          icon="alert-circle"
          title="Ana sayfa içeriği açılamadı"
          description={loadError}
          action={
            <button type="button" className="admin-secondary-button" onClick={() => window.location.reload()}>
              Sayfayı yenile
            </button>
          }
        />
      ) : (
        <form className="admin-editor" onSubmit={handleSubmit} noValidate>
          <SectionedEditor title="Ana sayfa bölümleri" items={navItems} value={section} onChange={setSection}>
            {section === "hero" && (
              <>
                <EditorCard
                  title="Karşılama metinleri"
                  description="Sayfanın en üstündeki büyük başlık alanı. Başlık ve vurgulu metin alt alta, vurgulu kısım altın renginde görünür."
                >
                  <label className="admin-field">
                    <LabelWithCounter label="Üst küçük metin" value={content.hero.eyebrow} max={40} />
                    <input
                      value={content.hero.eyebrow}
                      onChange={(event) => patch("hero", { eyebrow: event.target.value })}
                    />
                  </label>
                  <FieldGrid>
                    <label className="admin-field">
                      <LabelWithCounter label="Ana başlık" value={content.hero.title} max={60} />
                      <input
                        value={content.hero.title}
                        onChange={(event) => patch("hero", { title: event.target.value })}
                      />
                    </label>
                    <label className="admin-field">
                      <LabelWithCounter label="Vurgulu metin" value={content.hero.highlightedText} max={60} />
                      <input
                        value={content.hero.highlightedText}
                        onChange={(event) => patch("hero", { highlightedText: event.target.value })}
                      />
                    </label>
                  </FieldGrid>
                  <label className="admin-field">
                    <LabelWithCounter label="Açıklama" value={content.hero.description} max={220} />
                    <textarea
                      rows={4}
                      value={content.hero.description}
                      onChange={(event) => patch("hero", { description: event.target.value })}
                    />
                    <FieldHint>İki kısa cümle yeterli; telefonda uzun metin ilk ekranı doldurur.</FieldHint>
                  </label>
                </EditorCard>

                <EditorCard title="Butonlar" description="Ana buton koyu, ikinci buton çerçeveli görünür.">
                  <LinkFields
                    legend="Ana buton"
                    value={content.hero.primaryButton}
                    onChange={(primaryButton) => patch("hero", { primaryButton })}
                  />
                  <LinkFields
                    legend="İkinci buton"
                    value={content.hero.secondaryButton}
                    onChange={(secondaryButton) => patch("hero", { secondaryButton })}
                  />
                </EditorCard>

                <EditorCard
                  title="Hero görselleri"
                  description="Sağ taraftaki görsel kolajı. Sıralamayı oklarla değiştir. Hiç görsel yoksa varsayılan mağaza fotoğrafları gösterilir."
                >
                  {heroImages.length === 0 && (
                    <Callout>Şu an varsayılan görseller kullanılıyor.</Callout>
                  )}
                  <RepeatableList>
                    {heroImages.map((image, index) => (
                      <RepeatableItem
                        key={image.id}
                        index={index}
                        total={heroImages.length}
                        kind="Hero görseli"
                        title={image.alt || `Görsel ${index + 1}`}
                        onMove={(direction) => setHeroImages(moveArrayItem(heroImages, index, index + direction))}
                        onRemove={() => void removeHeroImage(image.id)}
                      >
                        <ImageUrlField
                          url={image.url}
                          alt={image.alt}
                          required
                          onUrlChange={(url) =>
                            setHeroImages(heroImages.map((entry) => (entry.id === image.id ? { ...entry, url } : entry)))
                          }
                          onAltChange={(alt) =>
                            setHeroImages(heroImages.map((entry) => (entry.id === image.id ? { ...entry, alt } : entry)))
                          }
                        />
                      </RepeatableItem>
                    ))}
                  </RepeatableList>
                  <AddItemButton label="Görsel ekle" onClick={addHeroImage} />
                </EditorCard>
              </>
            )}

            {section === "trust" && (
              <EditorCard
                title="Güven maddeleri"
                description="Hero’nun hemen altında ikonlu kısa maddeler. 3–4 madde idealdir; gizlediğin madde sitede görünmez ama silinmez."
              >
                {trustItems.length === 0 && (
                  <Callout>Madde yok; bu şerit sitede gizlenir.</Callout>
                )}
                {renderTrustList(trustItems, setTrustItems, "Güven maddesi")}
                <AddItemButton label="Madde ekle" onClick={() => setTrustItems([...trustItems, newTrustItem()])} />
              </EditorCard>
            )}

            {section === "sections" && (
              <>
                {(
                  [
                    ["categoriesSection", "Kategoriler bölümü", "Kategori kartlarının üstündeki başlık."],
                    ["featuredProductsSection", "Öne çıkan ürünler", "Vitrine eklenen ürünlerin başlığı. Ürünleri Ürünler menüsünden “Öne çıkar” ile seç."],
                  ] as const
                ).map(([key, title, description]) => (
                  <EditorCard key={key} title={title} description={description}>
                    <FieldGrid>
                      <label className="admin-field">
                        <span>Üst küçük metin</span>
                        <input
                          value={content[key].eyebrow}
                          onChange={(event) => patch(key, { eyebrow: event.target.value })}
                        />
                      </label>
                      <label className="admin-field">
                        <LabelWithCounter label="Başlık" value={content[key].title} max={60} />
                        <input
                          value={content[key].title}
                          onChange={(event) => patch(key, { title: event.target.value })}
                        />
                      </label>
                    </FieldGrid>
                    <label className="admin-field">
                      <span>Açıklama</span>
                      <textarea
                        rows={2}
                        value={content[key].description}
                        onChange={(event) => patch(key, { description: event.target.value })}
                      />
                    </label>
                  </EditorCard>
                ))}
                <EditorCard
                  title="Kampanya bölümü"
                  description="Aktif kampanya bannerının üstündeki etiket. Bannerın kendisi Bannerlar menüsünden yönetilir."
                >
                  <FieldGrid>
                    <label className="admin-field">
                      <span>Üst küçük metin</span>
                      <input
                        value={content.campaignSection.eyebrow}
                        onChange={(event) => patch("campaignSection", { eyebrow: event.target.value })}
                      />
                    </label>
                    <label className="admin-field">
                      <span>Başlık (banner yoksa)</span>
                      <input
                        value={content.campaignSection.title}
                        onChange={(event) => patch("campaignSection", { title: event.target.value })}
                      />
                    </label>
                  </FieldGrid>
                </EditorCard>
              </>
            )}

            {section === "whyUs" && (
              <>
                <EditorCard title="Neden biz başlığı" description="Avantaj kartlarının üstündeki metinler.">
                  <FieldGrid>
                    <label className="admin-field">
                      <span>Üst küçük metin</span>
                      <input
                        value={content.whyUsSection.eyebrow}
                        onChange={(event) => patch("whyUsSection", { eyebrow: event.target.value })}
                      />
                    </label>
                    <label className="admin-field">
                      <LabelWithCounter label="Başlık" value={content.whyUsSection.title} max={60} />
                      <input
                        value={content.whyUsSection.title}
                        onChange={(event) => patch("whyUsSection", { title: event.target.value })}
                      />
                    </label>
                  </FieldGrid>
                  <label className="admin-field">
                    <span>Açıklama</span>
                    <textarea
                      rows={2}
                      value={content.whyUsSection.description}
                      onChange={(event) => patch("whyUsSection", { description: event.target.value })}
                    />
                  </label>
                </EditorCard>
                <EditorCard title="Avantaj kartları" description="Her kart bir ikon, kısa başlık ve açıklamadan oluşur.">
                  {renderTrustList(whyItems, setWhyItems, "Avantaj")}
                  <AddItemButton label="Kart ekle" onClick={() => setWhyItems([...whyItems, newTrustItem()])} />
                </EditorCard>
              </>
            )}

            {section === "store" && (
              <>
                <EditorCard title="Mağaza alanı" description="Gerçek mağazayı tanıtan, adres ve yol tarifi içeren bölüm.">
                  <ToggleRow
                    label="Bölümü sitede göster"
                    description="Kapalıysa ana sayfada mağaza alanı hiç görünmez."
                    checked={content.storeSection.status === "active"}
                    onChange={(checked) => patch("storeSection", { status: checked ? "active" : "passive" })}
                  />
                  <FieldGrid>
                    <label className="admin-field">
                      <span>Üst küçük metin</span>
                      <input
                        value={content.storeSection.eyebrow}
                        onChange={(event) => patch("storeSection", { eyebrow: event.target.value })}
                      />
                    </label>
                    <label className="admin-field">
                      <LabelWithCounter label="Başlık" value={content.storeSection.title} max={60} />
                      <input
                        value={content.storeSection.title}
                        onChange={(event) => patch("storeSection", { title: event.target.value })}
                      />
                    </label>
                  </FieldGrid>
                  <label className="admin-field">
                    <LabelWithCounter label="Açıklama" value={content.storeSection.description} max={300} />
                    <textarea
                      rows={4}
                      value={content.storeSection.description}
                      onChange={(event) => patch("storeSection", { description: event.target.value })}
                    />
                  </label>
                  <FieldGrid>
                    <label className="admin-field">
                      <span>Adres</span>
                      <input
                        value={content.storeSection.address}
                        onChange={(event) => patch("storeSection", { address: event.target.value })}
                      />
                    </label>
                    <label className="admin-field">
                      <span>Çalışma saatleri metni</span>
                      <input
                        value={content.storeSection.workingHoursText}
                        placeholder="Pzt–Cmt 09:00–19:00"
                        onChange={(event) => patch("storeSection", { workingHoursText: event.target.value })}
                      />
                    </label>
                  </FieldGrid>
                  <LinkFields
                    legend="Yol tarifi butonu"
                    value={content.storeSection.directionsButton}
                    hint="Google Haritalar bağlantısını yapıştırabilirsin."
                    onChange={(directionsButton) => patch("storeSection", { directionsButton })}
                  />
                </EditorCard>
                <EditorCard title="Mağaza görseli" description="Boş bırakılırsa varsayılan mağaza fotoğrafı kullanılır.">
                  <ImageUrlField
                    url={storeImage?.url ?? ""}
                    alt={storeImage?.alt ?? ""}
                    onUrlChange={(url) =>
                      patch("storeSection", {
                        image: {
                          ...(storeImage ?? { id: createEditorId("store"), alt: "", storagePath: "", sortOrder: 0 }),
                          url,
                        },
                      })
                    }
                    onAltChange={(alt) =>
                      patch("storeSection", {
                        image: {
                          ...(storeImage ?? { id: createEditorId("store"), url: "", storagePath: "", sortOrder: 0 }),
                          alt,
                        },
                      })
                    }
                    onRemove={() => patch("storeSection", { image: undefined })}
                  />
                </EditorCard>
              </>
            )}

            {section === "finalCta" && (
              <>
                <EditorCard title="Kapanış çağrısı" description="Sayfanın sonunda ziyaretçiyi aramaya ya da teklif almaya yönlendiren koyu alan.">
                  <ToggleRow
                    label="Bölümü sitede göster"
                    checked={content.finalCta.status === "active"}
                    onChange={(checked) => patch("finalCta", { status: checked ? "active" : "passive" })}
                  />
                  <FieldGrid>
                    <label className="admin-field">
                      <span>Üst küçük metin</span>
                      <input
                        value={content.finalCta.eyebrow}
                        onChange={(event) => patch("finalCta", { eyebrow: event.target.value })}
                      />
                    </label>
                    <label className="admin-field">
                      <LabelWithCounter label="Başlık" value={content.finalCta.title} max={60} />
                      <input
                        value={content.finalCta.title}
                        onChange={(event) => patch("finalCta", { title: event.target.value })}
                      />
                    </label>
                  </FieldGrid>
                  <label className="admin-field">
                    <LabelWithCounter label="Açıklama" value={content.finalCta.description} max={220} />
                    <textarea
                      rows={3}
                      value={content.finalCta.description}
                      onChange={(event) => patch("finalCta", { description: event.target.value })}
                    />
                  </label>
                </EditorCard>
                <EditorCard title="Butonlar">
                  <LinkFields
                    legend="Ana buton"
                    value={content.finalCta.primaryButton}
                    onChange={(primaryButton) => patch("finalCta", { primaryButton })}
                  />
                  <LinkFields
                    legend="İkinci buton"
                    value={content.finalCta.secondaryButton}
                    hint="WhatsApp için https://wa.me/90… ya da telefon için tel:+90… yazabilirsin."
                    onChange={(secondaryButton) => patch("finalCta", { secondaryButton })}
                  />
                </EditorCard>
              </>
            )}
          </SectionedEditor>

          <SaveBar
            dirty={dirty}
            saving={saving}
            saveLabel="Ana sayfayı kaydet"
            onDiscard={() => void handleDiscard()}
          />
        </form>
      )}
    </>
  );
}
