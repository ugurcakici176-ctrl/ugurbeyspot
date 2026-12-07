"use client";

import { useEffect, useMemo, useState } from "react";

import { useCanDeleteRecords } from "@/components/admin/admin-form-utils";
import {
  ContactBar,
  ErrorBanner,
  Facts,
  firstName,
  getErrorMessage,
  LeadCell,
  leadStyles as ls,
  LeadPage,
  normalizeSearch,
  Quote,
  RequestsNav,
  Section,
  SheetFooter,
  StatusPipeline,
  TimeCell,
  Timeline,
  useLeadFeedback,
  useNowMs,
  useRequestList,
  whatsappLink,
} from "@/components/admin/requests/lead-kit";
import {
  DataTable,
  EmptyState,
  FilterChips,
  LoadMore,
  PageHeader,
  RequestStatusBadge,
  SearchInput,
  Sheet,
  StatCard,
  StatGrid,
  StatusBadge,
  useConfirm,
  usePaged,
} from "@/components/admin/ui";
import Icon from "@/components/ui/icon";
import {
  deleteProductAlert,
  getProductAlerts,
  PRODUCT_ALERT_LIMITS,
  type ProductAlert,
  type ProductAlertStatus,
  updateProductAlert,
} from "@/lib/product-alerts";
import { getProducts } from "@/lib/products";
import type { Product } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";

import styles from "./product-alerts-admin.module.css";

type AlertFilter = "all" | ProductAlertStatus;

const FLOW: ProductAlertStatus[] = ["new", "contacted", "matched"];
const SIDE: ProductAlertStatus[] = ["closed"];

const SITE_ORIGIN = "https://ugurbeyspot.com";
const MAX_MATCHES = 12;

function productUrl(product: Product): string {
  return `${SITE_ORIGIN}/urunler/${product.slug}`;
}

function whatsappMessage(alert: ProductAlert, link?: string): string {
  const category = alert.category && alert.category !== "Diğer" ? alert.category : "ürün";
  const base = `Merhaba ${firstName(alert.fullName)}, Uğur Bey Spot'tan yazıyoruz. Aradığınız ${category} için elimize uygun bir ürün geldi: `;
  return link ? `${base}${link}` : base;
}

/** Açıklamadaki anlamlı kelimeler (4+ harf). */
function keywords(text: string): string[] {
  return Array.from(
    new Set(
      normalizeSearch(text)
        .split(/[^\p{L}\p{N}]+/u)
        .filter((word) => word.length >= 4),
    ),
  ).slice(0, 12);
}

/**
 * Aynı kategorideki (kimlik ya da ad eşleşmesi) ürünler; kategori "Diğer"se
 * ya da eşleşme yoksa açıklamadaki kelimelerle aranır. Bütçe verilmişse
 * fiyatı bütçeyi aşanlar elenir.
 */
