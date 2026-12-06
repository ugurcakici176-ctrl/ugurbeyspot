"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  buildAdminWhatsappHref,
  useCanDeleteRecords,
} from "@/components/admin/admin-form-utils";
import AdminPageHeading from "@/components/admin/admin-page-heading";
import Icon from "@/components/ui/icon";
import {
  districtLabel,
  formatHours,
  FURNISHING,
  getMovingService,
  HOME_SIZES,
  MOVING_EXTRAS,
  MOVING_ITEMS,
} from "@/lib/moving-data";
import {
  deleteMovingRequest,
  getMovingRequests,
  MOVING_LIMITS,
  MOVING_STATUS_LABELS,
  MOVING_STATUSES,
  MOVING_TIME_SLOTS,
  type MovingRequest,
  type MovingRequestStatus,
  type MovingRequestStop,
  updateMovingRequest,
} from "@/lib/moving-requests";
import { buildTelUrl, formatCurrency, formatDate } from "@/lib/utils";

import styles from "./moving-requests-admin.module.css";

const ITEM_LABELS = new Map(MOVING_ITEMS.map((item) => [item.id, item.label]));
const EXTRA_LABELS = new Map<string, string>(MOVING_EXTRAS.map((item) => [item.id, item.label]));
const HOME_SIZE_LABELS = new Map<string, string>(HOME_SIZES.map((item) => [item.id, item.label]));
const FURNISHING_LABELS = new Map<string, string>(FURNISHING.map((item) => [item.id, item.label]));
const TIME_SLOT_LABELS = new Map<string, string>(MOVING_TIME_SLOTS.map((item) => [item.id, item.label]));

function getErrorMessage(reason: unknown, fallback: string): string {
  return reason instanceof Error && reason.message ? reason.message : fallback;
}

function normalize(value: string | undefined): string {
  return (value || "").trim().toLocaleLowerCase("tr-TR");
}

function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] || fullName.trim();
}

function serviceName(request: MovingRequest): string {
  return getMovingService(request.service)?.name || "Nakliye";
}

function routeText(request: MovingRequest): string {
  return `${districtLabel(request.from)} → ${districtLabel(request.to)}`;
}

function floorText(stop: MovingRequestStop): string {
  const floor = stop.floor === 0 ? "Zemin kat" : stop.floor < 0 ? `Bodrum ${Math.abs(stop.floor)}. kat` : `${stop.floor}. kat`;
  return `${floor} · ${stop.elevator ? "Asansör var" : "Asansör yok"}`;
}

function formatMoveDate(value: string | undefined): string {
  if (!value) return "";
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", weekday: "long" });
}

function dateText(request: MovingRequest): string {
  const parts: string[] = [];
  parts.push(request.moveDate ? formatMoveDate(request.moveDate) : "Tarih belirtilmedi");
  if (request.flexibleDate) parts.push("esnek");
  if (request.timeSlot) parts.push(TIME_SLOT_LABELS.get(request.timeSlot) || request.timeSlot);
  return parts.join(" · ");
}

function parsePrice(value: string): number | null {
  const digits = value.replace(/[^\d]/g, "");
  if (!digits) return null;
  const price = Number(digits);
  return Number.isFinite(price) && price > 0 && price <= MOVING_LIMITS.maxQuotedPrice ? price : null;
}

function whatsappMessage(request: MovingRequest, price: number | null, scheduledAt: string): string {
  let text = `Merhaba ${firstName(request.fullName)}, Uğur Bey Spot'tan yazıyoruz. ${routeText(request)} ${serviceName(request).toLocaleLowerCase("tr-TR")} talebinizi aldık.`;
  if (price) text += ` Taşıma için fiyatımız ${formatCurrency(price)}.`;
  if (scheduledAt.trim()) text += ` Planladığımız zaman: ${scheduledAt.trim()}.`;
  text += price ? " Uygunsa onaylamanız yeterli." : " Detayları konuşmak için uygun olduğunuz bir zaman var mı?";
  return text;
}

