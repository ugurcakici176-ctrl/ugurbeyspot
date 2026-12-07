"use client";

import { type FormEvent, type ReactNode, useCallback, useEffect, useMemo, useState } from "react";

import { useCanDeleteRecords } from "@/components/admin/admin-form-utils";
import { reorder, useDragReorder } from "@/components/admin/catalog-reorder";
import {
  EmptyState,
  FilterChips,
  PageHeader,
  Sheet,
  Skeleton,
  SkeletonText,
  cx,
  useConfirm,
  useToast,
} from "@/components/admin/ui";
import Icon from "@/components/ui/icon";
import { createBanner, deleteBanner, getBanners, updateBanner } from "@/lib/banners";
import { ROUTES, STORAGE_PATHS } from "@/lib/constants";
import { uploadImage } from "@/lib/storage";
import type { CampaignBanner, EntityStatus, ImageAsset } from "@/lib/types";

import styles from "./catalog-admin.module.css";

interface BannerFormState {
  title: string;
  description: string;
  buttonLabel: string;
  buttonHref: string;
  status: EntityStatus;
  sortOrder: number;
  desktopImage?: ImageAsset;
  mobileImage?: ImageAsset;
}

const EMPTY_FORM: BannerFormState = {
  title: "",
  description: "",
  buttonLabel: "Ürünleri İncele",
  buttonHref: "/urunler",
  status: "active",
  sortOrder: 0,
};

type Filter = "all" | EntityStatus;
type ImageSlot = "desktopImage" | "mobileImage";

const QUICK_LINKS = [
  { label: "Ürünler", href: ROUTES.products },
  { label: "Eşyanı sat", href: "/esyani-sat" },
  { label: "İletişim", href: ROUTES.contact },
];

function getErrorMessage(reason: unknown, fallback: string): string {
  return reason instanceof Error && reason.message ? reason.message : fallback;
}

function BannerArt({
  banner,
  large,
  children,
  onClick,
}: {
  banner: Pick<BannerFormState, "title" | "description" | "buttonLabel" | "desktopImage">;
  large?: boolean;
  children?: ReactNode;
  onClick?: () => void;
}) {
  const content = (
    <>
      {banner.desktopImage?.url && <img src={banner.desktopImage.url} alt="" loading="lazy" />}
      {children}
      <span className={styles.bannerTitle}>{banner.title || "Kampanya başlığı"}</span>
      {(banner.description || large) && (
        <span className={styles.bannerDesc}>{banner.description || "Kampanya açıklaması burada görünür."}</span>
      )}
      {banner.buttonLabel && <span className={styles.bannerBtn}>{banner.buttonLabel}</span>}
    </>
  );

  if (onClick) {
    return (
      <button type="button" className={styles.bannerArt} onClick={onClick} aria-label={`${banner.title} düzenle`}>
        {content}
      </button>
    );
  }
  return <div className={cx(styles.bannerArt, large && styles.bannerLarge)}>{content}</div>;
}

