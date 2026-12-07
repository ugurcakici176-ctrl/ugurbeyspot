"use client";

import { useMemo, useState } from "react";

import { useCanDeleteRecords } from "@/components/admin/admin-form-utils";
import {
  AttributionPanel,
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
  SourceTag,
  StatusPipeline,
  summarizeSource,
  TimeCell,
  Timeline,
  useLeadFeedback,
  useNowMs,
  useRequestList,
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
  useConfirm,
  usePaged,
} from "@/components/admin/ui";
import Icon from "@/components/ui/icon";
import {
  districtLabel,
  estimateMoving,
  formatHours,
  FURNISHING,
  getMovingService,
  HOME_SIZES,
  MOVING_EXTRAS,
  MOVING_ITEMS,
  VEHICLES,
} from "@/lib/moving-data";
import {
  deleteMovingRequest,
  getMovingRequests,
  MOVING_LIMITS,
  MOVING_TIME_SLOTS,
  type MovingRequest,
  type MovingRequestStatus,
  type MovingRequestStop,
  updateMovingRequest,
} from "@/lib/moving-requests";
import { formatCurrency } from "@/lib/utils";

import styles from "./moving-requests-admin.module.css";

type MovingFilter = "all" | MovingRequestStatus;

const FLOW: MovingRequestStatus[] = ["new", "contacted", "quoted", "scheduled", "done"];
const SIDE: MovingRequestStatus[] = ["cancelled"];

const ITEM_LABELS = new Map(MOVING_ITEMS.map((item) => [item.id, item.label]));
const EXTRA_LABELS = new Map<string, string>(MOVING_EXTRAS.map((item) => [item.id, item.label]));
const HOME_SIZE_LABELS = new Map<string, string>(HOME_SIZES.map((item) => [item.id, item.label]));
const FURNISHING_LABELS = new Map<string, string>(FURNISHING.map((item) => [item.id, item.label]));
const TIME_SLOT_LABELS = new Map<string, string>(MOVING_TIME_SLOTS.map((item) => [item.id, item.label]));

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

function formatMoveDate(value: string | undefined, short = false): string {
  if (!value) return "";
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(
    "tr-TR",
    short ? { day: "numeric", month: "short", weekday: "short" } : { day: "numeric", month: "long", year: "numeric", weekday: "long" },
  );
}

function dateText(request: MovingRequest): string {
  const parts: string[] = [request.moveDate ? formatMoveDate(request.moveDate) : "Tarih belirtilmedi"];
  if (request.flexibleDate) parts.push("esnek");
  if (request.timeSlot) parts.push(TIME_SLOT_LABELS.get(request.timeSlot) || request.timeSlot);
  return parts.join(" · ");
}

/** Mevcut sayfadaki gibi: yalnız rakamlar, 1 – 10.000.000 TL. */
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