function whatsappHref(request: MovingRequest, price: number | null, scheduledAt: string): string {
  const base = buildAdminWhatsappHref(request.phone);
  return base ? `${base}?${new URLSearchParams({ text: whatsappMessage(request, price, scheduledAt) }).toString()}` : "";
}

function StopCard({ label, stop }: { label: string; stop: MovingRequestStop }) {
  return <div className={styles.stop}>
    <small>{label}</small>
    <strong>{districtLabel(stop)}</strong>
    <span>{floorText(stop)}</span>
    {stop.address && <em>{stop.address}</em>}
  </div>;
}

export default function MovingRequestsAdminClient() {
  const canDelete = useCanDeleteRecords();
  const [items, setItems] = useState<MovingRequest[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | MovingRequestStatus>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<MovingRequestStatus>("new");
  const [price, setPrice] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const next = await getMovingRequests();
      setItems(next);
      setSelectedId((current) => (current && next.some((x) => x.id === current) ? current : next[0]?.id || null));
    } catch (reason: unknown) {
      console.error("Moving requests load error:", reason);
      setError(getErrorMessage(reason, "Nakliye talepleri yüklenemedi."));
    } finally {
      setLoading(false);
    }
  }, []);

  // Firestore is an external data source; load once when the admin view mounts.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  const selected = items.find((x) => x.id === selectedId) || null;

  // Keep the editable draft synchronized with the record selected in the list.
  useEffect(() => {
    if (!selected) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStatus(selected.status);
    setPrice(selected.quotedPrice ? String(selected.quotedPrice) : "");
    setScheduledAt(selected.scheduledAt || "");
    setNote(selected.adminNote || "");
  }, [selected]);

  const counts = useMemo(() => {
    const result: Record<string, number> = { all: items.length };
    for (const key of MOVING_STATUSES) result[key] = 0;
    for (const item of items) result[item.status] = (result[item.status] || 0) + 1;
    return result;
  }, [items]);

  const visible = useMemo(() => {
    const term = normalize(search);
    return items.filter(
      (x) =>
        (filter === "all" || x.status === filter) &&
        normalize(
          `${x.fullName} ${x.phone} ${serviceName(x)} ${routeText(x)} ${x.from.address || ""} ${x.to.address || ""} ${x.note || ""} ${x.adminNote || ""}`,
        ).includes(term),
    );
  }, [items, filter, search]);

  async function save() {
    if (!selected) return;
    setError(null);
    setNotice(null);
    if (price.trim() && parsePrice(price) === null) {
      setError("Fiyatı TL olarak, 1 ile 10.000.000 arasında yazın.");
      return;
    }
    setSaving(true);
    try {
      await updateMovingRequest(selected.id, { status, adminNote: note, quotedPrice: parsePrice(price), scheduledAt });
      setNotice("Nakliye talebi güncellendi.");
      await load();
    } catch (reason: unknown) {
      console.error("Moving request save error:", reason);
      setError(getErrorMessage(reason, "Nakliye talebi kaydedilemedi."));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!selected || !window.confirm("Bu nakliye talebi kalıcı olarak silinsin mi?")) return;
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      await deleteMovingRequest(selected.id);
      setNotice("Nakliye talebi silindi.");
      await load();
    } catch (reason: unknown) {
      console.error("Moving request delete error:", reason);
      setError(getErrorMessage(reason, "Nakliye talebi silinemedi."));
    } finally {
      setSaving(false);
    }
  }

  const draftPrice = parsePrice(price);
  const waHref = selected ? whatsappHref(selected, draftPrice, scheduledAt) : "";
  const itemEntries = selected ? Object.entries(selected.items).filter(([, count]) => count > 0) : [];
  const itemTotal = itemEntries.reduce((sum, [, count]) => sum + count, 0);
  const active = (counts.contacted || 0) + (counts.quoted || 0) + (counts.scheduled || 0);

  return <div className={`sell-admin ${styles.root}`}>
    <AdminPageHeading eyebrow="NAKLİYE" title="Nakliye Talepleri" description="Nakliye sayfasından gelen taşıma talepleri. Arayın, fiyat verin, tarihi planlayın; fiyatı WhatsApp'tan tek dokunuşla gönderin." />
    {error && <div className="admin-notice admin-notice--error" role="alert">{error}</div>}
    {notice && <div className="admin-notice admin-notice--info" role="status">{notice}</div>}
    <div className="sell-admin__metrics">
      <div><span>Toplam Talep</span><strong>{items.length}</strong><Icon name="inbox" /></div>
      <div><span>Yeni Bekleyen</span><strong>{counts.new || 0}</strong><Icon name="bell" /></div>
      <div><span>Süreçte (arandı / fiyat / plan)</span><strong>{active}</strong><Icon name="clock" /></div>
    </div>
    <div className="sell-admin__toolbar">
      <label><Icon name="search" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="İsim, telefon, ilçe, adres, not..." /></label>
    </div>
    <div className={styles.chips} role="group" aria-label="Durum filtresi">
      {(["all", ...MOVING_STATUSES] as const).map((key) => <button
        key={key}
        type="button"
        data-status={key}
        aria-pressed={filter === key}
        className={filter === key ? styles.chipActive : undefined}
        onClick={() => setFilter(key)}
      >
        {key === "all" ? "Tümü" : MOVING_STATUS_LABELS[key]}<span>{counts[key] || 0}</span>
      </button>)}
    </div>
    <div className="sell-admin__workspace">
      <div className="sell-admin__list">
        {loading ? <p>Nakliye talepleri yükleniyor...</p> : visible.length === 0 ? <p>Bu filtrede talep bulunamadı.</p> : visible.map((item) => <button key={item.id} className={item.id === selectedId ? "is-active" : ""} onClick={() => setSelectedId(item.id)}>
          <i className={styles.listIcon} aria-hidden="true"><Icon name="map-pin" size={22} /></i><span><small>{serviceName(item)} · {formatDate(item.createdAt)}</small><strong>{item.fullName}</strong><em>{routeText(item)}{item.moveDate ? ` · ${formatDate(`${item.moveDate}T12:00:00`, { day: "numeric", month: "short" })}` : ""}</em></span><b data-status={item.status}>{MOVING_STATUS_LABELS[item.status]}</b>
        </button>)}
      </div>
      {selected ? <aside className="sell-admin__detail">
        <div className="sell-admin__identity">
          <div><small>{serviceName(selected)}</small><h2 className={styles.title}>{routeText(selected)}</h2><p>{formatDate(selected.createdAt, { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })}{selected.sourcePage ? ` · ${selected.sourcePage}` : ""}</p></div>
          <div className={styles.contactButtons}>
            <a className="button button--dark" href={buildTelUrl(selected.phone)}><Icon name="phone" /> Ara</a>
            {waHref && <a className={`button ${styles.waButton}`} href={waHref} target="_blank" rel="noreferrer"><Icon name="message-circle" /> WhatsApp</a>}
          </div>
        </div>

        <dl className={styles.facts}>
          <div><dt>Müşteri</dt><dd>{selected.fullName}</dd></div>
          <div><dt>Telefon</dt><dd>{selected.phone}</dd></div>
          <div><dt>Hizmet</dt><dd>{serviceName(selected)}</dd></div>
          <div><dt>Ev</dt><dd>{selected.homeSize ? HOME_SIZE_LABELS.get(selected.homeSize) || selected.homeSize : "—"}{selected.furnishing ? ` · ${FURNISHING_LABELS.get(selected.furnishing) || selected.furnishing}` : ""}</dd></div>
          <div><dt>Taşıma zamanı</dt><dd>{dateText(selected)}</dd></div>
          <div><dt>Hesap</dt><dd>{selected.customerEmail || "Misafir"}</dd></div>
        </dl>

        <section className={styles.block} aria-labelledby="moving-route">
          <header><h3 id="moving-route">Güzergâh</h3>{selected.estimate?.km ? <small>~{selected.estimate.km.toLocaleString("tr-TR")} km</small> : null}</header>
          <div className={styles.route}>
            <StopCard label="Nereden" stop={selected.from} />
            <i aria-hidden="true"><Icon name="arrow-right" size={20} /></i>
            <StopCard label="Nereye" stop={selected.to} />
          </div>
        </section>

        {selected.estimate && <section className={styles.block} aria-labelledby="moving-estimate">
          <header><h3 id="moving-estimate">Ön hesap</h3><small>Ziyaretçinin hesaplayıcı sonucu</small></header>
          <dl className={styles.estimate}>
            <div><dt>Hacim</dt><dd>{selected.estimate.volume.toLocaleString("tr-TR", { maximumFractionDigits: 1 })} m³</dd></div>
            <div><dt>Araç</dt><dd>{selected.estimate.vehicle || "—"}</dd></div>
            <div><dt>Ekip</dt><dd>{selected.estimate.crew ? `${selected.estimate.crew} kişi` : "—"}</dd></div>
            <div><dt>Süre</dt><dd>{formatHours(selected.estimate.hoursMin, selected.estimate.hoursMax)}</dd></div>
            <div><dt>Mesafe</dt><dd>{selected.estimate.km ? `${selected.estimate.km.toLocaleString("tr-TR")} km` : "—"}</dd></div>
          </dl>
        </section>}

        <section className={styles.block} aria-labelledby="moving-items">
          <header><h3 id="moving-items">Eşyalar</h3><small>{itemTotal ? `${itemTotal} parça` : "Seçilmedi"}</small></header>
          {itemEntries.length === 0 ? <p className={styles.empty}>Tek tek eşya seçilmemiş{selected.homeSize ? "; ev büyüklüğüne göre hesaplandı" : ""}.</p> : <ul className={styles.tags}>
            {itemEntries.map(([id, count]) => <li key={id}>{ITEM_LABELS.get(id) || id}<b>×{count}</b></li>)}
          </ul>}
          {selected.extras.length > 0 && <ul className={styles.extras}>
            {selected.extras.map((id) => <li key={id}><Icon name="check" size={15} /> {EXTRA_LABELS.get(id) || id}</li>)}
          </ul>}
        </section>

        {selected.note && <section className={styles.block} aria-labelledby="moving-note">
          <header><h3 id="moving-note">Müşteri notu</h3></header>
          <p className={styles.note}>{selected.note}</p>
        </section>}

        <div className="sell-admin__edit">
          <label><span>Süreç durumu</span><select value={status} onChange={(e) => setStatus(e.target.value as MovingRequestStatus)}>{MOVING_STATUSES.map((value) => <option key={value} value={value}>{MOVING_STATUS_LABELS[value]}</option>)}</select></label>
          <label><span>Verilen fiyat (TL)</span><input inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Örn. 7500" /></label>
          <label className="wide"><span>Planlanan tarih / saat</span><input value={scheduledAt} maxLength={40} onChange={(e) => setScheduledAt(e.target.value)} placeholder="Örn. 20 Aralık Cumartesi 09:00" /></label>
          <label className="wide"><span>Admin notu</span><textarea value={note} maxLength={MOVING_LIMITS.adminNoteMax} onChange={(e) => setNote(e.target.value)} placeholder="Görüşme notu, keşif bilgisi, ekip..." /></label>
        </div>
        <div className="sell-admin__actions">{canDelete && <button className="button" onClick={remove} disabled={saving}><Icon name="trash" /> Sil</button>}<button className="button button--dark" onClick={save} disabled={saving}><Icon name="save" /> {saving ? "Kaydediliyor..." : "Değişiklikleri kaydet"}</button></div>
      </aside> : <div className="sell-admin__detail sell-admin__empty">İncelemek için bir talep seçin.</div>}
    </div>
  </div>;
}
