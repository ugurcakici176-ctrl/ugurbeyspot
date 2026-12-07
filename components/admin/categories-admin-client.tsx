"use client";

import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";

import { useCanDeleteRecords } from "@/components/admin/admin-form-utils";
import { reorder, useDragReorder } from "@/components/admin/catalog-reorder";
import {
  EmptyState,
  FilterChips,
  PageHeader,
  SearchInput,
  Sheet,
  Skeleton,
  SkeletonText,
  cx,
  useConfirm,
  useToast,
} from "@/components/admin/ui";
import Icon from "@/components/ui/icon";
import {
  createCategory,
  deleteCategory,
  getCategories,
  isCategorySlugAvailable,
  updateCategory,
} from "@/lib/categories";
import { CATEGORY_LIMITS, DEFAULT_SEO, ROUTES, STORAGE_PATHS } from "@/lib/constants";
import { getProducts } from "@/lib/products";
import { uploadImage } from "@/lib/storage";
import type { Category, CategoryFormValues, EntityStatus } from "@/lib/types";
import { createId, slugify } from "@/lib/utils";

import styles from "./catalog-admin.module.css";

const EMPTY_FORM: CategoryFormValues = {
  name: "",
  slug: "",
  description: "",
  status: "active",
  sortOrder: 0,
  seo: {
    ...DEFAULT_SEO,
    title: "",
    description: "",
    keywords: [],
  },
};

type Filter = "all" | EntityStatus;

function getErrorMessage(reason: unknown, fallback: string): string {
  return reason instanceof Error && reason.message ? reason.message : fallback;
}

