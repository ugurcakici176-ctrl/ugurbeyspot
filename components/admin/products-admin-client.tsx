"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  formatAdminPriceInput,
  parseAdminPrice,
  useCanDeleteRecords,
} from "@/components/admin/admin-form-utils";
import {
  DataTable,
  EmptyState,
  FilterChips,
  LoadMore,
  PageHeader,
  RequestStatusBadge,
  SearchInput,
  Segmented,
  Sheet,
  StatCard,
  StatGrid,
  getStatusMeta,
  useConfirm,
  usePaged,
  useToast,
  type DataTableColumn,
} from "@/components/admin/ui";
import Icon from "@/components/ui/icon";
import { ROUTES, STOCK_STATUS_LABELS } from "@/lib/constants";
import {
  findProductTitleFixes,
  replaceTitleInSeo,
} from "@/lib/product-name";
import { deleteProduct, getProducts, updateProduct } from "@/lib/products";
import type { Product, ProductStatus, StockStatus } from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/utils";

import styles from "./products-admin.module.css";

type StatusFilter = "all" | ProductStatus;
type StockFilter = "all" | StockStatus;
type SortKey = "new" | "old" | "price-asc" | "price-desc" | "title";

const SORT_LABELS: Record<SortKey, string> = {
  new: "En yeni",
  old: "En eski",
  "price-asc": "Fiyat (artan)",
  "price-desc": "Fiyat (azalan)",
  title: "Ad (A–Z)",
};

const STATUS_OPTIONS: ProductStatus[] = ["active", "passive", "sold_out"];
const STOCK_OPTIONS: StockStatus[] = ["in_stock", "low_stock", "out_of_stock"];
const PAGE_SIZE = 30;
const collator = new Intl.Collator("tr", { numeric: true, sensitivity: "base" });
const numberFormat = new Intl.NumberFormat("tr-TR");

function getErrorMessage(reason: unknown, fallback: string): string {
  return reason instanceof Error && reason.message ? reason.message : fallback;
}

function coverOf(product: Product) {
  const images = Array.isArray(product.images) ? product.images : [];
  return [...images].sort((a, b) => a.sortOrder - b.sortOrder)[0];
}

function stockClass(stock: StockStatus): string {
  if (stock === "low_stock") return `${styles.stock} ${styles.stockLow}`;
  if (stock === "out_of_stock") return `${styles.stock} ${styles.stockOut}`;
  return styles.stock;
}

function Thumb({ product }: { product: Product }) {
  const cover = coverOf(product);
  const count = Array.isArray(product.images) ? product.images.length : 0;
  return (
    <span className={styles.thumb}>
      {cover ? (
        <img src={cover.url} alt="" loading="lazy" />
      ) : (
        <Icon name="image" size={20} />
      )}
      {count > 1 && <span className={styles.thumbCount}>{count}</span>}
    </span>
  );
}

interface QuickForm {
  price: string;
  compareAtPrice: string;
  status: ProductStatus;
  stockStatus: StockStatus;
  featured: boolean;
  isNew: boolean;
}

function toQuickForm(product: Product): QuickForm {
  return {
    price: formatAdminPriceInput(product.price),
    compareAtPrice: formatAdminPriceInput(product.compareAtPrice ?? null),
    status: product.status ?? "active",
    stockStatus: product.stockStatus ?? "in_stock",
    featured: Boolean(product.featured),
    isNew: Boolean(product.isNew),
  };
}

