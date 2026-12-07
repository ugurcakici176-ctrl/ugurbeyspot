"use client";

import { type FormEvent, useEffect, useState } from "react";

import {
  AddItemButton,
  Callout,
  DISCARD_CONFIRM,
  EditorCard,
  EditorLoading,
  FieldGrid,
  FieldHint,
  LabelWithCounter,
  RepeatableItem,
  RepeatableList,
  SaveBar,
  createEditorId,
  moveArrayItem,
  useUnsavedChangesGuard,
} from "@/components/admin/editor-kit";
import {
  PageHeader,
  Tabs,
  useConfirm,
  useToast,
} from "@/components/admin/ui";
import Icon from "@/components/ui/icon";
import {
  DEFAULT_LEGAL_PAGES,
  LEGAL_PAGE_LABELS,
  getLegalPage,
  saveLegalPage,
  type LegalPageDocument,
  type LegalPageKey,
} from "@/lib/legal-pages";

import styles from "./legal-pages-admin.module.css";

const PAGE_KEYS: LegalPageKey[] = ["privacy", "kvkk", "cookies", "terms"];

const PUBLIC_PATHS: Record<LegalPageKey, string> = {
  privacy: "/gizlilik-politikasi",
  kvkk: "/kvkk-aydinlatma-metni",
  cookies: "/cerez-politikasi",
  terms: "/kullanim-kosullari",
};

const TAB_ICONS: Record<LegalPageKey, string> = {
  privacy: "lock",
  kvkk: "shield-check",
  cookies: "file-text",
  terms: "file-text",
};

function cloneLegalPage(page: LegalPageDocument): LegalPageDocument {
  return JSON.parse(JSON.stringify(page)) as LegalPageDocument;
}

function serialize(page: LegalPageDocument): string {
  const { updatedAt: _ignored, ...rest } = page;
  void _ignored;
  return JSON.stringify(rest);
}

function paragraphCount(body: string): number {
  return body.split(/\n\s*\n/).filter((part) => part.trim()).length;
}