function findMatches(alert: ProductAlert, products: Product[]): Product[] {
  const category = normalizeSearch(alert.category);
  const words = keywords(alert.description);
  const withinBudget = (product: Product) =>
    !alert.maxBudget || (Number.isFinite(product.price) && product.price <= alert.maxBudget);

  return products
    .filter(withinBudget)
    .map((product) => {
      const sameCategory =
        (alert.categoryId && product.categoryId === alert.categoryId) ||
        (category && normalizeSearch(product.categoryName) === category);
      const haystack = normalizeSearch(`${product.title} ${product.shortDescription || ""}`);
      const hits = words.filter((word) => haystack.includes(word)).length;
      return { product, score: (sameCategory ? 10 : 0) + hits };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || b.product.createdAt.localeCompare(a.product.createdAt))
    .slice(0, MAX_MATCHES)
    .map((item) => item.product);
}

export default function ProductAlertsAdminClient() {
  const list = useRequestList(getProductAlerts, "Ürün talepleri yüklenemedi.");
  const { items, loading, error, reload, open, setOpenId } = list;
  const nowMs = useNowMs();
  const [products, setProducts] = useState<Product[]>([]);
  const [filter, setFilter] = useState<AlertFilter>("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    let active = true;
    void getProducts()
      .then((next) => {
        if (active) setProducts(next);
      })
      .catch((reason: unknown) => console.error("Products load error:", reason));
    return () => {
      active = false;
    };
  }, []);

  const matchCounts = useMemo(() => {
    const result = new Map<string, number>();
    for (const item of items) result.set(item.id, findMatches(item, products).length);
    return result;
  }, [items, products]);

  const counts = useMemo(() => {
    const result: Record<AlertFilter, number> = { all: items.length, new: 0, contacted: 0, matched: 0, closed: 0 };
    for (const item of items) result[item.status] += 1;
    return result;
  }, [items]);

  const openWithMatches = useMemo(
    () => items.filter((item) => item.status !== "closed" && item.status !== "matched" && (matchCounts.get(item.id) ?? 0) > 0).length,
    [items, matchCounts],
  );

  const visible = useMemo(() => {
    const term = normalizeSearch(search);
    return items.filter(
      (item) =>
        (filter === "all" || item.status === filter) &&
        (!term ||
          normalizeSearch([item.fullName, item.phone, item.category, item.description, item.district, item.adminNote].join(" ")).includes(
            term,
          )),
    );
  }, [items, filter, search]);

  const paged = usePaged(visible, 25, `${filter}|${search}`);

  return (
    <LeadPage>
      <RequestsNav />
      <PageHeader
        eyebrow="TALEPLER"
        title="Ürün talepleri"
        description="“Haber ver” listesi: aradığını bulamayan ziyaretçiler. Uygun ürün gelince ara ya da bağlantısını WhatsApp'tan gönder."
        actions={
          <button type="button" className="admin-secondary-button" onClick={() => void reload()} disabled={loading}>
            <Icon name="refresh" size={16} /> Yenile
          </button>
        }
      />

      <ErrorBanner message={error} onRetry={() => void reload()} />

      <StatGrid>
        <StatCard icon="inbox" tone="ink" label="Toplam talep" value={counts.all} loading={loading} />
        <StatCard
          icon="bell"
          tone={counts.new > 0 ? "gold" : "default"}
          label="Yeni bekleyen"
          value={counts.new}
          hint={counts.new > 0 ? "Henüz aranmadı" : "Hepsi arandı"}
          loading={loading}
        />
        <StatCard
          icon="sparkles"
          tone="info"
          label="Eşleşmesi olan"
          value={openWithMatches}
          hint="Açık talep, stokta uygun ürün var"
          loading={loading}
        />
        <StatCard icon="check" tone="success" label="Ürün bulunan" value={counts.matched} loading={loading} />
      </StatGrid>

      <DataTable<ProductAlert>
        caption="Ürün talepleri"
        rows={paged.items}
        getRowId={(row) => row.id}
        onRowClick={(row) => setOpenId(row.id)}
        selectedId={open?.id}
        loading={loading}
        toolbar={
          <>
            <SearchInput value={search} onChange={setSearch} placeholder="İsim, telefon, kategori, aranan ürün" />
            <FilterChips<AlertFilter>
              ariaLabel="Durum filtresi"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "Tümü", count: counts.all },
                { value: "new", label: "Yeni", count: counts.new, highlight: true },
                { value: "contacted", label: "Arandı", count: counts.contacted },
                { value: "matched", label: "Ürün bulundu", count: counts.matched },
                { value: "closed", label: "Kapandı", count: counts.closed },
              ]}
            />
          </>
        }
        columns={[
          {
            key: "customer",
            header: "Müşteri",
            primary: true,
            sortValue: (row) => row.fullName,
            cell: (row) => (
              <LeadCell
                name={row.fullName}
                sub={`${row.phone}${row.district ? ` · ${row.district}` : ""}`}
                isNew={row.status === "new"}
              />
            ),
          },
          {
            key: "wanted",
            header: "Aranan",
            sortValue: (row) => row.category,
            cell: (row) => (
              <span className={ls.leadText}>
                <span className={ls.clamp}>{row.description}</span>
                <small>{row.category}</small>
              </span>
            ),
          },
          {
            key: "budget",
            header: "Bütçe",
            align: "right",
            sortValue: (row) => row.maxBudget ?? null,
            cell: (row) => (row.maxBudget ? <span className={ls.money}>{formatCurrency(row.maxBudget)}</span> : "—"),
          },
          {
            key: "matches",
            header: "Eşleşen",
            sortValue: (row) => matchCounts.get(row.id) ?? 0,
            cell: (row) => {
              const count = matchCounts.get(row.id) ?? 0;
              return count > 0 ? (
                <StatusBadge tone="success" dot={false}>
                  {count} ürün
                </StatusBadge>
              ) : (
                <span className={ls.timeCell}>—</span>
              );
            },
          },
          {
            key: "status",
            header: "Durum",
            sortValue: (row) => [...FLOW, ...SIDE].indexOf(row.status),
            cell: (row) => <RequestStatusBadge kind="alert" status={row.status} />,
          },
          {
            key: "date",
            header: "Geliş",
            hideOnMobile: true,
            sortValue: (row) => row.createdAt,
            cell: (row) => <TimeCell iso={row.createdAt} nowMs={nowMs} />,
          },
        ]}
        empty={
          items.length === 0 ? (
            <EmptyState icon="bell" title="Henüz ürün talebi yok" description="Sitedeki “Haber ver” formundan gelen talepler burada listelenir." />
          ) : (
            <EmptyState icon="search" title="Eşleşen talep yok" description="Aramayı ya da durum filtresini değiştir." size="compact" />
          )
        }
        footer={<LoadMore {...paged} />}
      />

      {open && (
        <AlertDetail
          key={`${open.id}|${open.updatedAt}`}
          alert={open}
          products={products}
          nowMs={nowMs}
          onClose={() => setOpenId(null)}
          onSaved={() => void reload(true)}
          onDeleted={() => {
            list.removeLocal(open.id);
            setOpenId(null);
          }}
        />
      )}
    </LeadPage>
  );
}

