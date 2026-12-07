"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { useCanDeleteRecords } from "@/components/admin/admin-form-utils";
import {
  avatarTone,
  formatRelative,
  getInitials,
  normalizeSearch,
  useNow,
} from "@/components/admin/inbox-utils";
import styles from "@/components/admin/reviews-admin.module.css";
import { useAdminBadges } from "@/components/admin/shell/badges";
import {
  EmptyState,
  FilterChips,
  LoadMore,
  PageHeader,
  RequestStatusBadge,
  SearchInput,
  Skeleton,
  StatusBadge,
  cx,
  useConfirm,
  usePaged,
  useToast,
} from "@/components/admin/ui";
import Icon from "@/components/ui/icon";
import { ROUTES } from "@/lib/constants";
import { deleteProductReview, getProductReviews, updateProductReviewStatus } from "@/lib/product-reviews";
import { getProducts } from "@/lib/products";
import type { Product, ProductReview, ProductReviewStatus } from "@/lib/types";
import { formatDate } from "@/lib/utils";

type ReviewFilter = "all" | ProductReviewStatus;

const LONG_COMMENT = 220;
const LINK_PATTERN = /(https?:\/\/|www\.|\.com\b|\.net\b|\.org\b)/i;

const SUCCESS_TEXT: Record<ProductReviewStatus, string> = {
  approved: "Yorum yayında",
  rejected: "Yorum reddedildi",
  pending: "Yorum beklemeye alındı",
};

function errorText(reason: unknown): string | undefined {
  return reason instanceof Error && reason.message ? reason.message : undefined;
}