export default function ProductsAdminClient() {
  const router = useRouter();
  const canDelete = useCanDeleteRecords();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [stockFilter, setStockFilter] = useState<StockFilter>("all");
  const [sort, setSort] = useState<SortKey>("new");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);

  const [quick, setQuick] = useState<Product | null>(null);
  const [quickForm, setQuickForm] = useState<QuickForm | null>(null);
  const [quickSaving, setQuickSaving] = useState(false);

  const [fixOpen, setFixOpen] = useState(false);
  const [skippedFixIds, setSkippedFixIds] = useState<Set<string>>(new Set());
  const [applyingFixes, setApplyingFixes] = useState(false);

  const loadProducts = useCallback(async () => {
    try {
      const data = await getProducts({ includePassive: true });
      setProducts(data);
      setLoadError(null);
      // Silinmiş ürünler seçimde kalmasın.
      setSelected((current) => {
        const ids = new Set(data.map((item) => item.id));
        const next = new Set([...current].filter((id) => ids.has(id)));
        return next.size === current.size ? current : next;
      });
    } catch (reason: unknown) {
      console.error("Products load error:", reason);
      setLoadError(getErrorMessage(reason, "Ürünler yüklenemedi."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadProducts();
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [loadProducts]);

  /* ---------- Sayılar ---------- */
  const stats = useMemo(() => {
    const count = (fn: (p: Product) => boolean) => products.filter(fn).length;
    const active = products.filter((p) => p.status === "active");
    return {
      total: products.length,
      active: active.length,
      sold: count((p) => p.status === "sold_out"),
      passive: count((p) => p.status === "passive"),
      featured: count((p) => p.featured),
      noImage: count((p) => !Array.isArray(p.images) || p.images.length === 0),
      activeValue: active.reduce((sum, p) => sum + (Number(p.price) || 0), 0),
    };
  }, [products]);

  const categories = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    for (const product of products) {
      const id = product.categoryId || "none";
      const entry = map.get(id) ?? {
        id,
        name: product.categoryName || "Kategorisiz",
        count: 0,
      };
      entry.count += 1;
      map.set(id, entry);
    }
    return [...map.values()].sort((a, b) => collator.compare(a.name, b.name));
  }, [products]);

  /* ---------- Filtre + sıralama ---------- */
  const searched = useMemo(() => {
    const value = search.trim().toLocaleLowerCase("tr-TR");
    if (!value) return products;
    return products.filter((product) =>
      [product.title, product.categoryName || "", product.slug || ""]
        .join(" ")
        .toLocaleLowerCase("tr-TR")
        .includes(value),
    );
  }, [products, search]);

  const matches = useCallback(
    (product: Product, skip?: "status" | "category" | "stock") => {
      if (skip !== "status" && statusFilter !== "all" && product.status !== statusFilter) return false;
      if (skip !== "category" && categoryFilter !== "all" && (product.categoryId || "none") !== categoryFilter) return false;
      if (skip !== "stock" && stockFilter !== "all" && product.stockStatus !== stockFilter) return false;
      return true;
    },
    [statusFilter, categoryFilter, stockFilter],
  );

  // Her çipin sayısı, diğer filtreler uygulanmış haldeki sonuçtur.
  const chipCounts = useMemo(() => {
    const status: Record<string, number> = { all: 0 };
    const category: Record<string, number> = { all: 0 };
    const stock: Record<string, number> = { all: 0 };
    for (const product of searched) {
      if (matches(product, "status")) {
        status.all += 1;
        status[product.status] = (status[product.status] ?? 0) + 1;
      }
      if (matches(product, "category")) {
        const id = product.categoryId || "none";
        category.all += 1;
        category[id] = (category[id] ?? 0) + 1;
      }
      if (matches(product, "stock")) {
        stock.all += 1;
        stock[product.stockStatus] = (stock[product.stockStatus] ?? 0) + 1;
      }
    }
    return { status, category, stock };
  }, [searched, matches]);

  const visible = useMemo(() => {
    const rows = searched.filter((product) => matches(product));
    return rows.sort((a, b) => {
      switch (sort) {
        case "old":
          return (a.createdAt || "").localeCompare(b.createdAt || "");
        case "price-asc":
          return (a.price || 0) - (b.price || 0);
        case "price-desc":
          return (b.price || 0) - (a.price || 0);
        case "title":
          return collator.compare(a.title || "", b.title || "");
        default:
          return (b.createdAt || "").localeCompare(a.createdAt || "");
      }
    });
  }, [searched, matches, sort]);

  const filterKey = `${search}|${statusFilter}|${categoryFilter}|${stockFilter}|${sort}`;
  const paged = usePaged(visible, PAGE_SIZE, filterKey);
  const filtersActive =
    Boolean(search.trim()) || statusFilter !== "all" || categoryFilter !== "all" || stockFilter !== "all";

  function clearFilters() {
    setSearch("");
    setStatusFilter("all");
    setCategoryFilter("all");
    setStockFilter("all");
  }

  /* ---------- Seçim ---------- */
  const visibleIds = paged.items.map((item) => item.id);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selected.has(id));
  const someVisibleSelected = visibleIds.some((id) => selected.has(id));

  function toggleOne(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllVisible() {
    setSelected((current) => {
      const next = new Set(current);
      if (allVisibleSelected) visibleIds.forEach((id) => next.delete(id));
      else visibleIds.forEach((id) => next.add(id));
      return next;
    });
  }

  function markBusy(id: string, busy: boolean) {
    setBusyIds((current) => {
      const next = new Set(current);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  /* ---------- Tekil işlemler ---------- */
  async function setStatus(product: Product, status: ProductStatus) {
    markBusy(product.id, true);
    // İyimser güncelleme: liste hemen değişsin.
    setProducts((current) =>
      current.map((item) => (item.id === product.id ? { ...item, status } : item)),
    );
    try {
      await updateProduct(product.id, { status });
      toast.success(
        `"${product.title}" → ${getStatusMeta("product", status).label}`,
        undefined,
      );
    } catch (reason: unknown) {
      console.error("Product status error:", reason);
      setProducts((current) =>
        current.map((item) => (item.id === product.id ? { ...item, status: product.status } : item)),
      );
      toast.error("Durum değiştirilemedi", getErrorMessage(reason, "Bilinmeyen hata"));
    } finally {
      markBusy(product.id, false);
    }
  }

  async function handleDelete(product: Product) {
    const ok = await confirm({
      title: "Ürün silinsin mi?",
      description: (
        <>
          <strong>{product.title}</strong> ve tüm görselleri kalıcı olarak silinecek. Bu işlem geri alınamaz.
        </>
      ),
      confirmLabel: "Kalıcı olarak sil",
      tone: "danger",
    });
    if (!ok) return;

    markBusy(product.id, true);
    try {
      await deleteProduct(product.id);
      setProducts((current) => current.filter((item) => item.id !== product.id));
      setSelected((current) => {
        if (!current.has(product.id)) return current;
        const next = new Set(current);
        next.delete(product.id);
        return next;
      });
      if (quick?.id === product.id) closeQuick();
      toast.success("Ürün silindi", product.title);
    } catch (reason: unknown) {
      console.error("Product delete error:", reason);
      toast.error("Ürün silinemedi", getErrorMessage(reason, "Bilinmeyen hata"));
    } finally {
      markBusy(product.id, false);
    }
  }

  /* ---------- Toplu işlemler ---------- */
  const selectedProducts = products.filter((item) => selected.has(item.id));

  async function bulkStatus(status: ProductStatus) {
    const targets = selectedProducts.filter((item) => item.status !== status);
    const label = getStatusMeta("product", status).label;
    if (targets.length === 0) {
      toast.info(`Seçilen ürünler zaten "${label}"`);
      return;
    }
    setBulkBusy(true);
    const results = await Promise.allSettled(
      targets.map((item) => updateProduct(item.id, { status })),
    );
    const failed = results.filter((item) => item.status === "rejected").length;
    const done = targets.length - failed;
    if (failed > 0) {
      toast.error(`${done} ürün güncellendi, ${failed} ürün güncellenemedi`);
    } else {
      toast.success(`${done} ürün "${label}" yapıldı`);
      setSelected(new Set());
    }
    await loadProducts();
    setBulkBusy(false);
  }

  async function bulkDelete() {
    const targets = selectedProducts;
    if (targets.length === 0) return;
    const ok = await confirm({
      title: `${targets.length} ürün silinsin mi?`,
      description:
        "Seçilen ürünler ve görselleri kalıcı olarak silinecek. Bu işlem geri alınamaz.",
      confirmLabel: `${targets.length} ürünü sil`,
      tone: "danger",
    });
    if (!ok) return;
    setBulkBusy(true);
    let done = 0;
    let failed = 0;
    // Depolama silmeleri ağır olduğu için sırayla.
    for (const item of targets) {
      try {
        await deleteProduct(item.id);
        done += 1;
      } catch (reason: unknown) {
        console.error("Bulk delete error:", reason);
        failed += 1;
      }
    }
    if (failed > 0) toast.error(`${done} ürün silindi, ${failed} ürün silinemedi`);
    else toast.success(`${done} ürün silindi`);
    setSelected(new Set());
    await loadProducts();
    setBulkBusy(false);
  }

  /* ---------- Hızlı düzenleme ---------- */
  function openQuick(product: Product) {
    setQuick(product);
    setQuickForm(toQuickForm(product));
  }

  function closeQuick() {
    setQuick(null);
    setQuickForm(null);
  }

  const quickPrice = quickForm ? parseAdminPrice(quickForm.price) : null;
  const quickCompare = quickForm ? parseAdminPrice(quickForm.compareAtPrice) : null;
  const quickPriceError =
    quickForm && (quickPrice === null || Number.isNaN(quickPrice) || quickPrice < 0)
      ? "Geçerli bir fiyat girin."
      : null;
  const quickCompareError =
    quickForm && quickCompare !== null && (Number.isNaN(quickCompare) || quickCompare < 0)
      ? "Geçerli bir fiyat girin ya da boş bırakın."
      : null;
  const quickCompareHint =
    !quickCompareError && quickCompare !== null && quickPrice !== null && quickCompare <= quickPrice
      ? "Eski fiyat satış fiyatından düşük; sitede indirim gösterilmez."
      : null;

  async function saveQuick() {
    if (!quick || !quickForm || quickPriceError || quickCompareError) return;
    setQuickSaving(true);
    const changes = {
      price: quickPrice ?? 0,
      compareAtPrice: quickCompare && quickCompare > 0 ? quickCompare : null,
      status: quickForm.status,
      stockStatus: quickForm.stockStatus,
      featured: quickForm.featured,
      isNew: quickForm.isNew,
    };
    try {
      await updateProduct(quick.id, changes);
      setProducts((current) =>
        current.map((item) => (item.id === quick.id ? { ...item, ...changes } : item)),
      );
      toast.success("Ürün güncellendi", quick.title);
      closeQuick();
    } catch (reason: unknown) {
      console.error("Quick edit error:", reason);
      toast.error("Kaydedilemedi", getErrorMessage(reason, "Bilinmeyen hata"));
    } finally {
      setQuickSaving(false);
    }
  }

  /* ---------- Ad düzeltmeleri ---------- */
  const titleFixes = useMemo(() => findProductTitleFixes(products), [products]);

  async function applyTitleFixes() {
    const chosen = titleFixes.filter((fix) => !skippedFixIds.has(fix.id));
    if (chosen.length === 0) return;
    setApplyingFixes(true);
    let done = 0;
    try {
      for (const fix of chosen) {
        const product = products.find((item) => item.id === fix.id);
        if (!product) continue;
        // Bağlantı (slug) değişmez: Google'daki adresler bozulmasın.
        await updateProduct(product.id, {
          title: fix.to,
          seo: {
            ...product.seo,
            title: replaceTitleInSeo(product.seo.title, fix.from, fix.to),
          },
          images: product.images.map((image) => ({
            ...image,
            alt: replaceTitleInSeo(image.alt, fix.from, fix.to),
          })),
        });
        done += 1;
      }
      toast.success(`${done} ürünün adı düzeltildi`);
      setFixOpen(false);
      setSkippedFixIds(new Set());
    } catch (reason: unknown) {
      console.error("Product title fix error:", reason);
      toast.error(
        `${done} ürün düzeltildi, sonrası kaydedilemedi`,
        getErrorMessage(reason, "Bilinmeyen hata"),
      );
    } finally {
      await loadProducts();
      setApplyingFixes(false);
    }
  }

  /* ---------- Sütunlar ---------- */
  const columns: DataTableColumn<Product>[] = [
    {
      key: "product",
      primary: true,
      header: (
        <span className={styles.headCheck}>
          <span className={styles.check}>
            <input
              type="checkbox"
              aria-label="Görünen ürünlerin tümünü seç"
              checked={allVisibleSelected}
              ref={(node) => {
                if (node) node.indeterminate = someVisibleSelected && !allVisibleSelected;
              }}
              onChange={toggleAllVisible}
            />
          </span>
          Ürün
        </span>
      ),
      cell: (product) => (
        <div className={styles.productCell}>
          <label
            className={styles.check}
            onClick={(event) => event.stopPropagation()}
          >
            <input
              type="checkbox"
              aria-label={`${product.title} seç`}
              checked={selected.has(product.id)}
              onChange={() => toggleOne(product.id)}
            />
          </label>
          <Thumb product={product} />
          <div className={styles.productText}>
            <strong title={product.title}>{product.title}</strong>
            <span className={styles.productMeta}>
              <span>{product.categoryName || "Kategorisiz"}</span>
              {product.featured && (
                <span className={styles.flag}>
                  <Icon name="star" size={10} /> Öne çıkan
                </span>
              )}
              {product.isNew && (
                <span className={`${styles.flag} ${styles.flagMuted}`}>Yeni</span>
              )}
            </span>
          </div>
        </div>
      ),
    },
    {
      key: "price",
      header: "Fiyat",
      align: "right",
      width: "130px",
      cell: (product) => (
        <span className={styles.price}>
          <strong>{formatCurrency(product.price)}</strong>
          {product.compareAtPrice != null && product.compareAtPrice > product.price && (
            <del>{formatCurrency(product.compareAtPrice)}</del>
          )}
        </span>
      ),
    },
    {
      key: "status",
      header: "Durum",
      width: "120px",
      cell: (product) => <RequestStatusBadge kind="product" status={product.status} />,
    },
    {
      key: "stock",
      header: "Stok",
      width: "130px",
      cell: (product) => (
        <span className={stockClass(product.stockStatus)}>
          {STOCK_STATUS_LABELS[product.stockStatus] ?? "—"}
        </span>
      ),
    },
    {
      key: "date",
      header: "Eklenme",
      width: "120px",
      hideOnMobile: true,
      cell: (product) => (
        <span className={styles.date}>
          {formatDate(product.createdAt, { day: "numeric", month: "short", year: "numeric" })}
        </span>
      ),
    },
  ];

  const statusLabel = (status: ProductStatus) => getStatusMeta("product", status).label;

  return (
    <>
      {dialog}

      <PageHeader
        eyebrow="KATALOG"
        title="Ürünler"
        description="Ürünleri ara, filtrele, hızlıca fiyat ve durum güncelle."
        actions={
          <>
            {titleFixes.length > 0 && (
              <button
                type="button"
                className="admin-secondary-button"
                onClick={() => setFixOpen(true)}
              >
                <Icon name="sparkles" size={17} />
                İsimleri düzelt ({titleFixes.length})
              </button>
            )}
            <Link href={ROUTES.adminNewProduct} className="admin-primary-button">
              <Icon name="plus" size={18} />
              Yeni ürün
            </Link>
          </>
        }
      />

      <div className={styles.stats}>
        <StatGrid>
          <StatCard
            label="Toplam ürün"
            icon="package"
            tone="ink"
            loading={loading}
            value={numberFormat.format(stats.total)}
            hint={`${stats.featured} öne çıkan`}
          />
          <StatCard
            label="Yayında"
            icon="eye"
            tone="success"
            loading={loading}
            value={numberFormat.format(stats.active)}
            hint={`Toplam ${formatCurrency(stats.activeValue)}`}
          />
          <StatCard
            label="Satıldı"
            icon="check"
            tone="danger"
            loading={loading}
            value={numberFormat.format(stats.sold)}
            hint={`${stats.passive} pasif ürün`}
          />
          <StatCard
            label="Görselsiz"
            icon="image"
            tone="gold"
            loading={loading}
            value={numberFormat.format(stats.noImage)}
            hint={stats.noImage > 0 ? "Fotoğraf eklenmeli" : "Hepsinde görsel var"}
          />
        </StatGrid>
      </div>

      {selected.size > 0 && (
        <div className={styles.bulkBar} role="region" aria-label="Toplu işlemler">
          <strong>{selected.size} ürün seçildi</strong>
          <button type="button" disabled={bulkBusy} onClick={() => void bulkStatus("active")}>
            <Icon name="eye" size={15} /> Yayınla
          </button>
          <button type="button" disabled={bulkBusy} onClick={() => void bulkStatus("passive")}>
            <Icon name="lock" size={15} /> Pasife al
          </button>
          <button type="button" disabled={bulkBusy} onClick={() => void bulkStatus("sold_out")}>
            <Icon name="check" size={15} /> Satıldı
          </button>
          {canDelete && (
            <button
              type="button"
              className={styles.bulkDanger}
              disabled={bulkBusy}
              onClick={() => void bulkDelete()}
            >
              <Icon name="trash" size={15} /> Sil
            </button>
          )}
          <button type="button" disabled={bulkBusy} onClick={() => setSelected(new Set())}>
            <Icon name="x" size={15} /> Seçimi kaldır
          </button>
        </div>
      )}

      <DataTable
        caption="Ürünler"
        rows={paged.items}
        getRowId={(product) => product.id}
        onRowClick={openQuick}
        selectedId={quick?.id}
        loading={loading && products.length === 0}
        columns={columns}
        toolbar={
          <div className={styles.toolbar}>
            <div className={styles.toolbarTop}>
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Ürün, kategori veya bağlantı ara"
                shortcut="/"
              />
              <label className={styles.sortLabel}>
                Sırala
                <select
                  className={styles.sortSelect}
                  value={sort}
                  onChange={(event) => setSort(event.target.value as SortKey)}
                >
                  {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
                    <option key={key} value={key}>
                      {SORT_LABELS[key]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className={styles.filterRow}>
              <span>Durum</span>
              <FilterChips<StatusFilter>
                ariaLabel="Duruma göre filtrele"
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: "all", label: "Tümü", count: chipCounts.status.all },
                  ...STATUS_OPTIONS.map((status) => ({
                    value: status,
                    label: statusLabel(status),
                    count: chipCounts.status[status] ?? 0,
                  })),
                ]}
              />
            </div>
            {categories.length > 1 && (
              <div className={styles.filterRow}>
                <span>Kategori</span>
                <FilterChips<string>
                  ariaLabel="Kategoriye göre filtrele"
                  value={categoryFilter}
                  onChange={setCategoryFilter}
                  options={[
                    { value: "all", label: "Tüm kategoriler", count: chipCounts.category.all },
                    ...categories.map((category) => ({
                      value: category.id,
                      label: category.name,
                      count: chipCounts.category[category.id] ?? 0,
                    })),
                  ]}
                />
              </div>
            )}
            <div className={styles.filterRow}>
              <span>Stok</span>
              <FilterChips<StockFilter>
                ariaLabel="Stok durumuna göre filtrele"
                value={stockFilter}
                onChange={setStockFilter}
                options={[
                  { value: "all", label: "Tüm stok", count: chipCounts.stock.all },
                  ...STOCK_OPTIONS.map((stock) => ({
                    value: stock,
                    label: STOCK_STATUS_LABELS[stock],
                    count: chipCounts.stock[stock] ?? 0,
                    highlight: stock === "low_stock",
                  })),
                ]}
              />
            </div>
            <div className={styles.resultLine}>
              <span aria-live="polite">
                {visible.length === products.length
                  ? `${numberFormat.format(products.length)} ürün`
                  : `${numberFormat.format(visible.length)} / ${numberFormat.format(products.length)} ürün gösteriliyor`}
              </span>
              {filtersActive && (
                <button type="button" onClick={clearFilters}>
                  Filtreleri temizle
                </button>
              )}
            </div>
          </div>
        }
        rowActions={(product) => {
          const busy = busyIds.has(product.id);
          const published = product.status === "active";
          return (
            <div className={styles.actions}>
              <button
                type="button"
                className={`admin-secondary-button ${styles.actionText}`}
                disabled={busy}
                onClick={() => void setStatus(product, published ? "passive" : "active")}
                title={published ? "Yayından kaldır" : "Yayınla"}
              >
                <Icon name={published ? "lock" : "eye"} size={15} />
                <span className={styles.actionLabel}>{published ? "Gizle" : "Yayınla"}</span>
              </button>
              {product.status !== "sold_out" && (
                <button
                  type="button"
                  className={`admin-secondary-button ${styles.actionText}`}
                  disabled={busy}
                  onClick={() => void setStatus(product, "sold_out")}
                  title="Satıldı olarak işaretle"
                >
                  <Icon name="check" size={15} />
                  <span className={styles.actionLabel}>Satıldı</span>
                </button>
              )}
              <button
                type="button"
                className="admin-icon-button"
                aria-label={`${product.title} hızlı düzenle`}
                title="Hızlı düzenle"
                onClick={() => openQuick(product)}
              >
                <Icon name="tag" size={16} />
              </button>
              <Link
                href={ROUTES.editProduct(product.id)}
                className="admin-icon-button"
                aria-label={`${product.title} düzenle`}
                title="Düzenle"
              >
                <Icon name="edit" size={16} />
              </Link>
              {canDelete && (
                <button
                  type="button"
                  className="admin-icon-button admin-icon-button--danger"
                  aria-label={`${product.title} sil`}
                  title="Sil"
                  disabled={busy}
                  onClick={() => void handleDelete(product)}
                >
                  <Icon name="trash" size={16} />
                </button>
              )}
            </div>
          );
        }}
        empty={
          loadError ? (
            <EmptyState
              tone="error"
              icon="alert-circle"
              title="Ürünler yüklenemedi"
              description={loadError}
              action={
                <button type="button" className="admin-secondary-button" onClick={() => void loadProducts()}>
                  <Icon name="refresh" size={16} /> Tekrar dene
                </button>
              }
            />
          ) : products.length === 0 ? (
            <EmptyState
              icon="package"
              title="Henüz ürün yok"
              description="İlk ürününü ekle; fotoğraf, fiyat ve özelliklerle sitede hemen yayınlansın."
              action={
                <Link href={ROUTES.adminNewProduct} className="admin-primary-button">
                  <Icon name="plus" size={17} /> Yeni ürün
                </Link>
              }
            />
          ) : (
            <EmptyState
              icon="search"
              title="Eşleşen ürün yok"
              description="Aramayı ya da filtreleri değiştirmeyi dene."
              action={
                <button type="button" className="admin-secondary-button" onClick={clearFilters}>
                  Filtreleri temizle
                </button>
              }
            />
          )
        }
        footer={visible.length > PAGE_SIZE ? <LoadMore {...paged} /> : undefined}
      />

      {/* Hızlı düzenleme */}
      <Sheet
        open={Boolean(quick && quickForm)}
        onClose={closeQuick}
        title="Hızlı düzenle"
        description="Fiyat, durum ve etiketleri buradan güncelle."
        footer={
          quick && (
            <div className={styles.quickFooter}>
              <button
                type="button"
                className="admin-secondary-button"
                onClick={() => router.push(ROUTES.editProduct(quick.id))}
              >
                <Icon name="edit" size={16} /> Tüm alanlar
              </button>
              <div>
                <button type="button" className="admin-secondary-button" onClick={closeQuick}>
                  Vazgeç
                </button>
                <button
                  type="button"
                  className="admin-primary-button"
                  disabled={quickSaving || Boolean(quickPriceError || quickCompareError)}
                  onClick={() => void saveQuick()}
                >
                  <Icon name="save" size={16} />
                  {quickSaving ? "Kaydediliyor…" : "Kaydet"}
                </button>
              </div>
            </div>
          )
        }
      >
        {quick && quickForm && (
          <form
            className={styles.quickForm}
            onSubmit={(event) => {
              event.preventDefault();
              void saveQuick();
            }}
          >
            <div className={styles.quickHead}>
              <Thumb product={quick} />
              <div className={styles.productText}>
                <strong>{quick.title}</strong>
                <span className={styles.productMeta}>
                  {quick.categoryName || "Kategorisiz"} ·{" "}
                  <a href={ROUTES.product(quick.slug)} target="_blank" rel="noreferrer">
                    Sitede gör
                  </a>
                </span>
              </div>
            </div>

            <div className="admin-form-grid admin-form-grid--two">
              <label className="admin-field">
                <span>Satış fiyatı (₺)</span>
                <input
                  inputMode="decimal"
                  autoComplete="off"
                  value={quickForm.price}
                  aria-invalid={Boolean(quickPriceError)}
                  onChange={(event) =>
                    setQuickForm((current) => current && { ...current, price: event.target.value })
                  }
                />
                {quickPriceError && <small className={styles.fieldError}>{quickPriceError}</small>}
              </label>
              <label className="admin-field">
                <span>Eski fiyat (₺)</span>
                <input
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="İsteğe bağlı"
                  value={quickForm.compareAtPrice}
                  aria-invalid={Boolean(quickCompareError)}
                  onChange={(event) =>
                    setQuickForm((current) => current && { ...current, compareAtPrice: event.target.value })
                  }
                />
                {quickCompareError && <small className={styles.fieldError}>{quickCompareError}</small>}
                {quickCompareHint && <small>{quickCompareHint}</small>}
              </label>
            </div>

            <div>
              <span className={styles.quickGroupLabel}>Yayın durumu</span>
              <Segmented<ProductStatus>
                ariaLabel="Yayın durumu"
                stretch
                value={quickForm.status}
                onChange={(status) => setQuickForm((current) => current && { ...current, status })}
                options={STATUS_OPTIONS.map((status) => ({ value: status, label: statusLabel(status) }))}
              />
            </div>

            <div>
              <span className={styles.quickGroupLabel}>Stok durumu</span>
              <Segmented<StockStatus>
                ariaLabel="Stok durumu"
                stretch
                value={quickForm.stockStatus}
                onChange={(stockStatus) => setQuickForm((current) => current && { ...current, stockStatus })}
                options={STOCK_OPTIONS.map((stock) => ({ value: stock, label: STOCK_STATUS_LABELS[stock] }))}
              />
            </div>

            <label className="admin-switch">
              <input
                type="checkbox"
                checked={quickForm.featured}
                onChange={(event) =>
                  setQuickForm((current) => current && { ...current, featured: event.target.checked })
                }
              />
              <span />
              <div>
                <strong>Öne çıkan ürün</strong>
                <small>Ana sayfadaki vitrinde göster.</small>
              </div>
            </label>

            <label className="admin-switch">
              <input
                type="checkbox"
                checked={quickForm.isNew}
                onChange={(event) =>
                  setQuickForm((current) => current && { ...current, isNew: event.target.checked })
                }
              />
              <span />
              <div>
                <strong>&ldquo;Yeni&rdquo; etiketi</strong>
                <small>Ürün kartında yeni rozeti göster.</small>
              </div>
            </label>
            <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
          </form>
        )}
      </Sheet>

      {/* Ad düzeltmeleri */}
      <Sheet
        open={fixOpen && titleFixes.length > 0}
        onClose={() => setFixOpen(false)}
        title="Ürün adı düzeltmeleri"
        description="Yazım hataları ve büyük harf düzeni otomatik bulundu. Ürün bağlantıları değişmez."
        footer={
          <div className={styles.quickFooter}>
            <div>
              <button
                type="button"
                className="admin-secondary-button"
                disabled={applyingFixes}
                onClick={() => setFixOpen(false)}
              >
                Vazgeç
              </button>
              <button
                type="button"
                className="admin-primary-button"
                disabled={applyingFixes || skippedFixIds.size >= titleFixes.length}
                onClick={() => void applyTitleFixes()}
              >
                {applyingFixes
                  ? "Kaydediliyor…"
                  : `Seçilenleri uygula (${titleFixes.length - skippedFixIds.size})`}
              </button>
            </div>
          </div>
        }
      >
        <p className={styles.fixIntro}>
          Uygulamak istemediğin satırın işaretini kaldır.
        </p>
        <ul className={styles.fixList}>
          {titleFixes.map((fix) => (
            <li key={fix.id}>
              <label>
                <input
                  type="checkbox"
                  checked={!skippedFixIds.has(fix.id)}
                  onChange={(event) =>
                    setSkippedFixIds((current) => {
                      const next = new Set(current);
                      if (event.target.checked) next.delete(fix.id);
                      else next.add(fix.id);
                      return next;
                    })
                  }
                />
                <span>
                  <del>{fix.from}</del> → <strong>{fix.to}</strong>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}
