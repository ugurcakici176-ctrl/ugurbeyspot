"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  buildAdminWhatsappHref,
  useCanDeleteRecords,
} from "@/components/admin/admin-form-utils";
import AdminPageHeading from "@/components/admin/admin-page-heading";
import Icon from "@/components/ui/icon";
import {
  deleteProductAlert,
  getProductAlerts,
  PRODUCT_ALERT_LIMITS,
  PRODUCT_ALERT_STATUS_LABELS,
  type ProductAlert,
  type ProductAlertStatus,
  updateProductAlert,
} from "@/lib/product-alerts";
import { getProducts } from "@/lib/products";
import type { Product } from "@/lib/types";
import { buildTelUrl, formatCurrency, formatDate } from "@/lib/utils";

import styles from "./product-alerts-admin.module.css";

const SITE_ORIGIN = "https://ugurbeyspot.com";
const MAX_MATCHES = 12;

function getErrorMessage(reason: unknown, fallback: string): string {
  return reason instanceof Error && reason.message ? reason.message : fallback;
}

function normalize(value: string | undefined): string {
  return (value || "").trim().toLocaleLowerCase("tr-TR");
}

function productUrl(product: Product): string {
  return `${SITE_ORIGIN}/urunler/${product.slug}`;
}

function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] || fullName.trim();
}

function whatsappMessage(alert: ProductAlert, link?: string): string {
  const category = alert.category && alert.category !== "Diğer" ? alert.category : "ürün";
  const base = `Merhaba ${firstName(alert.fullName)}, Uğur Bey Spot'tan yazıyoruz. Aradığınız ${category} için elimize uygun bir ürün geldi: `;
  return link ? `${base}${link}` : base;
}

function whatsappHref(alert: ProductAlert, link?: string): string {
  const base = buildAdminWhatsappHref(alert.phone);
  return base ? `${base}?${new URLSearchParams({ text: whatsappMessage(alert, link) }).toString()}` : "";
}

/** Açıklamadaki anlamlı kelimeler (4+ harf). */
function keywords(text: string): string[] {
  return Array.from(
    new Set(
      normalize(text)
        .split(/[^\p{L}\p{N}]+/u)
        .filter((word) => word.length >= 4),
    ),
  ).slice(0, 12);
}

/**
 * Aynı kategorideki (kimlik ya da ad eşleşmesi) aktif ürünler; kategori
 * "Diğer"se ya da eşleşme yoksa açıklamadaki kelimelerle aranır. Bütçe
 * verilmişse fiyatı bütçeyi aşanlar elenir.
 */
function findMatches(alert: ProductAlert, products: Product[]): Product[] {
  const category = normalize(alert.category);
  const words = keywords(alert.description);
  const withinBudget = (product: Product) =>
    !alert.maxBudget || (Number.isFinite(product.price) && product.price <= alert.maxBudget);

  const scored = products
    .filter(withinBudget)
    .map((product) => {
      const sameCategory =
        (alert.categoryId && product.categoryId === alert.categoryId) ||
        (category && normalize(product.categoryName) === category);
      const haystack = normalize(`${product.title} ${product.shortDescription || ""}`);
      const hits = words.filter((word) => haystack.includes(word)).length;
      return { product, score: (sameCategory ? 10 : 0) + hits };
    })
    .filter((item) => item.score > 0);

  return scored
    .sort((a, b) => b.score - a.score || b.product.createdAt.localeCompare(a.product.createdAt))
    .slice(0, MAX_MATCHES)
    .map((item) => item.product);
}