export default function MovingRequestsAdminClient() {
  const list = useRequestList(getMovingRequests, "Nakliye talepleri yüklenemedi.");
  const { items, loading, error, reload, open, setOpenId } = list;
  const nowMs = useNowMs();
  const [filter, setFilter] = useState<MovingFilter>("all");
  const [search, setSearch] = useState("");

  const counts = useMemo(() => {
    const result: Record<MovingFilter, number> = {
      all: items.length,
      new: 0,
      contacted: 0,
      quoted: 0,
      scheduled: 0,
      done: 0,
      cancelled: 0,
    };
    for (const item of items) result[item.status] += 1;
    return result;
  }, [items]);

  const quotedTotal = useMemo(
    () =>
      items
        .filter((item) => item.status === "quoted" || item.status === "scheduled")
        .reduce((sum, item) => sum + (item.quotedPrice ?? 0), 0),
    [items],
  );

  const visible = useMemo(() => {
    const term = normalizeSearch(search);
    return items.filter(
      (item) =>
        (filter === "all" || item.status === filter) &&
        (!term ||
          normalizeSearch(
            [
              item.fullName,
              item.phone,
              serviceName(item),
              routeText(item),
              item.from.address,
              item.to.address,
              item.note,
              item.adminNote,
              item.scheduledAt,
            ].join(" "),
          ).includes(term)),
    );
  }, [items, filter, search]);

  const paged = usePaged(visible, 25, `${filter}|${search}`);

  return (
    <LeadPage>
      <RequestsNav />
      <PageHeader
        eyebrow="TALEPLER"
        title="Nakliye talepleri"
        description="Nakliye sayfasından gelen taşıma talepleri. Ara, fiyat ver, tarihi planla; fiyatı WhatsApp'tan tek dokunuşla gönder."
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
          hint={counts.new > 0 ? "Aranmayı bekliyor" : "Hepsi arandı"}
          loading={loading}
        />
        <StatCard
          icon="clock"
          tone="info"
          label="Süreçte"
          value={counts.contacted + counts.quoted}
          hint="Arandı / fiyat verildi"
          loading={loading}
        />
        <StatCard
          icon="truck"
          tone="success"
          label="Planlanan"
          value={counts.scheduled}
          hint={quotedTotal ? `Açık fiyat ${formatCurrency(quotedTotal)}` : undefined}
          loading={loading}
        />
      </StatGrid>

      <DataTable<MovingRequest>
        caption="Nakliye talepleri"
        rows={paged.items}
        getRowId={(row) => row.id}
        onRowClick={(row) => setOpenId(row.id)}
        selectedId={open?.id}
        loading={loading}
        toolbar={
          <>
            <SearchInput value={search} onChange={setSearch} placeholder="İsim, telefon, ilçe, adres, not ara" />
            <FilterChips<MovingFilter>
              ariaLabel="Durum filtresi"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "Tümü", count: counts.all },
                { value: "new", label: "Yeni", count: counts.new, highlight: true },
                { value: "contacted", label: "Arandı", count: counts.contacted },
                { value: "quoted", label: "Fiyat verildi", count: counts.quoted },
                { value: "scheduled", label: "Planlandı", count: counts.scheduled },
                { value: "done", label: "Tamamlandı", count: counts.done },
                { value: "cancelled", label: "İptal", count: counts.cancelled },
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
            cell: (row) => <LeadCell name={row.fullName} sub={row.phone} isNew={row.status === "new"} />,
          },
          {
            key: "route",
            header: "Güzergâh",
            sortValue: (row) => routeText(row),
            cell: (row) => (
              <span className={ls.leadText}>
                <span className={ls.clamp}>{routeText(row)}</span>
                <small>
                  {serviceName(row)}
                  {row.estimate?.vehicle ? ` · ${row.estimate.vehicle}` : ""}
                </small>
              </span>
            ),
          },
          {
            key: "moveDate",
            header: "Taşıma",
            sortValue: (row) => row.moveDate ?? null,
            cell: (row) =>
              row.scheduledAt ? (
                <span className={styles.scheduled}>
                  <Icon name="check" size={13} /> {row.scheduledAt}
                </span>
              ) : row.moveDate ? (
                formatMoveDate(row.moveDate, true)
              ) : (
                <span className={ls.timeCell}>{row.flexibleDate ? "Esnek" : "—"}</span>
              ),
          },
          {
            key: "price",
            header: "Fiyat",
            align: "right",
            sortValue: (row) => row.quotedPrice ?? null,
            cell: (row) => (row.quotedPrice ? <span className={ls.money}>{formatCurrency(row.quotedPrice)}</span> : "—"),
          },
          {
            key: "source",
            header: "Kaynak",
            hideOnMobile: true,
            sortValue: (row) => summarizeSource(row.tracking).label,
            cell: (row) => <SourceTag tracking={row.tracking} />,
          },
          {
            key: "status",
            header: "Durum",
            sortValue: (row) => [...FLOW, ...SIDE].indexOf(row.status),
            cell: (row) => <RequestStatusBadge kind="moving" status={row.status} />,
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
            <EmptyState icon="truck" title="Henüz nakliye talebi yok" description="Nakliye hesaplayıcısından gelen talepler burada listelenir." />
          ) : (
            <EmptyState icon="search" title="Eşleşen talep yok" description="Aramayı ya da durum filtresini değiştir." size="compact" />
          )
        }
        footer={<LoadMore {...paged} />}
      />

      {open && (
        <MovingDetail
          key={`${open.id}|${open.updatedAt}`}
          request={open}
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

function StopCard({ label, stop }: { label: string; stop: MovingRequestStop }) {
  return (
    <div className={styles.stop}>
      <small>{label}</small>
      <strong>{districtLabel(stop)}</strong>
      <span>{floorText(stop)}</span>
      {stop.address && <em>{stop.address}</em>}
    </div>
  );
}

function MovingDetail({
  request,
  nowMs,
  onClose,
  onSaved,
  onDeleted,
}: {
  request: MovingRequest;
  nowMs: number;
  onClose: () => void;
  onSaved: () => void;
  onDeleted: () => void;
}) {
  const canDelete = useCanDeleteRecords();
  const { toast, refreshBadges } = useLeadFeedback();
  const { confirm, dialog } = useConfirm();
  const [status, setStatus] = useState<MovingRequestStatus>(request.status);
  const [price, setPrice] = useState(request.quotedPrice ? String(request.quotedPrice) : "");
  const [scheduledAt, setScheduledAt] = useState(request.scheduledAt || "");
  const [note, setNote] = useState(request.adminNote || "");
  const [busy, setBusy] = useState(false);

  const draftPrice = parsePrice(price);
  const priceValid = !price.trim() || draftPrice !== null;
  const dirty =
    status !== request.status ||
    note !== (request.adminNote || "") ||
    price !== (request.quotedPrice ? String(request.quotedPrice) : "") ||
    scheduledAt !== (request.scheduledAt || "");

  /** Talepteki verilerden güncel hesap (lib/moving-data estimateMoving). */
  const live = useMemo(
    () =>
      estimateMoving({
        service: request.service,
        homeSize: request.homeSize,
        furnishing: request.furnishing,
        items: request.items,
        from: request.from,
        to: request.to,
        extras: request.extras,
      }),
    [request],
  );
  const saved = request.estimate;
  const volume = saved?.volume || live.volume;
  const vehicle = saved?.vehicle || live.vehicle.label;
  const crew = saved?.crew || live.crew;
  const hoursMin = saved?.hoursMin || live.hoursMin;
  const hoursMax = saved?.hoursMax || live.hoursMax;
  const km = saved?.km || live.km;
  const shownVehicle = VEHICLES.find((item) => item.label === vehicle) ?? live.vehicle;
  const fillPercent = volume > 0 ? Math.min(100, Math.round((volume / shownVehicle.capacity) * 100)) : 0;
  const liveDiffers = Boolean(saved) && (live.vehicle.label !== saved?.vehicle || Math.abs(live.volume - (saved?.volume ?? 0)) >= 1);

  const itemEntries = Object.entries(request.items).filter(([, count]) => count > 0);
  const itemTotal = itemEntries.reduce((sum, [, count]) => sum + count, 0);

  async function persist(nextStatus: MovingRequestStatus, successText: string) {
    if (!priceValid) {
      toast.error("Fiyatı TL olarak, 1 ile 10.000.000 arasında yaz.");
      return;
    }
    setBusy(true);
    try {
      await updateMovingRequest(request.id, { status: nextStatus, adminNote: note, quotedPrice: draftPrice, scheduledAt });
      toast.success(successText);
      refreshBadges();
      onSaved();
    } catch (reason: unknown) {
      toast.error("Kaydedilemedi", getErrorMessage(reason, "Nakliye talebi kaydedilemedi."));
    } finally {
      setBusy(false);
    }
  }

  async function quickQuote() {
    if (!draftPrice) {
      toast.error("Önce fiyatı yaz.");
      return;
    }
    const next: MovingRequestStatus = scheduledAt.trim() ? "scheduled" : "quoted";
    setStatus(next);
    await persist(next, next === "scheduled" ? "Fiyat ve plan kaydedildi" : `Fiyat verildi: ${formatCurrency(draftPrice)}`);
  }

  async function remove() {
    const ok = await confirm({
      title: "Nakliye talebi silinsin mi?",
      description: `${request.fullName} adlı müşterinin talebi kalıcı olarak silinir. Bu işlem geri alınamaz.`,
      confirmLabel: "Kalıcı olarak sil",
      tone: "danger",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await deleteMovingRequest(request.id);
      toast.success("Nakliye talebi silindi");
      refreshBadges();
      onDeleted();
    } catch (reason: unknown) {
      toast.error("Silinemedi", getErrorMessage(reason, "Nakliye talebi silinemedi."));
      setBusy(false);
    }
  }

  return (
    <>
      {dialog}
      <Sheet
        open
        onClose={onClose}
        size="lg"
        title={request.fullName || "Nakliye talebi"}
        description={`${serviceName(request)} · ${routeText(request)}`}
        headerExtra={<RequestStatusBadge kind="moving" status={request.status} size="md" />}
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
                setStatus(request.status);
                setPrice(request.quotedPrice ? String(request.quotedPrice) : "");
                setScheduledAt(request.scheduledAt || "");
                setNote(request.adminNote || "");
              }}
            >
              Sıfırla
            </button>
            <button
              type="button"
              className="admin-primary-button"
              disabled={busy || !dirty}
              onClick={() => void persist(status, "Nakliye talebi güncellendi")}
            >
              <Icon name="save" size={16} /> {busy ? "Kaydediliyor…" : "Kaydet"}
            </button>
          </SheetFooter>
        }
      >
        <div className={ls.detail}>
          <div className={ls.hero}>
            <ContactBar
              phone={request.phone}
              email={request.customerEmail}
              emailSubject="Uğur Bey Spot nakliye talebiniz"
              whatsappText={whatsappMessage(request, draftPrice, scheduledAt)}
            />
            <div className={ls.kpis}>
              <div className={ls.kpi}>
                <span>Taşıma günü</span>
                <strong>{request.moveDate ? formatMoveDate(request.moveDate, true) : request.flexibleDate ? "Esnek" : "—"}</strong>
              </div>
              <div className={ls.kpi}>
                <span>Araç</span>
                <strong>{vehicle || "—"}</strong>
              </div>
              <div className={`${ls.kpi} ${ls.kpiGold}`}>
                <span>Verilen fiyat</span>
                <strong>{request.quotedPrice ? formatCurrency(request.quotedPrice) : "Henüz yok"}</strong>
              </div>
            </div>
          </div>

          <Section title="Güzergâh" icon="map-pin" meta={km ? `~${km.toLocaleString("tr-TR")} km` : undefined}>
            <div className={styles.route}>
              <StopCard label="Nereden" stop={request.from} />
              <span className={styles.routeArrow} aria-hidden="true">
                <Icon name="arrow-right" size={18} />
              </span>
              <StopCard label="Nereye" stop={request.to} />
            </div>
            <Facts
              items={[
                { label: "Hizmet", value: serviceName(request) },
                {
                  label: "Ev",
                  value: `${request.homeSize ? HOME_SIZE_LABELS.get(request.homeSize) || request.homeSize : "—"}${
                    request.furnishing ? ` · ${FURNISHING_LABELS.get(request.furnishing) || request.furnishing}` : ""
                  }`,
                },
                { label: "Taşıma zamanı", value: dateText(request), wide: true },
              ]}
            />
          </Section>

          <Section title="Hacim ve araç" icon="truck" meta={saved ? "Müşterinin hesaplayıcı sonucu" : "Talepten hesaplandı"}>
            <div className={styles.estimate}>
              <div className={styles.estMain}>
                <span>Tahmini hacim</span>
                <strong>{volume.toLocaleString("tr-TR", { maximumFractionDigits: 1 })} m³</strong>
                <div className={styles.fill} aria-label={`${shownVehicle.label} doluluk yüzde ${fillPercent}`}>
                  <i style={{ width: `${Math.max(4, fillPercent)}%` }} />
                </div>
                <small>
                  {shownVehicle.label} · %{fillPercent} dolu ({shownVehicle.capacity} m³ kapasite)
                </small>
              </div>
              <dl className={styles.estGrid}>
                <div>
                  <dt>Araç</dt>
                  <dd>{vehicle || "—"}</dd>
                </div>
                <div>
                  <dt>Ekip</dt>
                  <dd>{crew ? `${crew} kişi` : "—"}</dd>
                </div>
                <div>
                  <dt>Süre</dt>
                  <dd>{formatHours(hoursMin, hoursMax)}</dd>
                </div>
                <div>
                  <dt>Mesafe</dt>
                  <dd>{km ? `${km.toLocaleString("tr-TR")} km` : "—"}</dd>
                </div>
                <div>
                  <dt>Ağır eşya</dt>
                  <dd>{live.heavyCount || "—"}</dd>
                </div>
                <div>
                  <dt>Merdiven katı</dt>
                  <dd>{live.stairFloors || "—"}</dd>
                </div>
              </dl>
            </div>
            {liveDiffers && (
              <p className={ls.muted}>
                Güncel hesaplayıcıyla: {live.volume.toLocaleString("tr-TR", { maximumFractionDigits: 1 })} m³ ·{" "}
                {live.vehicle.label} · {live.crew} kişi · {formatHours(live.hoursMin, live.hoursMax)}
              </p>
            )}
          </Section>

          <Section title="Eşyalar" icon="package" meta={itemTotal ? `${itemTotal} parça` : "Seçilmedi"}>
            {itemEntries.length === 0 ? (
              <p className={ls.muted}>
                Tek tek eşya seçilmemiş{request.homeSize ? "; ev büyüklüğüne göre hesaplandı" : ""}.
              </p>
            ) : (
              <ul className={styles.tags}>
                {itemEntries.map(([id, count]) => (
                  <li key={id}>
                    {ITEM_LABELS.get(id) || id}
                    <b>×{count}</b>
                  </li>
                ))}
              </ul>
            )}
            {request.extras.length > 0 && (
              <ul className={styles.extras}>
                {request.extras.map((id) => (
                  <li key={id}>
                    <Icon name="check" size={14} /> {EXTRA_LABELS.get(id) || id}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {request.note && (
            <Section title="Müşteri notu" icon="file-text">
              <Quote>{request.note}</Quote>
            </Section>
          )}

          <Section title="Durum" icon="layers">
            <StatusPipeline kind="moving" flow={FLOW} side={SIDE} value={status} saved={request.status} onChange={setStatus} disabled={busy} />
          </Section>

          <Section title="Fiyat ve plan" icon="tag">
            <div className={ls.offer}>
              <div className={ls.formGrid}>
                <label className="admin-field">
                  <span>Verilen fiyat (TL)</span>
                  <input
                    inputMode="numeric"
                    value={price}
                    onChange={(event) => setPrice(event.target.value)}
                    placeholder="Örn. 7500"
                    aria-invalid={!priceValid}
                    disabled={busy}
                  />
                </label>
                <label className="admin-field">
                  <span>Planlanan tarih / saat</span>
                  <input
                    value={scheduledAt}
                    maxLength={40}
                    onChange={(event) => setScheduledAt(event.target.value)}
                    placeholder="Örn. 20 Aralık Cumartesi 09:00"
                    disabled={busy}
                  />
                </label>
              </div>
              {request.moveDate && !scheduledAt && (
                <div className={ls.presets}>
                  <button
                    type="button"
                    className={ls.preset}
                    onClick={() =>
                      setScheduledAt(
                        `${formatMoveDate(request.moveDate, true)}${
                          request.timeSlot && request.timeSlot !== "farketmez"
                            ? ` ${TIME_SLOT_LABELS.get(request.timeSlot) || ""}`
                            : ""
                        }`.slice(0, 40),
                      )
                    }
                  >
                    Müşterinin günü: {formatMoveDate(request.moveDate, true)}
                  </button>
                </div>
              )}
              {!priceValid && <p className="admin-form-error">Fiyatı TL olarak, 1 ile 10.000.000 arasında yaz.</p>}
              <label className="admin-field">
                <span>Admin notu</span>
                <textarea
                  rows={3}
                  value={note}
                  maxLength={MOVING_LIMITS.adminNoteMax}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Görüşme notu, keşif bilgisi, ekip…"
                  disabled={busy}
                />
              </label>
              <button
                type="button"
                className="admin-primary-button admin-primary-button--gold"
                onClick={() => void quickQuote()}
                disabled={busy}
              >
                <Icon name="check" size={16} /> {scheduledAt.trim() ? "Fiyatı ver ve planla" : "Fiyat ver ve kaydet"}
              </button>
            </div>
          </Section>

          <Section title="Müşteri" icon="users">
            <Facts
              items={[
                { label: "Ad soyad", value: request.fullName || "—" },
                { label: "Telefon", value: request.phone || "—" },
                { label: "Hesap", value: request.customerEmail || "Misafir" },
                { label: "Talep no", value: <code>{request.id}</code> },
              ]}
            />
          </Section>

          <Section title="Kaynak" icon="megaphone">
            <AttributionPanel tracking={request.tracking} sourcePage={request.sourcePage} />
          </Section>

          <Section title="Zaman çizelgesi" icon="clock" meta="Ayrıntılı durum geçmişi tutulmuyor">
            <Timeline
              nowMs={nowMs}
              events={[
                { label: "Talep geldi", at: request.createdAt, tone: "gold" },
                request.updatedAt !== request.createdAt
                  ? { label: "Son güncelleme", at: request.updatedAt, tone: "info" }
                  : { label: "" },
                request.scheduledAt
                  ? { label: "Planlandı", text: request.scheduledAt, tone: "success" }
                  : { label: "" },
                request.moveDate
                  ? { label: "Müşterinin istediği gün", text: dateText(request), tone: "default" }
                  : { label: "" },
              ]}
            />
          </Section>
        </div>
      </Sheet>
    </>
  );
}