export default function LegalPagesAdminClient() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [selectedKey, setSelectedKey] = useState<LegalPageKey>("privacy");
  const [page, setPage] = useState<LegalPageDocument>(() =>
    cloneLegalPage(DEFAULT_LEGAL_PAGES.privacy),
  );
  const [savedSnapshot, setSavedSnapshot] = useState(() =>
    serialize(DEFAULT_LEGAL_PAGES.privacy),
  );
  const [loadedKey, setLoadedKey] = useState<LegalPageKey | null>(null);
  const [saving, setSaving] = useState(false);

  const loading = loadedKey !== selectedKey;

  useEffect(() => {
    let active = true;

    getLegalPage(selectedKey)
      .then((data) => {
        if (!active) return;
        const cloned = cloneLegalPage(data);
        setPage(cloned);
        setSavedSnapshot(serialize(cloned));
        setLoadedKey(selectedKey);
      })
      .catch((error: unknown) => {
        console.error("Yasal metin yükleme hatası:", error);
        if (!active) return;
        toast.error(
          "Yasal metin yüklenemedi",
          error instanceof Error ? error.message : undefined,
        );
      });

    return () => {
      active = false;
    };
  }, [selectedKey, toast]);

  const dirty = !loading && serialize(page) !== savedSnapshot;
  useUnsavedChangesGuard(dirty, confirm);

  async function selectPage(key: LegalPageKey) {
    if (key === selectedKey) return;
    if (dirty && !(await confirm(DISCARD_CONFIRM))) return;
    setSelectedKey(key);
  }

  function updatePageField(
    key: "eyebrow" | "title" | "description" | "lastUpdatedLabel",
    value: string,
  ) {
    setPage((current) => ({ ...current, [key]: value }));
  }

  function updateSection(sectionId: string, field: "title" | "body", value: string) {
    setPage((current) => ({
      ...current,
      sections: current.sections.map((section) =>
        section.id === sectionId ? { ...section, [field]: value } : section,
      ),
    }));
  }

  function addSection() {
    setPage((current) => ({
      ...current,
      sections: [
        ...current.sections,
        {
          id: createEditorId("legal"),
          title: `${current.sections.length + 1}. Yeni bölüm`,
          body: "",
        },
      ],
    }));
  }

  async function deleteSection(sectionId: string, title: string) {
    const ok = await confirm({
      title: `“${title || "Bu bölüm"}” silinsin mi?`,
      description: "Kaydedene kadar sitedeki metin değişmez.",
      confirmLabel: "Sil",
      tone: "danger",
    });
    if (!ok) return;
    setPage((current) => ({
      ...current,
      sections: current.sections.filter((section) => section.id !== sectionId),
    }));
  }

  function moveSection(index: number, direction: -1 | 1) {
    setPage((current) => ({
      ...current,
      sections: moveArrayItem(current.sections, index, index + direction),
    }));
  }

  function setLastUpdatedToday() {
    const label = new Intl.DateTimeFormat("tr-TR", {
      month: "long",
      year: "numeric",
    }).format(new Date());
    updatePageField("lastUpdatedLabel", `Son güncelleme: ${label}`);
  }

  async function handleDiscard() {
    if (!(await confirm(DISCARD_CONFIRM))) return;
    setPage(cloneLegalPage(JSON.parse(savedSnapshot) as LegalPageDocument));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || loading) return;

    const title = page.title.trim();
    if (!title) {
      toast.error("Sayfa başlığı zorunlu");
      return;
    }

    const sections = page.sections
      .map((section) => ({
        ...section,
        title: section.title.trim(),
        body: section.body.trim(),
      }))
      .filter((section) => section.title.length > 0 || section.body.length > 0);

    if (sections.length === 0) {
      toast.error(
        "En az bir bölüm gerekli",
        "Tüm bölümler boş kalırsa site varsayılan metni gösterir.",
      );
      return;
    }

    const cleanedPage: LegalPageDocument = {
      ...page,
      eyebrow: page.eyebrow.trim(),
      title,
      description: page.description.trim(),
      lastUpdatedLabel: page.lastUpdatedLabel.trim(),
      sections,
    };

    setSaving(true);
    try {
      await saveLegalPage(cleanedPage);
      const cloned = cloneLegalPage(cleanedPage);
      setPage(cloned);
      setSavedSnapshot(serialize(cloned));
      toast.success(`${LEGAL_PAGE_LABELS[page.key]} kaydedildi`);
    } catch (error: unknown) {
      console.error("Yasal metin kayıt hatası:", error);
      toast.error(
        "Yasal metin kaydedilemedi",
        error instanceof Error ? error.message : undefined,
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {dialog}
      <PageHeader
        eyebrow="İÇERİK"
        title="Yasal metinler"
        description="Gizlilik, KVKK, çerez ve kullanım koşulları sayfalarını düzenle. Metinleri değiştirdiğinde güncelleme tarihini de yenilemeyi unutma."
        actions={
          <a
            className="admin-secondary-button"
            href={PUBLIC_PATHS[selectedKey]}
            target="_blank"
            rel="noreferrer"
          >
            <Icon name="external-link" size={15} />
            Sitede gör
          </a>
        }
      />

      <div className={styles.stack}>
      <Tabs
        id="yasal-metin"
        ariaLabel="Yasal sayfalar"
        variant="pill"
        items={PAGE_KEYS.map((key) => ({
          value: key,
          label: LEGAL_PAGE_LABELS[key],
          icon: TAB_ICONS[key],
        }))}
        value={selectedKey}
        onChange={(key) => void selectPage(key)}
      />

      <div
        role="tabpanel"
        id={`yasal-metin-panel-${selectedKey}`}
        aria-labelledby={`yasal-metin-tab-${selectedKey}`}
      >
        {loading ? (
          <EditorLoading label="Yasal metin yükleniyor" />
        ) : (
          <form className="admin-editor" onSubmit={handleSubmit} noValidate>
            <EditorCard
              title="Sayfa bilgileri"
              description="Sayfanın üstündeki başlık alanı."
            >
              <FieldGrid>
                <label className="admin-field">
                  <span>Üst küçük metin</span>
                  <input
                    value={page.eyebrow}
                    onChange={(event) => updatePageField("eyebrow", event.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <LabelWithCounter label="Sayfa başlığı *" value={page.title} max={70} />
                  <input
                    required
                    value={page.title}
                    onChange={(event) => updatePageField("title", event.target.value)}
                  />
                </label>
              </FieldGrid>
              <label className="admin-field">
                <LabelWithCounter label="Kısa açıklama" value={page.description} max={200} />
                <textarea
                  rows={3}
                  value={page.description}
                  onChange={(event) => updatePageField("description", event.target.value)}
                />
                <FieldHint>Başlığın altında ve arama sonuçlarında görünebilir.</FieldHint>
              </label>
              <label className="admin-field">
                <span>Güncelleme metni</span>
                <input
                  value={page.lastUpdatedLabel}
                  placeholder="Son güncelleme: Aralık 2026"
                  onChange={(event) => updatePageField("lastUpdatedLabel", event.target.value)}
                />
              </label>
              <div>
                <button
                  type="button"
                  className="admin-secondary-button"
                  onClick={setLastUpdatedToday}
                >
                  <Icon name="clock" size={15} />
                  Bu aya güncelle
                </button>
              </div>
            </EditorCard>

            <EditorCard
              title="Metin bölümleri"
              description="Her bölüm sayfada bir alt başlık olarak görünür. Paragrafları boş bir satırla ayır. Sırayı oklarla değiştirebilirsin."
            >
              {page.sections.length === 0 && (
                <Callout tone="warn">
                  Bölüm yok. Kaydetmek için en az bir bölüm ekle.
                </Callout>
              )}
              <RepeatableList>
                {page.sections.map((section, index) => (
                  <RepeatableItem
                    key={section.id}
                    index={index}
                    total={page.sections.length}
                    kind={`Bölüm · ${paragraphCount(section.body)} paragraf`}
                    title={section.title || "Başlıksız bölüm"}
                    onMove={(direction) => moveSection(index, direction)}
                    onRemove={() => void deleteSection(section.id, section.title)}
                    removeLabel="Sil"
                  >
                    <label className="admin-field">
                      <span>Bölüm başlığı</span>
                      <input
                        value={section.title}
                        onChange={(event) =>
                          updateSection(section.id, "title", event.target.value)
                        }
                      />
                    </label>
                    <label className="admin-field">
                      <span>İçerik</span>
                      <textarea
                        rows={8}
                        value={section.body}
                        onChange={(event) =>
                          updateSection(section.id, "body", event.target.value)
                        }
                      />
                    </label>
                  </RepeatableItem>
                ))}
              </RepeatableList>
              <AddItemButton label="Bölüm ekle" onClick={addSection} />
            </EditorCard>

            <SaveBar
              dirty={dirty}
              saving={saving}
              saveLabel="Metni kaydet"
              cleanHint={`${LEGAL_PAGE_LABELS[page.key]} sitede güncel.`}
              onDiscard={() => void handleDiscard()}
            />
          </form>
        )}
      </div>
      </div>
    </>
  );
}
