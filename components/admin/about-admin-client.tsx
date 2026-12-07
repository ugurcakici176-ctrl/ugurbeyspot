"use client";

import {
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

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
  LabelWithCounter,
  RepeatableItem,
  RepeatableList,
  SaveBar,
  SectionedEditor,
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
import Icon from "@/components/ui/icon";
import { DEFAULT_ABOUT_CONTENT } from "@/lib/default-content";
import { getAboutContent, saveAboutContent } from "@/lib/site-content";
import type { AboutContent } from "@/lib/types";
import { deepClone } from "@/lib/utils";

import styles from "./about-admin.module.css";

type Section = "hero" | "story" | "values" | "statistics" | "gallery";

type ValueItem = AboutContent["values"]["items"][number];
type StatisticItem = AboutContent["statistics"]["items"][number];
type GalleryImage = AboutContent["gallery"]["images"][number];
type AboutImageAsset = NonNullable<AboutContent["hero"]["image"]>;

function createEmptyImageAsset(prefix: string): AboutImageAsset {
  return {
    id: createEditorId(prefix),
    url: "",
    alt: "",
    storagePath: "",
    sortOrder: 0,
  };
}

function serializeContent(content: AboutContent) {
  const { updatedAt: _ignored, ...rest } = content;
  void _ignored;
  return JSON.stringify(rest);
}

const SECTION_FIELDS: Record<Section, (keyof AboutContent)[]> = {
  hero: ["hero"],
  story: ["story"],
  values: ["values"],
  statistics: ["statistics"],
  gallery: ["gallery"],
};

export default function AboutAdminClient() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();

  const [content, setContent] = useState<AboutContent>(() =>
    deepClone(DEFAULT_ABOUT_CONTENT),
  );
  const [saved, setSaved] = useState<AboutContent>(() =>
    deepClone(DEFAULT_ABOUT_CONTENT),
  );
  const [section, setSection] = useState<Section>("hero");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isDirty =
    !loading && !loadError && serializeContent(content) !== serializeContent(saved);
  useUnsavedChangesGuard(isDirty, confirm);

  const sortedValues = useMemo(() => bySortOrder(content.values.items), [content.values.items]);
  const sortedStatistics = useMemo(
    () => bySortOrder(content.statistics.items),
    [content.statistics.items],
  );
  const sortedGalleryImages = useMemo(
    () => bySortOrder(content.gallery.images),
    [content.gallery.images],
  );

  const loadContent = useCallback(async () => {
    try {
      const loadedContent = deepClone(await getAboutContent());
      setContent(loadedContent);
      setSaved(deepClone(loadedContent));
      setLoadError(null);
      return true;
    } catch (reason: unknown) {
      console.error("About content could not be loaded:", reason);
      setLoadError(
        `Hakkımızda içeriği yüklenemedi${
          reason instanceof Error && reason.message ? ` (${reason.message})` : ""
        }. Mevcut içeriğin üzerine yazılmaması için kaydetme kapatıldı.`,
      );
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getAboutContent()
      .then((data) => {
        if (!active) return;
        setContent(deepClone(data));
        setSaved(deepClone(data));
      })
      .catch((reason: unknown) => {
        console.error("About content could not be loaded:", reason);
        if (!active) return;
        setLoadError(
          `Hakkımızda içeriği yüklenemedi${
            reason instanceof Error && reason.message ? ` (${reason.message})` : ""
          }. Mevcut içeriğin üzerine yazılmaması için kaydetme kapatıldı.`,
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function reloadFromServer() {
    if (isDirty && !(await confirm(DISCARD_CONFIRM))) return;
    if (await loadContent()) {
      toast.success("İçerik yeniden yüklendi", "Sunucudaki son kayıt forma aktarıldı.");
    }
  }

  function validateContent() {
    const errors: { section: Section; text: string }[] = [];

    if (!content.hero.title.trim()) errors.push({ section: "hero", text: "Hero başlığı boş." });
    if (!content.hero.description.trim())
      errors.push({ section: "hero", text: "Hero açıklaması boş." });
    if (!content.story.title.trim())
      errors.push({ section: "story", text: "Hikâye başlığı boş." });
    if (content.story.paragraphs.every((paragraph) => !paragraph.trim())) {
      errors.push({ section: "story", text: "En az bir hikâye paragrafı gerekli." });
    }

    sortedValues.forEach((item, index) => {
      if (!item.title.trim())
        errors.push({ section: "values", text: `${index + 1}. değer kartının başlığı boş.` });
      if (!item.description.trim())
        errors.push({ section: "values", text: `${index + 1}. değer kartının açıklaması boş.` });
    });

    sortedStatistics.forEach((item, index) => {
      if (!item.label.trim())
        errors.push({ section: "statistics", text: `${index + 1}. istatistiğin etiketi boş.` });
      if (!Number.isFinite(Number(item.value)))
        errors.push({ section: "statistics", text: `${index + 1}. istatistiğin değeri geçersiz.` });
    });

    sortedGalleryImages.forEach((image, index) => {
      if (!image.url.trim())
        errors.push({ section: "gallery", text: `${index + 1}. galeri görselinin adresi boş.` });
    });

    return errors;
  }

  function prepareContentForSave(): AboutContent {
    const heroImage = content.hero.image?.url.trim()
      ? {
          ...content.hero.image,
          url: content.hero.image.url.trim(),
          alt: content.hero.image.alt.trim(),
          storagePath: content.hero.image.storagePath ?? "",
          sortOrder: content.hero.image.sortOrder ?? 0,
        }
      : undefined;

    const storyImage = content.story.image?.url.trim()
      ? {
          ...content.story.image,
          url: content.story.image.url.trim(),
          alt: content.story.image.alt.trim(),
          storagePath: content.story.image.storagePath ?? "",
          sortOrder: content.story.image.sortOrder ?? 0,
        }
      : undefined;

    return {
      ...content,
      hero: {
        ...content.hero,
        eyebrow: content.hero.eyebrow.trim(),
        title: content.hero.title.trim(),
        description: content.hero.description.trim(),
        image: heroImage,
      },
      story: {
        ...content.story,
        eyebrow: content.story.eyebrow.trim(),
        title: content.story.title.trim(),
        paragraphs: content.story.paragraphs
          .map((paragraph) => paragraph.trim())
          .filter(Boolean),
        image: storyImage,
      },
      values: {
        ...content.values,
        eyebrow: content.values.eyebrow.trim(),
        title: content.values.title.trim(),
        description: content.values.description.trim(),
        items: withSortOrder(
          sortedValues.map((item) => ({
            ...item,
            title: item.title.trim(),
            description: item.description.trim(),
          })),
        ),
      },
      statistics: {
        ...content.statistics,
        eyebrow: content.statistics.eyebrow.trim(),
        title: content.statistics.title.trim(),
        items: withSortOrder(
          sortedStatistics.map((item) => ({
            ...item,
            value: Number(item.value),
            suffix: (item.suffix ?? "").trim(),
            label: item.label.trim(),
          })),
        ),
      },
      gallery: {
        ...content.gallery,
        eyebrow: content.gallery.eyebrow.trim(),
        title: content.gallery.title.trim(),
        description: content.gallery.description.trim(),
        images: withSortOrder(
          sortedGalleryImages.map((image) => ({
            ...image,
            url: image.url.trim(),
            alt: image.alt.trim(),
            storagePath: image.storagePath ?? "",
          })),
        ),
      },
    };
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || loading || loadError) return;

    const errors = validateContent();
    if (errors.length > 0) {
      setSection(errors[0].section);
      toast.error(
        errors.length === 1 ? "Bir alan eksik" : `${errors.length} alan eksik`,
        errors.map((error) => error.text).join(" "),
      );
      return;
    }

    setSaving(true);
    try {
      const normalizedContent = prepareContentForSave();
      await saveAboutContent(normalizedContent);
      setContent(deepClone(normalizedContent));
      setSaved(deepClone(normalizedContent));
      toast.success("Hakkımızda sayfası kaydedildi", "Değişiklikler sitede yayında.");
    } catch (reason: unknown) {
      console.error("About content could not be saved:", reason);
      toast.error(
        "İçerik kaydedilemedi",
        reason instanceof Error ? reason.message : undefined,
      );
    } finally {
      setSaving(false);
    }
  }

  async function resetToDefaults() {
    const ok = await confirm({
      title: "Varsayılan içeriğe dönülsün mü?",
      description:
        "Formdaki tüm Hakkımızda içeriği varsayılan metinlerle değişir. Kaydetmezsen sitede bir şey değişmez.",
      confirmLabel: "Varsayılana dön",
      tone: "danger",
    });
    if (!ok) return;
    setContent(deepClone(DEFAULT_ABOUT_CONTENT));
    toast.info("Varsayılan içerik forma aktarıldı", "Kalıcı olması için kaydet.");
  }

  async function handleDiscard() {
    if (await confirm(DISCARD_CONFIRM)) setContent(deepClone(saved));
  }

  async function confirmRemove(title: string) {
    return confirm({
      title: `“${title}” silinsin mi?`,
      description: "Kaydedene kadar sitede değişiklik olmaz.",
      confirmLabel: "Sil",
      tone: "danger",
    });
  }

  /* — Görseller — */
  function updateImage(key: "hero" | "story", field: "url" | "alt", value: string) {
    setContent((current) => {
      const currentImage =
        current[key].image ?? createEmptyImageAsset(`about-${key}`);
      return {
        ...current,
        [key]: { ...current[key], image: { ...currentImage, [field]: value } },
      };
    });
  }

  function removeImage(key: "hero" | "story") {
    setContent((current) => ({
      ...current,
      [key]: { ...current[key], image: undefined },
    }));
  }

  /* — Hikâye paragrafları — */
  function setParagraphs(paragraphs: string[]) {
    setContent((current) => ({
      ...current,
      story: { ...current.story, paragraphs },
    }));
  }

  /* — Değerler — */
  function setValues(items: ValueItem[]) {
    setContent((current) => ({
      ...current,
      values: { ...current.values, items: withSortOrder(items) },
    }));
  }

  function updateValueItem(id: string, patch: Partial<ValueItem>) {
    setValues(sortedValues.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  /* — İstatistikler — */
  function setStatistics(items: StatisticItem[]) {
    setContent((current) => ({
      ...current,
      statistics: { ...current.statistics, items: withSortOrder(items) },
    }));
  }

  function updateStatisticItem(id: string, patch: Partial<StatisticItem>) {
    setStatistics(
      sortedStatistics.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  }

  /* — Galeri — */
  function setGallery(images: GalleryImage[]) {
    setContent((current) => ({
      ...current,
      gallery: { ...current.gallery, images: withSortOrder(images) },
    }));
  }

  function updateGalleryImage(id: string, patch: Partial<GalleryImage>) {
    setGallery(
      sortedGalleryImages.map((image) => (image.id === id ? { ...image, ...patch } : image)),
    );
  }

  function patchBlock<K extends Section>(key: K, patch: Partial<AboutContent[K]>) {
    setContent((current) => ({
      ...current,
      [key]: { ...current[key], ...patch },
    }));
  }

  const navItems: SectionNavItem<Section>[] = (
    [
      { value: "hero", label: "Karşılama", description: "Başlık, açıklama, görsel", icon: "sparkles" },
      { value: "story", label: "Marka hikâyesi", description: "Paragraflar ve görsel", icon: "file-text", badge: content.story.paragraphs.length },
      { value: "values", label: "Değerler", description: "İkonlu değer kartları", icon: "heart-handshake", badge: content.values.items.length },
      { value: "statistics", label: "İstatistikler", description: "Rakamlarla mağaza", icon: "bar-chart", badge: content.statistics.items.length },
      { value: "gallery", label: "Galeri", description: "Mağaza fotoğrafları", icon: "image", badge: content.gallery.images.length },
    ] as SectionNavItem<Section>[]
  ).map((item) => ({
    ...item,
    dirty:
      !loading &&
      SECTION_FIELDS[item.value].some(
        (key) => JSON.stringify(content[key]) !== JSON.stringify(saved[key]),
      ),
  }));

  return (
    <>
      {dialog}
      <PageHeader
        eyebrow="İÇERİK"
        title="Hakkımızda"
        description="Mağazanın hikâyesini, değerlerini, rakamlarını ve fotoğraflarını düzenle."
        actions={
          <>
            <button
              type="button"
              className="admin-secondary-button"
              disabled={saving || loading}
              onClick={() => void reloadFromServer()}
            >
              <Icon name="refresh" size={15} />
              Yeniden yükle
            </button>
            <button
              type="button"
              className="admin-secondary-button"
              disabled={saving || loading || Boolean(loadError)}
              onClick={() => void resetToDefaults()}
            >
              Varsayılana dön
            </button>
            <a className="admin-secondary-button" href="/hakkimizda" target="_blank" rel="noreferrer">
              <Icon name="external-link" size={15} />
              Sitede gör
            </a>
          </>
        }
      />

      {loading ? (
        <EditorLoading label="Hakkımızda içeriği yükleniyor" />
      ) : loadError ? (
        <EmptyState
          tone="error"
          icon="alert-circle"
          title="Hakkımızda içeriği açılamadı"
          description={loadError}
          action={
            <button type="button" className="admin-secondary-button" onClick={() => window.location.reload()}>
              Sayfayı yenile
            </button>
          }
        />
      ) : (
        <form className="admin-editor" onSubmit={handleSubmit} noValidate>
          <SectionedEditor title="Sayfa bölümleri" items={navItems} value={section} onChange={setSection}>
            {section === "hero" && (
              <>
                <EditorCard title="Karşılama alanı" description="Sayfanın en üstündeki başlık ve kısa tanıtım.">
                  <label className="admin-field">
                    <LabelWithCounter label="Üst etiket" value={content.hero.eyebrow} max={80} />
                    <input
                      value={content.hero.eyebrow}
                      maxLength={80}
                      placeholder="BİZ KİMİZ?"
                      onChange={(event) => patchBlock("hero", { eyebrow: event.target.value })}
                    />
                    <FieldHint>Başlığın üzerinde küçük harflerle gösterilir.</FieldHint>
                  </label>
                  <label className="admin-field">
                    <LabelWithCounter label="Başlık *" value={content.hero.title} max={140} />
                    <input
                      required
                      value={content.hero.title}
                      maxLength={140}
                      placeholder="Güvenilir alışverişin doğru adresi"
                      onChange={(event) => patchBlock("hero", { title: event.target.value })}
                    />
                  </label>
                  <label className="admin-field">
                    <LabelWithCounter label="Açıklama *" value={content.hero.description} max={600} />
                    <textarea
                      required
                      rows={5}
                      maxLength={600}
                      value={content.hero.description}
                      placeholder="Mağazanı kısa ve güçlü bir şekilde anlat."
                      onChange={(event) => patchBlock("hero", { description: event.target.value })}
                    />
                  </label>
                </EditorCard>
                <EditorCard title="Karşılama görseli" description="Başlığın yanında görünen büyük fotoğraf. Boşsa varsayılan görsel kullanılır.">
                  <ImageUrlField
                    url={content.hero.image?.url ?? ""}
                    alt={content.hero.image?.alt ?? ""}
                    ratio="wide"
                    onUrlChange={(value) => updateImage("hero", "url", value)}
                    onAltChange={(value) => updateImage("hero", "alt", value)}
                    onRemove={() => removeImage("hero")}
                  />
                </EditorCard>
              </>
            )}

            {section === "story" && (
              <>
                <EditorCard title="Marka hikâyesi" description="Mağazanın geçmişini ve müşterilere yaklaşımını anlat.">
                  <FieldGrid>
                    <label className="admin-field">
                      <span>Üst etiket</span>
                      <input
                        value={content.story.eyebrow}
                        maxLength={80}
                        placeholder="HİKÂYEMİZ"
                        onChange={(event) => patchBlock("story", { eyebrow: event.target.value })}
                      />
                    </label>
                    <label className="admin-field">
                      <LabelWithCounter label="Başlık *" value={content.story.title} max={160} />
                      <input
                        required
                        value={content.story.title}
                        maxLength={160}
                        placeholder="Her ürünün yeni bir hikâyesi olduğuna inanıyoruz"
                        onChange={(event) => patchBlock("story", { title: event.target.value })}
                      />
                    </label>
                  </FieldGrid>
                </EditorCard>
                <EditorCard title="Paragraflar" description="Her kart sitede ayrı bir paragraf olur. Boş paragraflar kaydedilmez.">
                  {content.story.paragraphs.length === 0 && (
                    <Callout tone="warn">En az bir paragraf gerekli.</Callout>
                  )}
                  <RepeatableList>
                    {content.story.paragraphs.map((paragraph, index) => (
                      <RepeatableItem
                        // Paragrafların kalıcı kimliği yok; sıra anahtarı yeterli (alanlar kontrollü).
                        key={index}
                        index={index}
                        total={content.story.paragraphs.length}
                        kind="Paragraf"
                        title={paragraph.trim() ? `${paragraph.trim().slice(0, 60)}${paragraph.trim().length > 60 ? "…" : ""}` : "Boş paragraf"}
                        onMove={(direction) =>
                          setParagraphs(moveArrayItem(content.story.paragraphs, index, index + direction))
                        }
                        onRemove={async () => {
                          if (!paragraph.trim() || (await confirmRemove(`${index + 1}. paragraf`))) {
                            setParagraphs(content.story.paragraphs.filter((_, i) => i !== index));
                          }
                        }}
                        removeLabel="Sil"
                      >
                        <label className="admin-field">
                          <LabelWithCounter label={`${index + 1}. paragraf`} value={paragraph} max={700} />
                          <textarea
                            rows={4}
                            value={paragraph}
                            onChange={(event) =>
                              setParagraphs(
                                content.story.paragraphs.map((entry, i) =>
                                  i === index ? event.target.value : entry,
                                ),
                              )
                            }
                          />
                        </label>
                      </RepeatableItem>
                    ))}
                  </RepeatableList>
                  <AddItemButton
                    label="Paragraf ekle"
                    onClick={() => setParagraphs([...content.story.paragraphs, ""])}
                  />
                </EditorCard>
                <EditorCard title="Hikâye görseli" description="Paragrafların yanında görünür.">
                  <ImageUrlField
                    url={content.story.image?.url ?? ""}
                    alt={content.story.image?.alt ?? ""}
                    onUrlChange={(value) => updateImage("story", "url", value)}
                    onAltChange={(value) => updateImage("story", "alt", value)}
                    onRemove={() => removeImage("story")}
                  />
                </EditorCard>
              </>
            )}

            {section === "values" && (
              <>
                <EditorCard title="Değerler başlığı" description="Değer kartlarının üstündeki metinler.">
                  <FieldGrid>
                    <label className="admin-field">
                      <span>Üst etiket</span>
                      <input
                        value={content.values.eyebrow}
                        maxLength={80}
                        placeholder="DEĞERLERİMİZ"
                        onChange={(event) => patchBlock("values", { eyebrow: event.target.value })}
                      />
                    </label>
                    <label className="admin-field">
                      <LabelWithCounter label="Başlık" value={content.values.title} max={160} />
                      <input
                        value={content.values.title}
                        maxLength={160}
                        placeholder="Bizi farklı kılan değerler"
                        onChange={(event) => patchBlock("values", { title: event.target.value })}
                      />
                    </label>
                  </FieldGrid>
                  <label className="admin-field">
                    <LabelWithCounter label="Açıklama" value={content.values.description} max={400} />
                    <textarea
                      rows={3}
                      maxLength={400}
                      value={content.values.description}
                      onChange={(event) => patchBlock("values", { description: event.target.value })}
                    />
                  </label>
                </EditorCard>
                <EditorCard title="Değer kartları" description="3 ya da 6 kart ızgarada en dengeli görünür.">
                  {sortedValues.length === 0 && (
                    <Callout>Kart eklenmezse bu bölüm sitede gösterilmez.</Callout>
                  )}
                  <RepeatableList>
                    {sortedValues.map((item, index) => (
                      <RepeatableItem
                        key={item.id}
                        index={index}
                        total={sortedValues.length}
                        kind="Değer"
                        title={item.title || "Başlıksız değer"}
                        onMove={(direction) => setValues(moveArrayItem(sortedValues, index, index + direction))}
                        onRemove={async () => {
                          if (await confirmRemove(item.title || "Bu değer")) {
                            setValues(sortedValues.filter((entry) => entry.id !== item.id));
                          }
                        }}
                        removeLabel="Sil"
                      >
                        <FieldGrid>
                          <IconSelect
                            value={String(item.icon)}
                            onChange={(icon) => updateValueItem(item.id, { icon: icon as ValueItem["icon"] })}
                          />
                          <label className="admin-field">
                            <LabelWithCounter label="Başlık *" value={item.title} max={100} />
                            <input
                              required
                              value={item.title}
                              maxLength={100}
                              onChange={(event) => updateValueItem(item.id, { title: event.target.value })}
                            />
                          </label>
                        </FieldGrid>
                        <label className="admin-field">
                          <LabelWithCounter label="Açıklama *" value={item.description} max={350} />
                          <textarea
                            required
                            rows={3}
                            maxLength={350}
                            value={item.description}
                            onChange={(event) => updateValueItem(item.id, { description: event.target.value })}
                          />
                        </label>
                      </RepeatableItem>
                    ))}
                  </RepeatableList>
                  <AddItemButton
                    label="Değer ekle"
                    onClick={() =>
                      setValues([
                        ...sortedValues,
                        {
                          id: createEditorId("value"),
                          title: "",
                          description: "",
                          icon: "store" as ValueItem["icon"],
                          sortOrder: sortedValues.length,
                        },
                      ])
                    }
                  />
                </EditorCard>
              </>
            )}

            {section === "statistics" && (
              <>
                <EditorCard title="İstatistik başlığı" description="Rakamların üstündeki metinler.">
                  <FieldGrid>
                    <label className="admin-field">
                      <span>Üst etiket</span>
                      <input
                        value={content.statistics.eyebrow}
                        maxLength={80}
                        placeholder="RAKAMLARLA BİZ"
                        onChange={(event) => patchBlock("statistics", { eyebrow: event.target.value })}
                      />
                    </label>
                    <label className="admin-field">
                      <LabelWithCounter label="Başlık" value={content.statistics.title} max={160} />
                      <input
                        value={content.statistics.title}
                        maxLength={160}
                        placeholder="Güvenle büyüyen bir mağaza"
                        onChange={(event) => patchBlock("statistics", { title: event.target.value })}
                      />
                    </label>
                  </FieldGrid>
                </EditorCard>
                <EditorCard title="Rakamlar" description="Sitede sayarak artan büyük rakamlar. Son ek rakamın hemen sağında görünür (+, %, yıl).">
                  {sortedStatistics.length === 0 && (
                    <Callout>İstatistik eklenmezse bu bölüm sitede gösterilmez.</Callout>
                  )}
                  <RepeatableList>
                    {sortedStatistics.map((item, index) => (
                      <RepeatableItem
                        key={item.id}
                        index={index}
                        total={sortedStatistics.length}
                        kind="İstatistik"
                        title={item.label || "Etiketsiz istatistik"}
                        onMove={(direction) =>
                          setStatistics(moveArrayItem(sortedStatistics, index, index + direction))
                        }
                        onRemove={async () => {
                          if (await confirmRemove(item.label || "Bu istatistik")) {
                            setStatistics(sortedStatistics.filter((entry) => entry.id !== item.id));
                          }
                        }}
                        removeLabel="Sil"
                      >
                        <div className={styles.statRow}>
                          <div className={styles.statPreview} aria-hidden="true">
                            <strong>
                              {Number(item.value || 0).toLocaleString("tr-TR")}
                              {item.suffix}
                            </strong>
                            <span>{item.label || "Etiket"}</span>
                          </div>
                          <FieldGrid columns={3}>
                            <label className="admin-field">
                              <span>Değer *</span>
                              <input
                                required
                                type="number"
                                inputMode="decimal"
                                min={0}
                                step="any"
                                value={item.value}
                                onChange={(event) =>
                                  updateStatisticItem(item.id, {
                                    value: event.target.value === "" ? 0 : Number(event.target.value),
                                  })
                                }
                              />
                            </label>
                            <label className="admin-field">
                              <span>Son ek</span>
                              <input
                                value={item.suffix ?? ""}
                                maxLength={12}
                                placeholder="+"
                                onChange={(event) => updateStatisticItem(item.id, { suffix: event.target.value })}
                              />
                            </label>
                            <label className="admin-field">
                              <span>Etiket *</span>
                              <input
                                required
                                value={item.label}
                                maxLength={100}
                                placeholder="Mutlu müşteri"
                                onChange={(event) => updateStatisticItem(item.id, { label: event.target.value })}
                              />
                            </label>
                          </FieldGrid>
                        </div>
                      </RepeatableItem>
                    ))}
                  </RepeatableList>
                  <AddItemButton
                    label="İstatistik ekle"
                    onClick={() =>
                      setStatistics([
                        ...sortedStatistics,
                        {
                          id: createEditorId("statistic"),
                          value: 0,
                          suffix: "+",
                          label: "",
                          sortOrder: sortedStatistics.length,
                        },
                      ])
                    }
                  />
                </EditorCard>
              </>
            )}

            {section === "gallery" && (
              <>
                <EditorCard title="Galeri başlığı" description="Fotoğrafların üstündeki metinler.">
                  <FieldGrid>
                    <label className="admin-field">
                      <span>Üst etiket</span>
                      <input
                        value={content.gallery.eyebrow}
                        maxLength={80}
                        placeholder="MAĞAZAMIZDAN"
                        onChange={(event) => patchBlock("gallery", { eyebrow: event.target.value })}
                      />
                    </label>
                    <label className="admin-field">
                      <LabelWithCounter label="Başlık" value={content.gallery.title} max={160} />
                      <input
                        value={content.gallery.title}
                        maxLength={160}
                        placeholder="Yakından tanıyın"
                        onChange={(event) => patchBlock("gallery", { title: event.target.value })}
                      />
                    </label>
                  </FieldGrid>
                  <label className="admin-field">
                    <LabelWithCounter label="Açıklama" value={content.gallery.description} max={400} />
                    <textarea
                      rows={3}
                      maxLength={400}
                      value={content.gallery.description}
                      onChange={(event) => patchBlock("gallery", { description: event.target.value })}
                    />
                  </label>
                </EditorCard>
                <EditorCard title="Fotoğraflar" description="Sıralamayı oklarla değiştir. Alternatif metin görme engelli ziyaretçiler ve Google için önemli.">
                  {sortedGalleryImages.length === 0 && (
                    <Callout>Görsel eklenmezse galeri sitede gösterilmez.</Callout>
                  )}
                  <RepeatableList>
                    {sortedGalleryImages.map((image, index) => (
                      <RepeatableItem
                        key={image.id}
                        index={index}
                        total={sortedGalleryImages.length}
                        kind="Galeri görseli"
                        title={image.alt || `Görsel ${index + 1}`}
                        onMove={(direction) =>
                          setGallery(moveArrayItem(sortedGalleryImages, index, index + direction))
                        }
                        onRemove={async () => {
                          if (await confirmRemove(image.alt || `${index + 1}. görsel`)) {
                            setGallery(sortedGalleryImages.filter((entry) => entry.id !== image.id));
                          }
                        }}
                        removeLabel="Sil"
                      >
                        <ImageUrlField
                          url={image.url}
                          alt={image.alt}
                          required
                          onUrlChange={(url) => updateGalleryImage(image.id, { url })}
                          onAltChange={(alt) => updateGalleryImage(image.id, { alt })}
                        />
                      </RepeatableItem>
                    ))}
                  </RepeatableList>
                  <AddItemButton
                    label="Görsel ekle"
                    onClick={() =>
                      setGallery([
                        ...sortedGalleryImages,
                        {
                          id: createEditorId("gallery"),
                          url: "",
                          alt: "",
                          storagePath: "",
                          sortOrder: sortedGalleryImages.length,
                        },
                      ])
                    }
                  />
                </EditorCard>
              </>
            )}
          </SectionedEditor>

          <SaveBar
            dirty={isDirty}
            saving={saving}
            disabled={Boolean(loadError)}
            saveLabel="Hakkımızda’yı kaydet"
            onDiscard={() => void handleDiscard()}
          />
        </form>
      )}
    </>
  );
}