function AlertDetail({
  alert,
  products,
  nowMs,
  onClose,
  onSaved,
  onDeleted,
}: {
  alert: ProductAlert;
  products: Product[];
  nowMs: number;
  onClose: () => void;
  onSaved: () => void;
  onDeleted: () => void;
}) {
  const canDelete = useCanDeleteRecords();
  const { toast, refreshBadges } = useLeadFeedback();
  const { confirm, dialog } = useConfirm();
  const [status, setStatus] = useState<ProductAlertStatus>(alert.status);
  const [note, setNote] = useState(alert.adminNote || "");
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const matches = useMemo(() => findMatches(alert, products), [alert, products]);
  const dirty = status !== alert.status || note !== (alert.adminNote || "");

  async function persist(nextStatus: ProductAlertStatus, successText: string) {
    setBusy(true);
    try {
      await updateProductAlert(alert.id, nextStatus, note);
      toast.success(successText);
      refreshBadges();
      onSaved();
    } catch (reason: unknown) {
      toast.error("Kaydedilemedi", getErrorMessage(reason, "Ürün talebi kaydedilemedi."));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    const ok = await confirm({
      title: "Ürün talebi silinsin mi?",
      description: `${alert.fullName} adlı müşterinin talebi kalıcı olarak silinir. Bu işlem geri alınamaz.`,
      confirmLabel: "Kalıcı olarak sil",
      tone: "danger",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await deleteProductAlert(alert.id);
      toast.success("Ürün talebi silindi");
      refreshBadges();
      onDeleted();
    } catch (reason: unknown) {
      toast.error("Silinemedi", getErrorMessage(reason, "Ürün talebi silinemedi."));
      setBusy(false);
    }
  }

  async function copyLink(product: Product) {
    try {
      await navigator.clipboard.writeText(productUrl(product));
      setCopiedId(product.id);
      toast.success("Bağlantı kopyalandı", product.title);
    } catch {
      toast.error("Kopyalanamadı", productUrl(product));
    }
  }

  return (
    <>
      {dialog}
      <Sheet
        open
        onClose={onClose}
        size="lg"
        title={alert.fullName || "Ürün talebi"}
        description={`Haber ver · ${alert.category}`}
        headerExtra={<RequestStatusBadge kind="alert" status={alert.status} size="md" />}
        footer={
          <SheetFooter
            start={
              canDelete ? (
                <button type="button" className="admin-danger-button" onClick={() => void remove()} disabled={busy}>
                  <Icon name="trash" size={16} /> Sil
                </button>
              ) : undefined
            }
          >
            <button
              type="button"
              className="admin-secondary-button"
              disabled={busy || !dirty}
              onClick={() => {
                setStatus(alert.status);
                setNote(alert.adminNote || "");
              }}
            >
              Sıfırla
            </button>
            <button
              type="button"
              className="admin-primary-button"
              disabled={busy || !dirty}
              onClick={() => void persist(status, "Ürün talebi güncellendi")}
            >
              <Icon name="save" size={16} /> {busy ? "Kaydediliyor…" : "Kaydet"}
            </button>
          </SheetFooter>
        }
      >
        <div className={ls.detail}>
          <div className={ls.hero}>
            <ContactBar
              phone={alert.phone}
              email={alert.customerEmail}
              emailSubject="Uğur Bey Spot: aradığınız ürün"
              whatsappText={whatsappMessage(alert)}
            />
            <div className={ls.kpis}>
              <div className={ls.kpi}>
                <span>Kategori</span>
                <strong>{alert.category || "—"}</strong>
              </div>
              <div className={ls.kpi}>
                <span>Konum</span>
                <strong>{alert.district || "—"}</strong>
              </div>
              <div className={`${ls.kpi} ${ls.kpiGold}`}>
                <span>En fazla bütçe</span>
                <strong>{alert.maxBudget ? formatCurrency(alert.maxBudget) : "Belirtilmedi"}</strong>
              </div>
            </div>
          </div>

          <Section title="Aradığı ürün" icon="search">
            <Quote>{alert.description}</Quote>
          </Section>

          <Section
            title="Eşleşen ürünler"
            icon="package"
            meta={`${matches.length} ürün${alert.maxBudget ? ` · ${formatCurrency(alert.maxBudget)} altı` : ""}`}
          >
            {matches.length === 0 ? (
              <p className={ls.muted}>Şu an bu talebe uyan ürün yok. Yeni ürün ekledikçe burada görünür.</p>
            ) : (
              <ul className={ls.itemList}>
                {matches.map((product) => {
                  const waLink = whatsappLink(alert.phone, whatsappMessage(alert, productUrl(product)));
                  const image = product.images?.find((item) => item?.url)?.url;
                  return (
                    <li key={product.id} className={`${ls.itemRow} ${styles.match}`}>
                      {image ? (
                        <img className={styles.thumb} src={image} alt="" loading="lazy" />
                      ) : (
                        <span className={`${styles.thumb} ${styles.thumbIcon}`} aria-hidden="true">
                          <Icon name="package" size={18} />
                        </span>
                      )}
                      <a className={ls.itemLink} href={`/urunler/${product.slug}`} target="_blank" rel="noreferrer">
                        <strong>{product.title}</strong>
                        <small>
                          {formatCurrency(product.price)}
                          {product.categoryName ? ` · ${product.categoryName}` : ""}
                        </small>
                      </a>
                      <div className={styles.matchActions}>
                        <button
                          type="button"
                          className="admin-icon-button"
                          onClick={() => void copyLink(product)}
                          aria-label={`${product.title} bağlantısını kopyala`}
                          title="Bağlantıyı kopyala"
                        >
                          <Icon name={copiedId === product.id ? "check" : "link"} size={17} />
                        </button>
                        {waLink && (
                          <a className={styles.waButton} href={waLink} target="_blank" rel="noreferrer">
                            <Icon name="message-circle" size={16} /> Gönder
                          </a>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>

          <Section title="Durum" icon="layers">
            <StatusPipeline kind="alert" flow={FLOW} side={SIDE} value={status} saved={alert.status} onChange={setStatus} disabled={busy} />
          </Section>

          <Section title="Admin notu" icon="edit">
            <label className="admin-field">
              <span className="a-sr-only">Admin notu</span>
              <textarea
                rows={3}
                value={note}
                maxLength={PRODUCT_ALERT_LIMITS.adminNoteMax}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Görüşme notu, önerilen ürün…"
                disabled={busy}
              />
            </label>
          </Section>

          <Section title="Müşteri" icon="users">
            <Facts
              items={[
                { label: "Ad soyad", value: alert.fullName || "—" },
                { label: "Telefon", value: alert.phone || "—" },
                { label: "Hesap", value: alert.customerEmail || "Misafir" },
                { label: "Form", value: alert.sourcePage ? <code>{alert.sourcePage}</code> : "—" },
              ]}
            />
          </Section>

          <Section title="Zaman çizelgesi" icon="clock" meta="Ayrıntılı durum geçmişi tutulmuyor">
            <Timeline
              nowMs={nowMs}
              events={[
                { label: "Talep geldi", at: alert.createdAt, tone: "gold" },
                alert.updatedAt !== alert.createdAt
                  ? { label: "Son güncelleme", at: alert.updatedAt, tone: alert.status === "matched" ? "success" : "info" }
                  : { label: "" },
              ]}
            />
          </Section>
        </div>
      </Sheet>
    </>
  );
}