export default function CategoriesAdminClient() {
  const canDelete = useCanDeleteRecords();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();

  const [categories, setCategories] = useState<Category[]>([]);
  const [productCounts, setProductCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CategoryFormValues>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);

  const loadCategories = useCallback(async () => {
    try {
      const [data, products] = await Promise.all([
        getCategories({ includePassive: true }),
        getProducts({ includePassive: true }).catch(() => []),
      ]);
      setCategories(data);
      const counts: Record<string, number> = {};
      for (const product of products) {
        counts[product.categoryId] = (counts[product.categoryId] ?? 0) + 1;
      }
      setProductCounts(counts);
      setLoadError(null);
    } catch (reason: unknown) {
      console.error("Categories load error:", reason);
      setLoadError(getErrorMessage(reason, "Kategoriler yüklenemedi."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadCategories();
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [loadCategories]);

  const counts = useMemo(
    () => ({
      all: categories.length,
      active: categories.filter((item) => item.status === "active").length,
      passive: categories.filter((item) => item.status === "passive").length,
    }),
    [categories],
  );

  const visible = useMemo(() => {
    const value = search.trim().toLocaleLowerCase("tr-TR");
    return categories.filter((item) => {
      if (filter !== "all" && item.status !== filter) return false;
      if (!value) return true;
      return `${item.name} ${item.slug} ${item.description}`.toLocaleLowerCase("tr-TR").includes(value);
    });
  }, [categories, filter, search]);

  const canReorder = filter === "all" && !search.trim() && categories.length > 1;

  function markBusy(id: string, busy: boolean) {
    setBusyIds((current) => {
      const next = new Set(current);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  /* ---------- Sıralama ---------- */
  async function applyOrder(next: Category[]) {
    const previous = categories;
    const numbered = next.map((item, index) => ({ ...item, sortOrder: index }));
    const changed = numbered.filter(
      (item) => previous.find((old) => old.id === item.id)?.sortOrder !== item.sortOrder,
    );
    setCategories(numbered);
    if (changed.length === 0) return;
    try {
      await Promise.all(changed.map((item) => updateCategory(item.id, { sortOrder: item.sortOrder })));
      toast.success("Sıralama kaydedildi");
    } catch (reason: unknown) {
      console.error("Category order error:", reason);
      setCategories(previous);
      toast.error("Sıralama kaydedilemedi", getErrorMessage(reason, "Bilinmeyen hata"));
    }
  }

  function move(from: number, to: number) {
    if (!canReorder) return;
    void applyOrder(reorder(categories, from, to));
  }

  const drag = useDragReorder(move, canReorder);

  /* ---------- Durum ---------- */
  async function toggleStatus(category: Category) {
    const status: EntityStatus = category.status === "active" ? "passive" : "active";
    markBusy(category.id, true);
    setCategories((current) => current.map((item) => (item.id === category.id ? { ...item, status } : item)));
    try {
      await updateCategory(category.id, { status });
      toast.success(status === "active" ? "Kategori yayında" : "Kategori gizlendi", category.name);
    } catch (reason: unknown) {
      setCategories((current) =>
        current.map((item) => (item.id === category.id ? { ...item, status: category.status } : item)),
      );
      toast.error("Durum değiştirilemedi", getErrorMessage(reason, "Bilinmeyen hata"));
    } finally {
      markBusy(category.id, false);
    }
  }

  /* ---------- Silme ---------- */
  async function handleDelete(category: Category) {
    const productCount = productCounts[category.id] ?? 0;
    if (productCount > 0) {
      toast.error(
        "Bu kategori silinemez",
        `${productCount} ürün bağlı. Önce ürünleri başka bir kategoriye taşı ya da sil.`,
      );
      return;
    }
    const ok = await confirm({
      title: "Kategori silinsin mi?",
      description: (
        <>
          <strong>{category.name}</strong> kalıcı olarak silinecek. Bu işlem geri alınamaz.
        </>
      ),
      confirmLabel: "Kalıcı olarak sil",
      tone: "danger",
    });
    if (!ok) return;

    markBusy(category.id, true);
    try {
      await deleteCategory(category.id);
      if (editingId === category.id) closeSheet();
      toast.success("Kategori silindi", category.name);
      await loadCategories();
    } catch (reason: unknown) {
      console.error("Category delete error:", reason);
      toast.error("Kategori silinemedi", getErrorMessage(reason, "Bilinmeyen hata"));
    } finally {
      markBusy(category.id, false);
    }
  }

  /* ---------- Form ---------- */
  function openNew() {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      sortOrder: categories.reduce((max, item) => Math.max(max, item.sortOrder + 1), 0),
    });
    setFormError(null);
    setSubmitted(false);
    setSheetOpen(true);
  }

  function openEdit(category: Category) {
    setEditingId(category.id);
    setForm({
      name: category.name,
      slug: category.slug,
      description: category.description ?? "",
      image: category.image,
      status: category.status,
      sortOrder: category.sortOrder,
      seo: { ...EMPTY_FORM.seo, ...(category.seo ?? {}) },
    });
    setFormError(null);
    setSubmitted(false);
    setSheetOpen(true);
  }

  function closeSheet() {
    if (saving || uploadPct !== null) return;
    setSheetOpen(false);
  }

  const nameError = !form.name.trim()
    ? "Kategori adı zorunlu."
    : form.name.trim().length > CATEGORY_LIMITS.nameMaxLength
      ? `En fazla ${CATEGORY_LIMITS.nameMaxLength} karakter.`
      : null;
  const slugValue = slugify(form.slug || form.name);
  const slugError = form.name.trim() && !slugValue ? "Geçerli bir bağlantı oluşturulamadı." : null;

  async function handleImage(file: File | undefined) {
    if (!file) return;
    setUploadPct(0);
    try {
      const image = await uploadImage(
        file,
        STORAGE_PATHS.categories,
        `${form.name || "Ürün"} kategorisi`,
        0,
        ({ percent }) => setUploadPct(percent),
      );
      setForm((current) => ({ ...current, image }));
      toast.success("Görsel yüklendi", "Kaydet ile kategoriye eklenir.");
    } catch (reason: unknown) {
      toast.error("Görsel yüklenemedi", getErrorMessage(reason, "Bilinmeyen hata"));
    } finally {
      setUploadPct(null);
    }
  }

  async function handleSubmit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (saving || uploadPct !== null) return;
    setSubmitted(true);
    setFormError(null);
    if (nameError || slugError) return;

    setSaving(true);
    try {
      const name = form.name.trim();
      const slug = slugValue;
      const available = await isCategorySlugAvailable(slug, editingId || undefined);
      if (!available) throw new Error("Bu kategori bağlantısı kullanımda.");

      const normalizedForm: CategoryFormValues = {
        ...form,
        name,
        slug,
        description: form.description.trim(),
        seo: {
          ...form.seo,
          title: form.seo.title.trim() || `${name} | Konya İkinci El ve Spot Ürünler`,
          description: form.seo.description.trim() || form.description.trim(),
          keywords:
            form.seo.keywords.length > 0
              ? form.seo.keywords
              : [
                  `${name} Konya`,
                  `ikinci el ${name.toLocaleLowerCase("tr-TR")}`,
                  `spot ${name.toLocaleLowerCase("tr-TR")}`,
                  "Uğur Bey Spot",
                ],
        },
      };

      if (editingId) {
        await updateCategory(editingId, normalizedForm);
        toast.success("Kategori güncellendi", name);
      } else {
        await createCategory(normalizedForm);
        toast.success("Kategori oluşturuldu", name);
      }
      setSheetOpen(false);
      await loadCategories();
    } catch (reason: unknown) {
      console.error("Category save error:", reason);
      setFormError(getErrorMessage(reason, "Kategori kaydedilemedi."));
    } finally {
      setSaving(false);
    }
  }

  const editing = editingId ? categories.find((item) => item.id === editingId) : null;

  return (
    <>
      {dialog}

      <PageHeader
        eyebrow="KATALOG"
        title="Kategoriler"
        description="Ürün gruplarını düzenle, sırala ve sitede göster ya da gizle."
        actions={
          <button type="button" className="admin-primary-button" onClick={openNew}>
            <Icon name="plus" size={18} /> Yeni kategori
          </button>
        }
      />

      {(categories.length > 0 || loading) && (
        <div className={styles.toolbar}>
          <SearchInput value={search} onChange={setSearch} placeholder="Kategori ara" />
          <FilterChips<Filter>
            ariaLabel="Duruma göre filtrele"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "Tümü", count: counts.all },
              { value: "active", label: "Aktif", count: counts.active },
              { value: "passive", label: "Pasif", count: counts.passive },
            ]}
          />
        </div>
      )}

      {categories.length > 1 && (
        <p className={styles.hint}>
          <Icon name="layers" size={14} />
          {canReorder
            ? "Sitede bu sırayla görünür. Kartları sürükle ya da oklarla sırala."
            : "Sıralamak için filtreyi ve aramayı temizle."}
        </p>
      )}

      {loading ? (
        <ul className={styles.grid}>
          {Array.from({ length: 6 }, (_, index) => (
            <li key={index} className={styles.card}>
              <Skeleton height={140} radius={0} />
              <div className={styles.body}>
                <SkeletonText lines={2} />
              </div>
            </li>
          ))}
        </ul>
      ) : loadError ? (
        <EmptyState
          tone="error"
          icon="alert-circle"
          title="Kategoriler yüklenemedi"
          description={loadError}
          action={
            <button type="button" className="admin-secondary-button" onClick={() => void loadCategories()}>
              <Icon name="refresh" size={16} /> Tekrar dene
            </button>
          }
        />
      ) : categories.length === 0 ? (
        <EmptyState
          icon="tag"
          title="Henüz kategori yok"
          description="Buzdolabı, koltuk takımı gibi kategoriler oluştur; ürünleri bunlara bağla."
          action={
            <button type="button" className="admin-primary-button" onClick={openNew}>
              <Icon name="plus" size={17} /> İlk kategoriyi ekle
            </button>
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon="search"
          title="Eşleşen kategori yok"
          description="Aramayı ya da filtreyi değiştir."
          action={
            <button
              type="button"
              className="admin-secondary-button"
              onClick={() => {
                setSearch("");
                setFilter("all");
              }}
            >
              Filtreleri temizle
            </button>
          }
        />
      ) : (
        <ul className={styles.grid} aria-label="Kategoriler">
          {visible.map((category) => {
            const index = categories.findIndex((item) => item.id === category.id);
            const busy = busyIds.has(category.id);
            const productCount = productCounts[category.id] ?? 0;
            return (
              <li
                key={category.id}
                className={cx(
                  styles.card,
                  category.status === "passive" && styles.cardPassive,
                  drag.dragIndex === index && styles.cardDragging,
                  drag.overIndex === index && drag.dragIndex !== index && styles.cardOver,
                )}
                {...drag.itemProps(index)}
              >
                <button
                  type="button"
                  className={styles.media}
                  onClick={() => openEdit(category)}
                  aria-label={`${category.name} düzenle`}
                >
                  {category.image?.url ? (
                    <img src={category.image.url} alt="" loading="lazy" />
                  ) : (
                    <span className={styles.mediaEmpty}>
                      <Icon name="image" size={22} />
                      Görsel yok
                    </span>
                  )}
                  <span className={styles.order}>{index + 1}</span>
                </button>
                <div className={styles.body}>
                  <h3 title={category.name}>{category.name}</h3>
                  <span className={styles.meta}>
                    <code>/{category.slug}</code>
                    <span>· {productCount} ürün</span>
                  </span>
                  {category.description && <p className={styles.desc}>{category.description}</p>}
                </div>
                <div className={styles.foot}>
                  <label className={styles.toggle}>
                    <input
                      type="checkbox"
                      checked={category.status === "active"}
                      disabled={busy}
                      onChange={() => void toggleStatus(category)}
                      aria-label={`${category.name} sitede görünsün`}
                    />
                    <span className={styles.toggleTrack} aria-hidden="true" />
                    {category.status === "active" ? "Aktif" : "Pasif"}
                  </label>
                  <div>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      disabled={!canReorder || index === 0}
                      aria-label="Bir öne al"
                      title="Bir öne al"
                      onClick={() => move(index, index - 1)}
                    >
                      <Icon name="chevron-down" size={16} className={styles.flip} />
                    </button>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      disabled={!canReorder || index === categories.length - 1}
                      aria-label="Bir geri al"
                      title="Bir geri al"
                      onClick={() => move(index, index + 1)}
                    >
                      <Icon name="chevron-down" size={16} />
                    </button>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      aria-label={`${category.name} düzenle`}
                      title="Düzenle"
                      onClick={() => openEdit(category)}
                    >
                      <Icon name="edit" size={16} />
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        className={cx(styles.iconBtn, styles.iconBtnDanger)}
                        aria-label={`${category.name} sil`}
                        title={productCount > 0 ? `${productCount} ürün bağlı` : "Sil"}
                        disabled={busy}
                        onClick={() => void handleDelete(category)}
                      >
                        <Icon name="trash" size={16} />
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Sheet
        open={sheetOpen}
        onClose={closeSheet}
        title={editingId ? "Kategoriyi düzenle" : "Yeni kategori"}
        description={editing ? `/${editing.slug} · ${productCounts[editing.id] ?? 0} ürün` : "Ad, görsel ve açıklama gir."}
        footer={
          <div className={styles.sheetFooter}>
            {editing && (
              <a className="admin-secondary-button" href={ROUTES.category(editing.slug)} target="_blank" rel="noreferrer">
                <Icon name="external-link" size={15} /> Sitede gör
              </a>
            )}
            <div>
              <button type="button" className="admin-secondary-button" onClick={closeSheet} disabled={saving}>
                Vazgeç
              </button>
              <button
                type="button"
                className="admin-primary-button"
                disabled={saving || uploadPct !== null}
                onClick={() => void handleSubmit()}
              >
                <Icon name="save" size={16} />
                {saving ? "Kaydediliyor…" : editingId ? "Kaydet" : "Oluştur"}
              </button>
            </div>
          </div>
        }
      >
        <form className={styles.form} onSubmit={(event) => void handleSubmit(event)} noValidate>
          {formError && (
            <div className="admin-notice admin-notice--error" role="alert">
              {formError}
            </div>
          )}

          <label className="admin-field">
            <span>Kategori adı *</span>
            <input
              value={form.name}
              autoFocus={!editingId}
              aria-invalid={Boolean(submitted && nameError)}
              placeholder="Örn. Buzdolabı"
              onChange={(event) => {
                const name = event.target.value;
                setForm((current) => ({ ...current, name, slug: editingId ? current.slug : slugify(name) }));
              }}
            />
            {submitted && nameError && <small className={styles.error}>{nameError}</small>}
          </label>

          <label className="admin-field">
            <span>Bağlantı (slug)</span>
            <input
              value={form.slug}
              placeholder={slugify(form.name) || "kategori-adi"}
              onChange={(event) => setForm((current) => ({ ...current, slug: event.target.value }))}
              onBlur={() => setForm((current) => ({ ...current, slug: slugify(current.slug) }))}
            />
            {submitted && slugError ? (
              <small className={styles.error}>{slugError}</small>
            ) : (
              <small>Sitede: /kategori/{slugValue || "…"}</small>
            )}
          </label>

          <div className="admin-field">
            <span>Kategori görseli</span>
            <div className={styles.imageBox}>
              {form.image?.url ? (
                <div className={styles.imagePreview}>
                  <img src={form.image.url} alt={form.image.alt || form.name} />
                  {uploadPct !== null && (
                    <>
                      <span className={styles.progressLabel}>%{uploadPct}</span>
                      <span className={styles.progress}>
                        <span style={{ width: `${uploadPct}%` }} />
                      </span>
                    </>
                  )}
                </div>
              ) : (
                <label className={styles.imageEmpty}>
                  {uploadPct !== null ? (
                    <>
                      <span>Yükleniyor… %{uploadPct}</span>
                      <span className={styles.progress}>
                        <span style={{ width: `${uploadPct}%` }} />
                      </span>
                    </>
                  ) : (
                    <>
                      <Icon name="upload" size={20} />
                      <span>Görsel seç (JPG, PNG, WebP · en fazla 10 MB)</span>
                    </>
                  )}
                  <input
                    className={styles.fileInput}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    disabled={uploadPct !== null}
                    onChange={(event) => {
                      void handleImage(event.target.files?.[0]);
                      event.target.value = "";
                    }}
                  />
                </label>
              )}
              {form.image?.url && (
                <div className={styles.imageActions}>
                  <label className={cx("admin-secondary-button", styles.fileButton)}>
                    <Icon name="upload" size={15} /> Değiştir
                    <input
                      className={styles.fileInput}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      disabled={uploadPct !== null}
                      onChange={(event) => {
                        void handleImage(event.target.files?.[0]);
                        event.target.value = "";
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className="admin-secondary-button"
                    disabled={uploadPct !== null}
                    onClick={() => setForm((current) => ({ ...current, image: undefined }))}
                  >
                    <Icon name="trash" size={15} /> Kaldır
                  </button>
                </div>
              )}
              <input
                type="url"
                aria-label="Görsel adresi"
                placeholder="ya da görsel adresi: /images/categories/ornek.jpg"
                value={form.image?.url || ""}
                onChange={(event) => {
                  const url = event.target.value.trim();
                  setForm((current) => ({
                    ...current,
                    image: url
                      ? {
                          id: current.image?.id || createId(),
                          url,
                          storagePath: current.image?.url === url ? current.image.storagePath : "",
                          alt: current.image?.alt || `${current.name} kategorisi`,
                          sortOrder: 0,
                        }
                      : undefined,
                  }));
                }}
              />
            </div>
          </div>

          <label className="admin-field">
            <span>Açıklama</span>
            <textarea
              rows={3}
              value={form.description}
              placeholder="Kategori sayfasının üstünde görünen kısa metin"
              onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
            />
            <small>
              {form.description.length}/{CATEGORY_LIMITS.descriptionMaxLength}
            </small>
          </label>

          <label className="admin-switch">
            <input
              type="checkbox"
              checked={form.status === "active"}
              onChange={(event) =>
                setForm((current) => ({ ...current, status: event.target.checked ? "active" : "passive" }))
              }
            />
            <span />
            <div>
              <strong>Sitede göster</strong>
              <small>Pasif kategoriler menüde ve listelerde görünmez.</small>
            </div>
          </label>

          <div className={styles.section}>
            <h3>SEO (isteğe bağlı)</h3>
            <p className={styles.sectionNote}>Boş bırakırsan ad ve açıklamadan otomatik oluşur.</p>
            <label className="admin-field">
              <span>SEO başlığı</span>
              <input
                value={form.seo.title}
                placeholder={form.name ? `${form.name} | Konya İkinci El ve Spot Ürünler` : ""}
                onChange={(event) =>
                  setForm((current) => ({ ...current, seo: { ...current.seo, title: event.target.value } }))
                }
              />
              <small>{form.seo.title.length}/60</small>
            </label>
            <label className="admin-field">
              <span>SEO açıklaması</span>
              <textarea
                rows={2}
                value={form.seo.description}
                placeholder={form.description}
                onChange={(event) =>
                  setForm((current) => ({ ...current, seo: { ...current.seo, description: event.target.value } }))
                }
              />
              <small>{form.seo.description.length}/155</small>
            </label>
          </div>
          <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
        </form>
      </Sheet>
    </>
  );
}
