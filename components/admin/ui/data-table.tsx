"use client";

import { useMemo, useState, type ReactNode } from "react";

import Icon from "@/components/ui/icon";

import { Skeleton } from "./skeleton";

export interface DataTableColumn<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** Verilirse sütun başlığı sıralanabilir olur. */
  sortValue?: (row: T) => string | number | null | undefined;
  align?: "left" | "right" | "center";
  /** CSS genişliği, ör. "140px" */
  width?: string;
  /** Telefonda kartta gösterme */
  hideOnMobile?: boolean;
  /** Telefon kartındaki etiket (varsayılan: header metni). false → etiketsiz. */
  mobileLabel?: string | false;
  /** Telefonda kart başlığı olarak tam genişlik göster (genelde ilk sütun). */
  primary?: boolean;
}

export type SortDirection = "asc" | "desc";

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowId: (row: T) => string;
  /** Satıra tıklayınca (ör. Sheet aç). Klavyeyle Enter da çalışır. */
  onRowClick?: (row: T) => void;
  /** Satır sonu işlem düğmeleri; tıklama satıra yayılmaz. */
  rowActions?: (row: T) => ReactNode;
  /** Üst araç çubuğu: SearchInput, FilterChips… */
  toolbar?: ReactNode;
  /** Alt kısım: LoadMore / Pagination */
  footer?: ReactNode;
  loading?: boolean;
  skeletonRows?: number;
  /** Boşken gösterilecek (EmptyState önerilir) */
  empty?: ReactNode;
  initialSort?: { key: string; direction: SortDirection };
  selectedId?: string | null;
  caption?: string;
  /** Panel çerçevesi olmadan (zaten bir panel içindeyse) */
  bare?: boolean;
}

const collator = new Intl.Collator("tr", { numeric: true, sensitivity: "base" });

/**
 * Masaüstünde tablo, telefonda (≤767px) kart listesi.
 * Sıralama istemci tarafında yapılır.
 */
export default function DataTable<T>({
  columns,
  rows,
  getRowId,
  onRowClick,
  rowActions,
  toolbar,
  footer,
  loading,
  skeletonRows = 6,
  empty,
  initialSort,
  selectedId,
  caption,
  bare,
}: DataTableProps<T>) {
  const [sort, setSort] = useState(initialSort ?? null);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const column = columns.find((item) => item.key === sort.key);
    if (!column?.sortValue) return rows;
    const factor = sort.direction === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const av = column.sortValue!(a);
      const bv = column.sortValue!(b);
      if (av === bv) return 0;
      if (av === null || av === undefined || av === "") return 1;
      if (bv === null || bv === undefined || bv === "") return -1;
      if (typeof av === "number" && typeof bv === "number") return (av - bv) * factor;
      return collator.compare(String(av), String(bv)) * factor;
    });
  }, [columns, rows, sort]);

  function toggleSort(key: string) {
    setSort((current) =>
      current?.key === key
        ? { key, direction: current.direction === "asc" ? "desc" : "asc" }
        : { key, direction: "asc" },
    );
  }

  const colSpan = columns.length + (rowActions ? 1 : 0);

  return (
    <div className={`aui-table${bare ? " aui-table--bare" : ""}`}>
      {toolbar && <div className="aui-table__toolbar">{toolbar}</div>}

      <div className="aui-table__scroll">
        <table>
          {caption && <caption className="a-sr-only">{caption}</caption>}
          <thead>
            <tr>
              {columns.map((column) => {
                const active = sort?.key === column.key;
                const ariaSort = active ? (sort.direction === "asc" ? "ascending" : "descending") : undefined;
                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={ariaSort}
                    style={{ width: column.width, textAlign: column.align }}
                  >
                    {column.sortValue ? (
                      <button
                        type="button"
                        className={`aui-table__sort${active ? " is-active" : ""}`}
                        onClick={() => toggleSort(column.key)}
                      >
                        {column.header}
                        <Icon
                          name="chevron-down"
                          size={14}
                          className={active && sort.direction === "asc" ? "is-asc" : undefined}
                        />
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                );
              })}
              {rowActions && (
                <th scope="col" className="aui-table__actions-head">
                  <span className="a-sr-only">İşlemler</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: skeletonRows }, (_, index) => (
                  <tr key={`s-${index}`} className="aui-table__skeleton">
                    {columns.map((column, colIndex) => (
                      <td key={column.key} data-primary={column.primary || undefined}>
                        <Skeleton width={colIndex === 0 ? "70%" : `${45 + ((index + colIndex) % 3) * 15}%`} />
                      </td>
                    ))}
                    {rowActions && <td />}
                  </tr>
                ))
              : sorted.map((row) => {
                  const id = getRowId(row);
                  const clickable = Boolean(onRowClick);
                  return (
                    <tr
                      key={id}
                      className={[clickable && "is-clickable", selectedId === id && "is-selected"]
                        .filter(Boolean)
                        .join(" ")}
                      tabIndex={clickable ? 0 : undefined}
                      onClick={clickable ? () => onRowClick!(row) : undefined}
                      onKeyDown={
                        clickable
                          ? (event) => {
                              if (event.target !== event.currentTarget) return;
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                onRowClick!(row);
                              }
                            }
                          : undefined
                      }
                    >
                      {columns.map((column) => (
                        <td
                          key={column.key}
                          style={{ textAlign: column.align, whiteSpace: column.align === "right" ? "nowrap" : undefined }}
                          data-label={
                            column.mobileLabel === false
                              ? undefined
                              : column.mobileLabel ?? (typeof column.header === "string" ? column.header : undefined)
                          }
                          data-primary={column.primary || undefined}
                          data-hide-mobile={column.hideOnMobile || undefined}
                        >
                          {column.cell(row)}
                        </td>
                      ))}
                      {rowActions && (
                        <td className="aui-table__actions" onClick={(event) => event.stopPropagation()}>
                          {rowActions(row)}
                        </td>
                      )}
                    </tr>
                  );
                })}
            {!loading && sorted.length === 0 && (
              <tr className="aui-table__empty">
                <td colSpan={colSpan}>{empty ?? <p className="admin-empty">Kayıt bulunamadı.</p>}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {footer && <div className="aui-table__footer">{footer}</div>}
    </div>
  );
}