function Stars({ rating, size = 16 }: { rating: number; size?: number }) {
  const value = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <span className={styles.stars} role="img" aria-label={`5 üzerinden ${value} puan`}>
      {[1, 2, 3, 4, 5].map((index) => (
        <Icon
          key={index}
          name="star"
          size={size}
          className={index <= value ? styles.starOn : styles.starOff}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

export default function ReviewsAdminClient() {
  const canDelete = useCanDeleteRecords();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const { refresh: refreshBadges } = useAdminBadges();
  const nowMs = useNow();

  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [productsById, setProductsById] = useState<Map<string, Product>>(() => new Map());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [filter, setFilter] = useState<ReviewFilter>("pending");
  const [searchText, setSearchText] = useState("");
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [noteOpenIds, setNoteOpenIds] = useState<Set<string>>(() => new Set());
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [bulkBusy, setBulkBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getProductReviews("all")
      .then((items) => {
        if (!active) return;
        setReviews(items);
        setLoadError(null);
      })
      .catch((reason: unknown) => {
        if (active) setLoadError(errorText(reason) ?? "Yorumlar yüklenemedi.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  useEffect(() => {
    let active = true;
    void getProducts({ includePassive: true })
      .then((items) => {
        if (active) setProductsById(new Map(items.map((item) => [item.id, item])));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const reload = useCallback(() => {
    setLoading(true);
    setReloadKey((value) => value + 1);
  }, []);

  /* Sayılar */
  const counts = useMemo(() => {
    const approved = reviews.filter((item) => item.status === "approved");
    const average = approved.length
      ? approved.reduce((sum, item) => sum + (Number(item.rating) || 0), 0) / approved.length
      : 0;
    return {
      all: reviews.length,
      pending: reviews.filter((item) => item.status === "pending").length,
      approved: approved.length,
      rejected: reviews.filter((item) => item.status === "rejected").length,
      average,
    };
  }, [reviews]);

  const visible = useMemo(() => {
    const query = normalizeSearch(searchText);
    return reviews.filter((item) => {
      if (filter !== "all" && item.status !== filter) return false;
      if (!query) return true;
      return normalizeSearch([item.fullName, item.productTitle, item.comment, item.adminNote ?? ""].join(" ")).includes(
        query,
      );
    });
  }, [filter, reviews, searchText]);

  const paged = usePaged(visible, 24, `${filter}|${searchText}`);

  const selectablePending = visible.filter((item) => item.status === "pending");
  const selectedPending = selectablePending.filter((item) => selectedIds.has(item.id));
  const allSelected = selectablePending.length > 0 && selectedPending.length === selectablePending.length;

  /* Yardımcı set işlemleri */
  function toggleIn(setter: (update: (current: Set<string>) => Set<string>) => void, id: string, on?: boolean) {
    setter((current) => {
      const next = new Set(current);
      const shouldAdd = on ?? !next.has(id);
      if (shouldAdd) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function noteFor(review: ProductReview): string {
    return draftNotes[review.id] ?? review.adminNote ?? "";
  }

  /* İşlemler (iyimser) */
  async function changeStatus(review: ProductReview, status: ProductReviewStatus) {
    const note = noteFor(review);
    const previous = review;
    toggleIn(setBusyIds, review.id, true);
    toggleIn(setSelectedIds, review.id, false);
    setReviews((current) =>
      current.map((item) => (item.id === review.id ? { ...item, status, adminNote: note.trim() } : item)),
    );
    try {
      await updateProductReviewStatus(review.id, status, note);
      toast.success(SUCCESS_TEXT[status], `${review.fullName} · ${review.productTitle}`);
      refreshBadges();
    } catch (reason: unknown) {
      setReviews((current) => current.map((item) => (item.id === review.id ? previous : item)));
      toast.error("Durum güncellenemedi", errorText(reason));
    } finally {
      toggleIn(setBusyIds, review.id, false);
    }
  }

  async function saveNote(review: ProductReview) {
    const note = noteFor(review);
    toggleIn(setBusyIds, review.id, true);
    try {
      await updateProductReviewStatus(review.id, review.status, note);
      setReviews((current) => current.map((item) => (item.id === review.id ? { ...item, adminNote: note.trim() } : item)));
      toggleIn(setNoteOpenIds, review.id, false);
      toast.success("Not kaydedildi");
    } catch (reason: unknown) {
      toast.error("Not kaydedilemedi", errorText(reason));
    } finally {
      toggleIn(setBusyIds, review.id, false);
    }
  }

  async function removeReview(review: ProductReview) {
    const ok = await confirm({
      title: "Yorum silinsin mi?",
      description: `${review.fullName} adlı müşterinin "${review.productTitle}" yorumu kalıcı olarak silinir. Bu işlem geri alınamaz.`,
      confirmLabel: "Sil",
      tone: "danger",
    });
    if (!ok) return;
    const index = reviews.findIndex((item) => item.id === review.id);
    setReviews((current) => current.filter((item) => item.id !== review.id));
    toggleIn(setSelectedIds, review.id, false);
    try {
      await deleteProductReview(review.id);
      toast.success("Yorum silindi");
      refreshBadges();
    } catch (reason: unknown) {
      setReviews((current) => {
        const next = [...current];
        next.splice(Math.max(0, index), 0, review);
        return next;
      });
      toast.error("Silinemedi", errorText(reason));
    }
  }

  async function bulkChange(status: ProductReviewStatus) {
    const targets = selectedPending;
    if (targets.length === 0) return;
    if (status === "rejected") {
      const ok = await confirm({
        title: `${targets.length} yorum reddedilsin mi?`,
        description: "Reddedilen yorumlar sitede görünmez; istersen sonra yeniden onaylayabilirsin.",
        confirmLabel: "Reddet",
        tone: "danger",
      });
      if (!ok) return;
    }
    const ids = new Set(targets.map((item) => item.id));
    const before = new Map(targets.map((item) => [item.id, item]));
    setBulkBusy(true);
    setSelectedIds(new Set());
    setReviews((current) => current.map((item) => (ids.has(item.id) ? { ...item, status } : item)));
    const results = await Promise.allSettled(
      targets.map((item) => updateProductReviewStatus(item.id, status, noteFor(item))),
    );
    const failed = targets.filter((_, index) => results[index].status === "rejected");
    if (failed.length) {
      const failedIds = new Set(failed.map((item) => item.id));
      setReviews((current) => current.map((item) => (failedIds.has(item.id) ? (before.get(item.id) ?? item) : item)));
      toast.error(`${failed.length} yorum güncellenemedi`, "Tekrar deneyin.");
    }
    const done = targets.length - failed.length;
    if (done) toast.success(status === "approved" ? `${done} yorum yayında` : `${done} yorum reddedildi`);
    refreshBadges();
    setBulkBusy(false);
  }

  function toggleAll() {
    setSelectedIds(allSelected ? new Set() : new Set(selectablePending.map((item) => item.id)));
  }

  const filterOptions = [
    { value: "pending" as const, label: "Onay bekleyen", count: counts.pending, highlight: counts.pending > 0 },
    { value: "approved" as const, label: "Yayında", count: counts.approved },
    { value: "rejected" as const, label: "Reddedilen", count: counts.rejected },
    { value: "all" as const, label: "Tümü", count: counts.all },
  ];

  return (
    <>
      {dialog}

      <PageHeader
        eyebrow="ÜRÜN YORUMLARI"
        title="Yorum moderasyonu"
        description="Müşteri yorumları onaylanana kadar sitede görünmez. Onaylayın, reddedin ya da not bırakın."
        actions={
          <button type="button" className="admin-secondary-button" onClick={reload} disabled={loading}>
            <Icon name="refresh" size={16} /> Yenile
          </button>
        }
        meta={
          <div className={styles.meta}>
            {counts.approved > 0 && (
              <span className={styles.average}>
                <Stars rating={counts.average} size={14} />
                <strong>{counts.average.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}</strong>
                <span>ortalama · {counts.approved} yayında</span>
              </span>
            )}
            {counts.pending > 0 && (
              <StatusBadge tone="new" dot>
                {counts.pending} onay bekliyor
              </StatusBadge>
            )}
          </div>
        }
      />

      <div className={styles.toolbar}>
        <FilterChips ariaLabel="Yorum durumu" options={filterOptions} value={filter} onChange={setFilter} />
        <SearchInput
          className={styles.search}
          value={searchText}
          onChange={setSearchText}
          placeholder="Müşteri, ürün veya yorum ara"
          aria-label="Yorumlarda ara"
        />
      </div>

      {selectablePending.length > 0 && (
        <div className={cx(styles.bulkBar, selectedPending.length > 0 && styles.bulkBarActive)}>
          <label className={styles.checkLabel}>
            <input type="checkbox" checked={allSelected} onChange={toggleAll} disabled={bulkBusy} />
            <span>{selectedPending.length ? `${selectedPending.length} yorum seçili` : "Onay bekleyenlerin tümünü seç"}</span>
          </label>
          {selectedPending.length > 0 && (
            <div className={styles.bulkActions}>
              <button
                type="button"
                className="admin-secondary-button"
                onClick={() => void bulkChange("rejected")}
                disabled={bulkBusy}
              >
                Reddet
              </button>
              <button
                type="button"
                className="admin-primary-button"
                onClick={() => void bulkChange("approved")}
                disabled={bulkBusy}
              >
                <Icon name="check" size={16} /> Seçilenleri onayla
              </button>
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className={styles.grid}>
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className={styles.card}>
              <div className={styles.cardHead}>
                <Skeleton width={52} height={52} radius={12} />
                <div className={styles.skeletonLines}>
                  <Skeleton width="70%" height={14} />
                  <Skeleton width="40%" height={12} />
                </div>
              </div>
              <Skeleton width="100%" height={56} />
            </div>
          ))}
        </div>
      ) : loadError ? (
        <EmptyState
          tone="error"
          title="Yorumlar yüklenemedi"
          description={loadError}
          action={
            <button type="button" className="admin-secondary-button" onClick={reload}>
              Tekrar dene
            </button>
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={searchText ? "search" : filter === "pending" ? "check" : "star"}
          title={
            searchText
              ? "Sonuç yok"
              : filter === "pending"
                ? "Onay bekleyen yorum yok"
                : "Bu filtrede yorum yok"
          }
          description={
            searchText
              ? "Aramayı değiştirmeyi deneyin."
              : filter === "pending"
                ? "Hepsi tamam. Yeni yorum gelince burada görünür."
                : "Başka bir filtre seçin."
          }
        />
      ) : (
        <>
          <ul className={styles.grid}>
            {paged.items.map((review) => {
              const product = productsById.get(review.productId);
              const image = product?.images?.[0]?.url;
              const busy = busyIds.has(review.id) || bulkBusy;
              const long = review.comment.length > LONG_COMMENT;
              const expanded = expandedIds.has(review.id);
              const hasLink = LINK_PATTERN.test(review.comment);
              const noteOpen = noteOpenIds.has(review.id);
              const selected = selectedIds.has(review.id);
              const name = review.fullName || "Müşteri";
              return (
                <li
                  key={review.id}
                  className={cx(
                    styles.card,
                    review.status === "pending" && styles.cardPending,
                    selected && styles.cardSelected,
                    busy && styles.cardBusy,
                  )}
                >
                  <div className={styles.cardHead}>
                    {review.status === "pending" && (
                      <label className={styles.cardCheck}>
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleIn(setSelectedIds, review.id)}
                          disabled={busy}
                          aria-label={`${name} yorumunu seç`}
                        />
                      </label>
                    )}
                    <span className={styles.thumb}>
                      {image ? (
                        <img src={image} alt="" loading="lazy" />
                      ) : (
                        <Icon name="package" size={20} />
                      )}
                    </span>
                    <div className={styles.productInfo}>
                      <a
                        href={ROUTES.product(review.productSlug)}
                        target="_blank"
                        rel="noreferrer"
                        className={styles.productTitle}
                        title="Ürün sayfasını aç"
                      >
                        {review.productTitle}
                      </a>
                      <span className={styles.productSub}>
                        {product ? (
                          <Link href={ROUTES.editProduct(product.id)} className={styles.subLink}>
                            Ürünü düzenle
                          </Link>
                        ) : (
                          <span>Ürün</span>
                        )}
                      </span>
                    </div>
                    <RequestStatusBadge kind="review" status={review.status} />
                  </div>

                  <div className={styles.ratingRow}>
                    <Stars rating={review.rating} />
                    {review.rating <= 2 && <StatusBadge tone="warning">Düşük puan</StatusBadge>}
                    {hasLink && (
                      <StatusBadge tone="danger" dot={false}>
                        Bağlantı içeriyor
                      </StatusBadge>
                    )}
                  </div>

                  <blockquote className={cx(styles.comment, long && !expanded && styles.commentClamp)}>
                    {review.comment}
                  </blockquote>
                  {long && (
                    <button
                      type="button"
                      className={styles.moreButton}
                      onClick={() => toggleIn(setExpandedIds, review.id)}
                    >
                      {expanded ? "Daha az göster" : "Devamını göster"}
                    </button>
                  )}

                  <div className={styles.author}>
                    <span className={styles.avatar} data-tone={avatarTone(name)} aria-hidden="true">
                      {getInitials(name)}
                    </span>
                    <span className={styles.authorText}>
                      <strong>{name}</strong>
                      <time dateTime={review.createdAt} title={formatDate(review.createdAt)}>
                        {formatRelative(review.createdAt, nowMs) || formatDate(review.createdAt)}
                      </time>
                    </span>
                  </div>

                  {noteOpen ? (
                    <div className={styles.noteEditor}>
                      <label className="admin-field">
                        <span>Moderasyon notu (yalnız panelde görünür)</span>
                        <textarea
                          rows={2}
                          value={noteFor(review)}
                          maxLength={500}
                          onChange={(event) =>
                            setDraftNotes((current) => ({ ...current, [review.id]: event.target.value }))
                          }
                          placeholder="Örn. Müşteri arandı, sorun çözüldü"
                        />
                      </label>
                      <div className={styles.noteActions}>
                        <button
                          type="button"
                          className="admin-secondary-button"
                          onClick={() => {
                            toggleIn(setNoteOpenIds, review.id, false);
                            setDraftNotes((current) => {
                              const next = { ...current };
                              delete next[review.id];
                              return next;
                            });
                          }}
                        >
                          Vazgeç
                        </button>
                        <button
                          type="button"
                          className="admin-primary-button"
                          onClick={() => void saveNote(review)}
                          disabled={busy}
                        >
                          Notu kaydet
                        </button>
                      </div>
                    </div>
                  ) : review.adminNote ? (
                    <button
                      type="button"
                      className={styles.note}
                      onClick={() => toggleIn(setNoteOpenIds, review.id, true)}
                      title="Notu düzenle"
                    >
                      <Icon name="file-text" size={14} />
                      <span>{review.adminNote}</span>
                    </button>
                  ) : null}

                  <div className={styles.actions}>
                    <div className={styles.actionsLeft}>
                      {!noteOpen && !review.adminNote && (
                        <button
                          type="button"
                          className={styles.ghostButton}
                          onClick={() => toggleIn(setNoteOpenIds, review.id, true)}
                        >
                          <Icon name="edit" size={15} /> Not
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          className={cx(styles.ghostButton, styles.ghostDanger)}
                          onClick={() => void removeReview(review)}
                          disabled={busy}
                          aria-label="Yorumu sil"
                          title="Sil"
                        >
                          <Icon name="trash" size={15} />
                        </button>
                      )}
                    </div>
                    <div className={styles.actionsRight}>
                      {review.status !== "pending" && (
                        <button
                          type="button"
                          className="admin-secondary-button"
                          onClick={() => void changeStatus(review, "pending")}
                          disabled={busy}
                        >
                          Beklemeye al
                        </button>
                      )}
                      {review.status !== "rejected" && (
                        <button
                          type="button"
                          className={cx("admin-secondary-button", styles.rejectButton)}
                          onClick={() => void changeStatus(review, "rejected")}
                          disabled={busy}
                        >
                          <Icon name="x" size={15} /> {review.status === "approved" ? "Yayından kaldır" : "Reddet"}
                        </button>
                      )}
                      {review.status !== "approved" && (
                        <button
                          type="button"
                          className="admin-primary-button"
                          onClick={() => void changeStatus(review, "approved")}
                          disabled={busy}
                        >
                          <Icon name="check" size={15} /> Onayla
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <LoadMore {...paged} />
        </>
      )}
    </>
  );
}
