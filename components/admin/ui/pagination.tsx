"use client";

import { useState } from "react";

import Icon from "@/components/ui/icon";

/**
 * İstemci tarafı sayfalama: elindeki diziyi parça parça göster.
 *   const paged = usePaged(rows, 20);
 *   paged.items → görünen kısım, <LoadMore {...paged} />
 * Filtre değişince sıfırlamak için `resetKey` ver (ör. filtre+arama).
 */
export function usePaged<T>(items: T[], pageSize = 20, resetKey?: string) {
  const [state, setState] = useState({ key: resetKey, count: pageSize });
  // resetKey değişince render sırasında sıfırla (effect'te setState yok)
  let count = state.count;
  if (state.key !== resetKey) {
    count = pageSize;
    setState({ key: resetKey, count: pageSize });
  }
  const visible = items.slice(0, count);
  return {
    items: visible,
    shown: visible.length,
    total: items.length,
    hasMore: items.length > count,
    loadMore: () => setState((prev) => ({ key: prev.key, count: prev.count + pageSize })),
  };
}

export function LoadMore({
  shown,
  total,
  hasMore,
  loadMore,
  label = "Daha fazla göster",
}: {
  shown: number;
  total: number;
  hasMore: boolean;
  loadMore: () => void;
  label?: string;
}) {
  if (total === 0) return null;
  return (
    <div className="aui-loadmore">
      <span>
        {total} kayıttan {shown} tanesi gösteriliyor
      </span>
      {hasMore && (
        <button type="button" className="admin-secondary-button" onClick={loadMore}>
          {label}
        </button>
      )}
    </div>
  );
}

/** Klasik sayfa numaralı gezinme (sunucu tarafı sayfalama için). */
export function Pagination({
  page,
  pageCount,
  onChange,
}: {
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
}) {
  if (pageCount <= 1) return null;
  return (
    <nav className="aui-pagination" aria-label="Sayfalar">
      <button
        type="button"
        className="admin-icon-button"
        aria-label="Önceki sayfa"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        <Icon name="chevron-left" size={16} />
      </button>
      <span aria-live="polite">
        {page} / {pageCount}
      </span>
      <button
        type="button"
        className="admin-icon-button"
        aria-label="Sonraki sayfa"
        disabled={page >= pageCount}
        onClick={() => onChange(page + 1)}
      >
        <Icon name="chevron-right" size={16} />
      </button>
    </nav>
  );
}

export default LoadMore;