export default function ProductAlertsAdminClient() {
  const canDelete = useCanDeleteRecords();
  const [items, setItems] = useState<ProductAlert[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | ProductAlertStatus>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<ProductAlertStatus>("new");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const next = await getProductAlerts();
      setItems(next);
      setSelectedId((current) => (current && next.some((x) => x.id === current) ? current : next[0]?.id || null));
    } catch (reason: unknown) {
      console.error("Product alerts load error:", reason);
      setError(getErrorMessage(reason, "Ürün talepleri yüklenemedi."));
    } finally {
      setLoading(false);
    }
  }, []);

  // Firestore is an external data source; load once when the admin view mounts.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    let active = true;
    void getProducts()
      .then((list) => {
        if (active) setProducts(list);
      })
      .catch((reason: unknown) => console.error("Products load error:", reason));
    return () => {
      active = false;
    };
  }, []);

  const selected = items.find((x) => x.id === selectedId) || null;

  // Keep the editable draft synchronized with the record selected in the list.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (selected) { setStatus(selected.status); setNote(selected.adminNote || ""); } }, [selected]);

  const visible = useMemo(() => {
    const term = normalize(search);
    return items.filter(
      (x) =>
        (filter === "all" || x.status === filter) &&
        normalize(`${x.fullName} ${x.phone} ${x.category} ${x.description} ${x.district || ""}`).includes(term),
    );
  }, [items, filter, search]);

  const matches = useMemo(() => (selected ? findMatches(selected, products) : []), [selected, products]);

  async function save() {
    if (!selected) return;
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      await updateProductAlert(selected.id, status, note);
      setNotice("Ürün talebi güncellendi.");
      await load();
    } catch (reason: unknown) {
      console.error("Product alert save error:", reason);
      setError(getErrorMessage(reason, "Ürün talebi kaydedilemedi."));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!selected || !window.confirm("Bu ürün talebi kalıcı olarak silinsin mi?")) return;
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      await deleteProductAlert(selected.id);
      setNotice("Ürün talebi silindi.");
      await load();
    } catch (reason: unknown) {
      console.error("Product alert delete error:", reason);
      setError(getErrorMessage(reason, "Ürün talebi silinemedi."));
    } finally {
      setSaving(false);
    }
  }

  async function copyLink(product: Product) {
    try {
      await navigator.clipboard.writeText(productUrl(product));
      setCopiedId(product.id);
      window.setTimeout(() => setCopiedId((current) => (current === product.id ? null : current)), 1800);
    } catch {
      window.prompt("Bağlantıyı kopyalayın:", productUrl(product));
    }
  }

  const waGeneral = selected ? whatsappHref(selected) : "";

  return <div className={`sell-admin ${styles.root}`}>
    <AdminPageHeading eyebrow="MÜŞTERİ TALEPLERİ" title="Ürün Talepleri" description="Aradığını bulamayan ziyaretçilerin haber listesi. Uygun ürün gelince arayın ya da bağlantısını WhatsApp'tan gönderin." />
    {error && <div className="admin-notice admin-notice--error" role="alert">{error}</div>}
    {notice && <div className="admin-notice admin-notice--info" role="status">{notice}</div>}
    <div className="sell-admin__metrics">
      <div><span>Toplam Talep</span><strong>{items.length}</strong><Icon name="inbox" /></div>
      <div><span>Yeni Bekleyen</span><strong>{items.filter((x) => x.status === "new").length}</strong><Icon name="bell" /></div>
      <div><span>Ürün Bulunan</span><strong>{items.filter((x) => x.status === "matched").length}</strong><Icon name="check" /></div>
    </div>
    <div className="sell-admin__toolbar">
      <label><Icon name="search" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="İsim, telefon, kategori, aranan ürün..." /></label>
      <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} aria-label="Durum filtresi"><option value="all">Tüm durumlar</option>{Object.entries(PRODUCT_ALERT_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
    </div>
    <div className="sell-admin__workspace">
      <div className="sell-admin__list">
        {loading ? <p>Ürün talepleri yükleniyor...</p> : visible.length === 0 ? <p>Bu filtrede talep bulunamadı.</p> : visible.map((item) => <button key={item.id} className={item.id === selectedId ? "is-active" : ""} onClick={() => setSelectedId(item.id)}>
          <i className={styles.listIcon} aria-hidden="true"><Icon name="bell" size={22} /></i><span><small>{item.category} · {formatDate(item.createdAt)}</small><strong>{item.fullName}</strong><em>{item.description}</em></span><b data-status={item.status}>{PRODUCT_ALERT_STATUS_LABELS[item.status]}</b>
        </button>)}
      </div>
      {selected ? <aside className="sell-admin__detail">
        <div className="sell-admin__identity">
          <div><small>{selected.category}</small><h2 className={styles.title}>{selected.description}</h2><p>{formatDate(selected.createdAt, { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })}{selected.sourcePage ? ` · ${selected.sourcePage}` : ""}</p></div>
          <div className={styles.contactButtons}>
            <a className="button button--dark" href={buildTelUrl(selected.phone)}><Icon name="phone" /> Ara</a>
            {waGeneral && <a className="button" href={waGeneral} target="_blank" rel="noreferrer"><Icon name="message-circle" /> WhatsApp</a>}
          </div>
        </div>
        <dl><div><dt>Müşteri</dt><dd>{selected.fullName}</dd></div><div><dt>Telefon</dt><dd>{selected.phone}</dd></div><div><dt>Konum</dt><dd>{selected.district || "Belirtilmedi"}</dd></div><div><dt>Bütçe</dt><dd>{selected.maxBudget ? `En fazla ${formatCurrency(selected.maxBudget)}` : "Belirtilmedi"}</dd></div><div><dt>Hesap</dt><dd>{selected.customerEmail || "Misafir"}</dd></div></dl>

        <section className={styles.matches} aria-labelledby="product-alert-matches">
          <header>
            <h3 id="product-alert-matches">Eşleşen ürünler</h3>
            <small>{selected.maxBudget ? `${selected.category} · ${formatCurrency(selected.maxBudget)} altı` : selected.category} · {matches.length} ürün</small>
          </header>
          {matches.length === 0 ? <p className={styles.empty}>Şu an bu talebe uyan aktif ürün yok. Yeni ürün ekledikçe burada görünür.</p> : <ul>
            {matches.map((product) => {
              const waLink = whatsappHref(selected, productUrl(product));
              return <li key={product.id}>
                {product.images?.[0]?.url ? <img src={product.images[0].url} alt="" /> : <i className={styles.thumbIcon} aria-hidden="true"><Icon name="package" size={20} /></i>}
                <span><strong>{product.title}</strong><small>{formatCurrency(product.price)}{product.categoryName ? ` · ${product.categoryName}` : ""}</small></span>
                <div className={styles.matchActions}>
                  <a href={`/urunler/${product.slug}`} target="_blank" rel="noreferrer" aria-label={`${product.title} ürününü aç`} title="Ürünü aç"><Icon name="external-link" size={17} /></a>
                  <button type="button" onClick={() => void copyLink(product)} aria-label={`${product.title} bağlantısını kopyala`} title="Bağlantıyı kopyala">{copiedId === product.id ? <Icon name="check" size={17} /> : <Icon name="link" size={17} />}</button>
                  {waLink && <a className={styles.waButton} href={waLink} target="_blank" rel="noreferrer"><Icon name="message-circle" size={16} /> Gönder</a>}
                </div>
              </li>;
            })}
          </ul>}
        </section>

        <div className="sell-admin__edit"><label><span>Süreç durumu</span><select value={status} onChange={(e) => setStatus(e.target.value as ProductAlertStatus)}>{Object.entries(PRODUCT_ALERT_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="wide"><span>Admin notu</span><textarea value={note} maxLength={PRODUCT_ALERT_LIMITS.adminNoteMax} onChange={(e) => setNote(e.target.value)} placeholder="Görüşme notu, önerilen ürün..." /></label></div>
        <div className="sell-admin__actions">{canDelete && <button className="button" onClick={remove} disabled={saving}><Icon name="trash" /> Sil</button>}<button className="button button--dark" onClick={save} disabled={saving}><Icon name="save" /> {saving ? "Kaydediliyor..." : "Değişiklikleri kaydet"}</button></div>
      </aside> : <div className="sell-admin__detail sell-admin__empty">İncelemek için bir talep seçin.</div>}
    </div>
  </div>;
}