export default function BannersAdminClient() {
  const canDelete = useCanDeleteRecords();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();

  const [banners, setBanners] = useState<CampaignBanner[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<CampaignBanner | null>(null);
  const [form, setForm] = useState<BannerFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<{ slot: ImageSlot; pct: number } | null>(null);

  const loadBanners = useCallback(async (): Promise<void> => {
    try {
      setBanners(await getBanners(true));
      setLoadError(null);
    } catch (error) {
      console.error("Bannerlar yüklenemedi:", error);
      setLoadError(getErrorMessage(error, "Bannerlar yüklenirken bir hata oluştu."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadBanners();
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [loadBanners]);

  const counts = useMemo(
    () => ({
      all: banners.length,
      active: banners.filter((item) => item.status === "active").length,
      passive: banners.filter((item) => item.status === "passive").length,
    }),
    [banners],
  );

  // Ana sayfada sıradaki ilk aktif banner gösterilir.
  const liveId = banners.find((item) => item.status === "active")?.id ?? null;
  const visible = banners.filter((item) => filter === "all" || item.status === filter);
  const canReorder = filter === "all" && banners.length > 1;

  function markBusy(id: string, busy: boolean) {
    setBusyIds((current) => {
      const next = new Set(current);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  /* ---------- Sıralama ---------- */
  async function applyOrder(next: CampaignBanner[]) {
    const previous = banners;
    const numbered = next.map((item, index) => ({ ...item, sortOrder: index }));
    const changed = numbered.filter(
      (item) => previous.find((old) => old.id === item.id)?.sortOrder !== item.sortOrder,
    );
    setBanners(numbered);
    if (changed.length === 0) return;
    try {
      await Promise.all(changed.map((item) => updateBanner(item.id, { sortOrder: item.sortOrder })));
      toast.success("Sıralama kaydedildi");
    } catch (reason: unknown) {
      console.error("Banner order error:", reason);
      setBanners(previous);
      toast.error("Sıralama kaydedilemedi", getErrorMessage(reason, "Bilinmeyen hata"));
    }
  }

  function move(from: number, to: number) {
    if (!canReorder) return;
    void applyOrder(reorder(banners, from, to));
  }

  const drag = useDragReorder(move, canReorder);

  /* ---------- Durum ---------- */
  async function toggleStatus(banner: CampaignBanner) {
    const status: EntityStatus = banner.status === "active" ? "passive" : "active";
    markBusy(banner.id, true);
    setBanners((current) => current.map((item) => (item.id === banner.id ? { ...item, status } : item)));
    try {
      await updateBanner(banner.id, { status });
      toast.success(status === "active" ? "Banner yayında" : "Banner gizlendi", banner.title);
    } catch (reason: unknown) {
      setBanners((current) =>
        current.map((item) => (item.id === banner.id ? { ...item, status: banner.status } : item)),
      );
      toast.error("Durum değiştirilemedi", getErrorMessage(reason, "Bilinmeyen hata"));
    } finally {
      markBusy(banner.id, false);
    }
  }

  async function handleDelete(banner: CampaignBanner) {
    const ok = await confirm({
      title: "Banner silinsin mi?",
      description: (
        <>
          <strong>{banner.title}</strong> kalıcı olarak silinecek. Bu işlem geri alınamaz.
        </>
      ),
      confirmLabel: "Kalıcı olarak sil",
      tone: "danger",
    });
    if (!ok) return;
    markBusy(banner.id, true);
    try {
      await deleteBanner(banner.id);
      if (editing?.id === banner.id) setSheetOpen(false);
      setBanners((current) => current.filter((item) => item.id !== banner.id));
      toast.success("Banner silindi", banner.title);
    } catch (error) {
      console.error("Banner silinemedi:", error);
      toast.error("Banner silinemedi", getErrorMessage(error, "Bilinmeyen hata"));
    } finally {
      markBusy(banner.id, false);
    }
  }

  /* ---------- Form ---------- */
  function openNew() {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      sortOrder: banners.reduce((max, item) => Math.max(max, item.sortOrder + 1), 0),
    });
    setFormError(null);
    setSubmitted(false);
    setSheetOpen(true);
  }

  function openEdit(banner: CampaignBanner) {
    setEditing(banner);
    setForm({
      title: banner.title,
      description: banner.description ?? "",
      buttonLabel: banner.button?.label ?? "",
      buttonHref: banner.button?.href ?? "",
      status: banner.status,
      sortOrder: banner.sortOrder,
      desktopImage: banner.desktopImage,
      mobileImage: banner.mobileImage,
    });
    setFormError(null);
    setSubmitted(false);
    setSheetOpen(true);
  }

  function closeSheet() {
    if (saving || uploading) return;
    setSheetOpen(false);
  }

  const titleError = !form.title.trim() ? "Banner başlığı zorunlu." : null;
  const href = form.buttonHref.trim();
  const hrefError =
    href && !href.startsWith("/") && !/^https?:\/\//i.test(href) && !href.startsWith("#")
      ? "Bağlantı / ile ya da https:// ile başlamalı."
      : form.buttonLabel.trim() && !href
        ? "Buton yazısı varsa bağlantı da gerekli."
        : null;

  async function handleImage(slot: ImageSlot, file: File | undefined) {
    if (!file) return;
    setUploading({ slot, pct: 0 });
    try {
      const image = await uploadImage(
        file,
        STORAGE_PATHS.banners,
        form.title || "Kampanya bannerı",
        0,
        ({ percent }) => setUploading({ slot, pct: percent }),
      );
      setForm((current) => ({ ...current, [slot]: image }));
      toast.success("Görsel yüklendi", "Kaydet ile bannera eklenir.");
    } catch (reason: unknown) {
      toast.error("Görsel yüklenemedi", getErrorMessage(reason, "Bilinmeyen hata"));
    } finally {
      setUploading(null);
    }
  }

  async function handleSubmit(event?: FormEvent<HTMLFormElement>): Promise<void> {
    event?.preventDefault();
    if (saving || uploading) return;
    setSubmitted(true);
    setFormError(null);
    if (titleError || hrefError) return;

    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        button: {
          label: form.buttonLabel.trim(),
          href,
          target: "_self" as const,
        },
        status: form.status,
        sortOrder: form.sortOrder,
        desktopImage: form.desktopImage,
        mobileImage: form.mobileImage,
      };

      if (editing) {
        await updateBanner(editing.id, payload);
        toast.success("Banner güncellendi", payload.title);
      } else {
        await createBanner(payload);
        toast.success("Banner oluşturuldu", payload.title);
      }
      setSheetOpen(false);
      await loadBanners();
    } catch (error) {
      console.error("Banner kaydedilemedi:", error);
      setFormError(getErrorMessage(error, "Banner kaydedilirken bir hata oluştu."));
    } finally {
      setSaving(false);
    }
  }

  function imageField(slot: ImageSlot, label: string, note: string) {
    const image = form[slot];
    const busy = uploading?.slot === slot;
    const progress = busy && uploading && (
      <>
        <span className={styles.progressLabel}>%{uploading.pct}</span>
        <span className={styles.progress}>
          <span style={{ width: `${uploading.pct}%` }} />
        </span>
      </>
    );
    const input = (
      <input
        className={styles.fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        disabled={Boolean(uploading)}
        onChange={(event) => {
          void handleImage(slot, event.target.files?.[0]);
          event.target.value = "";
        }}
      />
    );

    return (
      <div className="admin-field">
        <span>{label}</span>
        <div className={styles.imageBox}>
          {image?.url ? (
            <>
              <div className={cx(styles.imagePreview, slot === "mobileImage" && styles.imagePreviewTall)}>
                <img src={image.url} alt={image.alt || form.title} />
                {progress}
              </div>
              <div className={styles.imageActions}>
                <label className={cx("admin-secondary-button", styles.fileButton)}>
                  <Icon name="upload" size={15} /> Değiştir
                  {input}
                </label>
                <button
                  type="button"
                  className="admin-secondary-button"
                  disabled={Boolean(uploading)}
                  onClick={() => setForm((current) => ({ ...current, [slot]: undefined }))}
                >
                  <Icon name="trash" size={15} /> Kaldır
                </button>
              </div>
            </>
          ) : (
            <label className={styles.imageEmpty}>
              {busy ? (
                <>
                  <span>Yükleniyor… %{uploading?.pct}</span>
                  <span className={styles.progress}>
                    <span style={{ width: `${uploading?.pct ?? 0}%` }} />
                  </span>
                </>
              ) : (
                <>
                  <Icon name="upload" size={20} />
                  <span>Görsel seç</span>
                </>
              )}
              {input}
            </label>
          )}
          <small>{note}</small>
        </div>
      </div>
    );
  }

  return (
    <>
      {dialog}

      <PageHeader
        eyebrow="İÇERİK"
        title="Kampanya bannerları"
        description="Ana sayfadaki kampanya alanının metnini, görselini ve bağlantısını yönet."
        actions={
          <button type="button" className="admin-primary-button" onClick={openNew}>
            <Icon name="plus" size={18} /> Yeni banner
          </button>
        }
      />

      {banners.length > 0 && (
        <div className={styles.toolbar}>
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

      {banners.length > 0 && (
        <p className={styles.hint}>
          <Icon name="sparkles" size={14} />
          Ana sayfada sıradaki ilk aktif banner gösterilir.
          {canReorder ? " Sürükleyerek ya da oklarla sırala." : ""}
        </p>
      )}

      {loading ? (
        <ul className={cx(styles.grid, styles.gridWide)}>
          {Array.from({ length: 3 }, (_, index) => (
            <li key={index} className={styles.card}>
              <Skeleton height={150} radius={0} />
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
          title="Bannerlar yüklenemedi"
          description={loadError}
          action={
            <button type="button" className="admin-secondary-button" onClick={() => void loadBanners()}>
              <Icon name="refresh" size={16} /> Tekrar dene
            </button>
          }
        />
      ) : banners.length === 0 ? (
        <EmptyState
          icon="megaphone"
          title="Henüz banner yok"
          description="Kampanya ya da duyuru için bir banner oluştur; ana sayfada öne çıksın."
          action={
            <button type="button" className="admin-primary-button" onClick={openNew}>
              <Icon name="plus" size={17} /> İlk bannerı ekle
            </button>
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon="search"
          title="Bu filtrede banner yok"
          action={
            <button type="button" className="admin-secondary-button" onClick={() => setFilter("all")}>
              Tümünü göster
            </button>
          }
        />
      ) : (
        <ul className={cx(styles.grid, styles.gridWide)} aria-label="Bannerlar">
          {visible.map((banner) => {
            const index = banners.findIndex((item) => item.id === banner.id);
            const busy = busyIds.has(banner.id);
            return (
              <li
                key={banner.id}
                className={cx(
                  styles.card,
                  banner.status === "passive" && styles.cardPassive,
                  drag.dragIndex === index && styles.cardDragging,
                  drag.overIndex === index && drag.dragIndex !== index && styles.cardOver,
                )}
                {...drag.itemProps(index)}
              >
                <BannerArt
                  banner={{
                    title: banner.title,
                    description: banner.description,
                    buttonLabel: banner.button?.label ?? "",
                    desktopImage: banner.desktopImage,
                  }}
                  onClick={() => openEdit(banner)}
                >
                  <span className={styles.order}>{index + 1}</span>
                  {banner.id === liveId && (
                    <span className={styles.ribbon}>
                      <Icon name="eye" size={12} /> Sitede
                    </span>
                  )}
                </BannerArt>
                <div className={styles.body}>
                  <span className={styles.meta}>
                    <Icon name="link" size={12} />
                    <code>{banner.button?.href || "Bağlantı yok"}</code>
                    {!banner.desktopImage && <span>· Görselsiz</span>}
                  </span>
                </div>
                <div className={styles.foot}>
                  <label className={styles.toggle}>
                    <input
                      type="checkbox"
                      checked={banner.status === "active"}
                      disabled={busy}
                      onChange={() => void toggleStatus(banner)}
                      aria-label={`${banner.title} sitede görünsün`}
                    />
                    <span className={styles.toggleTrack} aria-hidden="true" />
                    {banner.status === "active" ? "Aktif" : "Pasif"}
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
                      disabled={!canReorder || index === banners.length - 1}
                      aria-label="Bir geri al"
                      title="Bir geri al"
                      onClick={() => move(index, index + 1)}
                    >
                      <Icon name="chevron-down" size={16} />
                    </button>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      aria-label={`${banner.title} düzenle`}
                      title="Düzenle"
                      onClick={() => openEdit(banner)}
                    >
                      <Icon name="edit" size={16} />
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        className={cx(styles.iconBtn, styles.iconBtnDanger)}
                        aria-label={`${banner.title} sil`}
                        title="Sil"
                        disabled={busy}
                        onClick={() => void handleDelete(banner)}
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
        size="lg"
        title={editing ? "Bannerı düzenle" : "Yeni banner"}
        description="Başlık, açıklama, buton ve görsel."
        footer={
          <div className={styles.sheetFooter}>
            <div>
              <button type="button" className="admin-secondary-button" onClick={closeSheet} disabled={saving}>
                Vazgeç
              </button>
              <button
                type="button"
                className="admin-primary-button"
                disabled={saving || Boolean(uploading)}
                onClick={() => void handleSubmit()}
              >
                <Icon name="save" size={16} />
                {saving ? "Kaydediliyor…" : editing ? "Kaydet" : "Oluştur"}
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

          <BannerArt banner={form} large />

          <label className="admin-field">
            <span>Başlık *</span>
            <input
              value={form.title}
              autoFocus={!editing}
              aria-invalid={Boolean(submitted && titleError)}
              placeholder="Örn. Kış kampanyası: beyaz eşyada %20"
              onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
            />
            {submitted && titleError && <small className={styles.error}>{titleError}</small>}
          </label>

          <label className="admin-field">
            <span>Açıklama</span>
            <textarea
              rows={3}
              value={form.description}
              placeholder="Kampanyanın kısa açıklaması"
              onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
            />
          </label>

          <div className="admin-form-grid admin-form-grid--two">
            <label className="admin-field">
              <span>Buton yazısı</span>
              <input
                value={form.buttonLabel}
                placeholder="Ürünleri İncele"
                onChange={(event) => setForm((current) => ({ ...current, buttonLabel: event.target.value }))}
              />
            </label>
            <label className="admin-field">
              <span>Buton bağlantısı</span>
              <input
                value={form.buttonHref}
                placeholder="/urunler"
                aria-invalid={Boolean(submitted && hrefError)}
                onChange={(event) => setForm((current) => ({ ...current, buttonHref: event.target.value }))}
              />
              {submitted && hrefError ? (
                <small className={styles.error}>{hrefError}</small>
              ) : (
                <small>
                  Hızlı:{" "}
                  {QUICK_LINKS.map((link, index) => (
                    <span key={link.href}>
                      {index > 0 && " · "}
                      <button
                        type="button"
                        className={styles.linkButton}
                        onClick={() => setForm((current) => ({ ...current, buttonHref: link.href }))}
                      >
                        {link.label}
                      </button>
                    </span>
                  ))}
                </small>
              )}
            </label>
          </div>

          {imageField("desktopImage", "Banner görseli (masaüstü)", "Ana sayfada arka plan olarak kullanılır. Önerilen: 1600×700 px.")}
          {imageField("mobileImage", "Telefon görseli (isteğe bağlı)", "Dikey ekranlar için ayrı görsel. Önerilen: 900×1100 px.")}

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
              <strong>Aktif</strong>
              <small>Pasif bannerlar ana sayfada gösterilmez.</small>
            </div>
          </label>
          <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
        </form>
      </Sheet>
    </>
  );
}
