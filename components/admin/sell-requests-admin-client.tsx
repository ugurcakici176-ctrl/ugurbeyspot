"use client";

import { useMemo, useState } from "react";

import {
  formatAdminPriceInput,
  parseAdminPrice,
  useCanDeleteRecords,
} from "@/components/admin/admin-form-utils";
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
import { deleteSellRequest, getSellRequests, updateSellRequest } from "@/lib/sell-requests";
import type { ImageAsset, SellRequest, SellRequestStatus } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";

import styles from "./sell-requests-admin.module.css";

type SellFilter = "all" | SellRequestStatus;

const FLOW: SellRequestStatus[] = ["new", "reviewing", "offered", "completed"];
const SIDE: SellRequestStatus[] = ["rejected"];

function photosOf(request: SellRequest): ImageAsset[] {
  return request.images.filter((image) => typeof image?.url === "string" && image.url.trim() !== "");
}

function itemTitle(request: SellRequest): string {
  return request.brandModel || request.category || "Eşya";
}

function sellWhatsappText(request: SellRequest, price: number | null): string {
  const item = request.brandModel || request.category || "eşyanız";
  let text = `Merhaba ${firstName(request.fullName)}, Uğur Bey Spot'tan yazıyoruz. ${item} için gönderdiğiniz satış talebini inceledik.`;
  text += price
    ? ` Teklifimiz ${formatCurrency(price)}. Uygunsa adresinize gelip teslim alabiliriz.`
    : " Birkaç detayı konuşmak için uygun musunuz?";
  return text;
}

export default function SellRequestsAdminClient() {
  const list = useRequestList(getSellRequests, "Satış talepleri yüklenemedi.");
  const { items, loading, error, reload, open, setOpenId } = list;
  const nowMs = useNowMs();
  const [filter, setFilter] = useState<SellFilter>("all");
  const [search, setSearch] = useState("");

  const counts = useMemo(() => {
    const result: Record<SellFilter, number> = { all: items.length, new: 0, reviewing: 0, offered: 0, completed: 0, rejected: 0 };
    for (const item of items) result[item.status] += 1;
    return result;
  }, [items]);

  const offeredTotal = useMemo(
    () => items.filter((item) => item.status === "offered").reduce((sum, item) => sum + (item.offeredPrice ?? 0), 0),
    [items],
  );

  const visible = useMemo(() => {
    const term = normalizeSearch(search);
    return items.filter(
      (item) =>
        (filter === "all" || item.status === filter) &&
        (!term ||
          normalizeSearch(
            [item.fullName, item.phone, item.category, item.brandModel, item.district, item.description, item.adminNote].join(" "),
          ).includes(term)),
    );
  }, [items, filter, search]);

  const paged = usePaged(visible, 25, `${filter}|${search}`);

  return (
    <LeadPage>
      <RequestsNav />
      <PageHeader
        eyebrow="TALEPLER"
        title="Satış talepleri"
        description="Müşterilerin fotoğraflı eşya bildirimleri. Fotoğraflara bak, fiyat teklifini ver, tek dokunuşla ara ya da yaz."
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
          icon="camera"
          tone={counts.new > 0 ? "gold" : "default"}
          label="Yeni bekleyen"
          value={counts.new}
          hint={counts.new > 0 ? "Fotoğraflar incelenmeyi bekliyor" : "Hepsine bakılmış"}
          loading={loading}
        />
        <StatCard
          icon="tag"
          tone="info"
          label="Teklif verilen"
          value={counts.offered}
          hint={offeredTotal ? `Açık teklif ${formatCurrency(offeredTotal)}` : undefined}
          loading={loading}
        />
        <StatCard icon="check" tone="success" label="Tamamlanan" value={counts.completed} loading={loading} />
      </StatGrid>

      <DataTable<SellRequest>
        caption="Satış talepleri"
        rows={paged.items}
        getRowId={(row) => row.id}
        onRowClick={(row) => setOpenId(row.id)}
        selectedId={open?.id}
        loading={loading}
        toolbar={
          <>
            <SearchInput value={search} onChange={setSearch} placeholder="İsim, telefon, kategori, marka ara" />
            <FilterChips<SellFilter>
              ariaLabel="Durum filtresi"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "Tümü", count: counts.all },
                { value: "new", label: "Yeni", count: counts.new, highlight: true },
                { value: "reviewing", label: "İnceleniyor", count: counts.reviewing },
                { value: "offered", label: "Teklif verildi", count: counts.offered },
                { value: "completed", label: "Tamamlandı", count: counts.completed },
                { value: "rejected", label: "Uygun değil", count: counts.rejected },
              ]}
            />
          </>
        }
        columns={[
          {
            key: "item",
            header: "Eşya",
            primary: true,
            sortValue: (row) => itemTitle(row),
            cell: (row) => {
              const photos = photosOf(row);
              return (
                <LeadCell
                  name={itemTitle(row)}
                  sub={`${row.fullName}${row.district ? ` · ${row.district}` : ""}`}
                  isNew={row.status === "new"}
                  thumb={photos[0]?.url}
                  icon="camera"
                />
              );
            },
          },
          {
            key: "category",
            header: "Kategori",
            sortValue: (row) => row.category,
            cell: (row) => (
              <span className={ls.leadText}>
                <span className={ls.clamp}>{row.category || "—"}</span>
                <small>{row.condition || "Durum belirtilmedi"}</small>
              </span>
            ),
          },
          {
            key: "expected",
            header: "Beklenti",
            align: "right",
            sortValue: (row) => row.expectedPrice ?? null,
            cell: (row) => (row.expectedPrice ? <span className={ls.money}>{formatCurrency(row.expectedPrice)}</span> : "—"),
          },
          {
            key: "offer",
            header: "Teklif",
            align: "right",
            hideOnMobile: true,
            sortValue: (row) => row.offeredPrice ?? null,
            cell: (row) => (row.offeredPrice ? <span className={ls.money}>{formatCurrency(row.offeredPrice)}</span> : "—"),
          },
          {
            key: "status",
            header: "Durum",
            sortValue: (row) => [...FLOW, ...SIDE].indexOf(row.status),
            cell: (row) => <RequestStatusBadge kind="sell" status={row.status} />,
          },
          {
            key: "date",
            header: "Geliş",
            sortValue: (row) => row.createdAt,
            cell: (row) => <TimeCell iso={row.createdAt} nowMs={nowMs} />,
          },
        ]}
        empty={
          items.length === 0 ? (
            <EmptyState icon="camera" title="Henüz satış talebi yok" description="“Eşyanı sat” formundan gelen fotoğraflı talepler burada listelenir." />
          ) : (
            <EmptyState icon="search" title="Eşleşen talep yok" description="Aramayı ya da durum filtresini değiştir." size="compact" />
          )
        }
        footer={<LoadMore {...paged} />}
      />

      {open && (
        <SellDetail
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

function Gallery({ images, title }: { images: ImageAsset[]; title: string }) {
  const [index, setIndex] = useState(0);
  if (images.length === 0) {
    return (
      <div className={styles.galleryEmpty}>
        <Icon name="image" size={28} />
        <span>Fotoğraf yüklenmemiş</span>
      </div>
    );
  }
  const safeIndex = Math.min(index, images.length - 1);
  const current = images[safeIndex];
  const go = (delta: number) => setIndex((safeIndex + delta + images.length) % images.length);

  return (
    <div
      className={styles.gallery}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") go(1);
        if (event.key === "ArrowLeft") go(-1);
      }}
    >
      <div className={styles.stage}>
        <img src={current.url} alt={current.alt || `${title} fotoğrafı ${safeIndex + 1}`} className={styles.stageImg} />
        {images.length > 1 && (
          <>
            <button type="button" className={`${styles.nav} ${styles.navPrev}`} onClick={() => go(-1)} aria-label="Önceki fotoğraf">
              <Icon name="chevron-left" size={20} />
            </button>
            <button type="button" className={`${styles.nav} ${styles.navNext}`} onClick={() => go(1)} aria-label="Sonraki fotoğraf">
              <Icon name="chevron-right" size={20} />
            </button>
          </>
        )}
        <span className={styles.counter}>
          {safeIndex + 1} / {images.length}
        </span>
        <a className={styles.full} href={current.url} target="_blank" rel="noreferrer" aria-label="Fotoğrafı tam boyut aç">
          <Icon name="zoom-in" size={18} />
        </a>
      </div>
      {images.length > 1 && (
        <div className={styles.thumbs} role="list" aria-label="Fotoğraflar">
          {images.map((image, i) => (
            <button
              key={image.id || image.url}
              type="button"
              role="listitem"
              className={styles.thumb}
              aria-current={i === safeIndex ? "true" : undefined}
              aria-label={`Fotoğraf ${i + 1}`}
              onClick={() => setIndex(i)}
            >
              <img src={image.url} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function SellDetail({
  request,
  nowMs,
  onClose,
  onSaved,
  onDeleted,
}: {
  request: SellRequest;
  nowMs: number;
  onClose: () => void;
  onSaved: () => void;
  onDeleted: () => void;
}) {
  const canDelete = useCanDeleteRecords();
  const { toast, refreshBadges } = useLeadFeedback();
  const { confirm, dialog } = useConfirm();
  const [status, setStatus] = useState<SellRequestStatus>(request.status);
  const [priceText, setPriceText] = useState(formatAdminPriceInput(request.offeredPrice));
  const [note, setNote] = useState(request.adminNote ?? "");
  const [busy, setBusy] = useState(false);

  const photos = photosOf(request);
  const parsedPrice = parseAdminPrice(priceText);
  const priceValid = parsedPrice === null || (Number.isFinite(parsedPrice) && parsedPrice >= 0);
  const dirty =
    status !== request.status ||
    note !== (request.adminNote ?? "") ||
    priceText !== formatAdminPriceInput(request.offeredPrice);

  async function persist(nextStatus: SellRequestStatus, successText: string) {
    if (!priceValid) {
      toast.error("Geçerli bir teklif fiyatı gir.");
      return;
    }
    setBusy(true);
    try {
      await updateSellRequest(request.id, nextStatus, note, parsedPrice);
      toast.success(successText);
      refreshBadges();
      onSaved();
    } catch (reason: unknown) {
      toast.error("Kaydedilemedi", getErrorMessage(reason, "Satış talebi kaydedilemedi."));
    } finally {
      setBusy(false);
    }
  }

  async function giveOffer() {
    if (parsedPrice === null || !priceValid || parsedPrice <= 0) {
      toast.error("Önce teklif fiyatını yaz.");
      return;
    }
    setStatus("offered");
    await persist("offered", `Teklif verildi: ${formatCurrency(parsedPrice)}`);
  }

  async function remove() {
    const ok = await confirm({
      title: "Satış talebi silinsin mi?",
      description: `${request.fullName} adlı müşterinin talebi ve ${photos.length} fotoğrafı kalıcı olarak silinir. Bu işlem geri alınamaz.`,
      confirmLabel: "Kalıcı olarak sil",
      tone: "danger",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await deleteSellRequest(request);
      toast.success("Satış talebi silindi");
      refreshBadges();
      onDeleted();
    } catch (reason: unknown) {
      toast.error("Silinemedi", getErrorMessage(reason, "Satış talebi silinemedi."));
      setBusy(false);
    }
  }

  const expected = request.expectedPrice;
  const presets = expected
    ? [
        { label: "Beklenti", value: expected },
        { label: "−10%", value: Math.round((expected * 0.9) / 50) * 50 },
        { label: "−20%", value: Math.round((expected * 0.8) / 50) * 50 },
        { label: "−30%", value: Math.round((expected * 0.7) / 50) * 50 },
      ]
    : [];

  return (
    <>
      {dialog}
      <Sheet
        open
        onClose={onClose}
        size="lg"
        title={itemTitle(request)}
        description={`${request.category || "Satış talebi"} · ${request.fullName}`}
        headerExtra={<RequestStatusBadge kind="sell" status={request.status} size="md" />}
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
                setPriceText(formatAdminPriceInput(request.offeredPrice));
                setNote(request.adminNote ?? "");
              }}
            >
              Sıfırla
            </button>
            <button
              type="button"
              className="admin-primary-button"
              disabled={busy || !dirty}
              onClick={() => void persist(status, "Satış talebi güncellendi")}
            >
              <Icon name="save" size={16} /> {busy ? "Kaydediliyor…" : "Kaydet"}
            </button>
          </SheetFooter>
        }
      >
        <div className={ls.detail}>
          <Gallery images={photos} title={itemTitle(request)} />

          <div className={ls.hero}>
            <ContactBar
              phone={request.phone}
              email={request.customerEmail}
              emailSubject="Uğur Bey Spot satış talebiniz"
              whatsappText={sellWhatsappText(request, parsedPrice && priceValid ? parsedPrice : null)}
            />
            <div className={ls.kpis}>
              <div className={ls.kpi}>
                <span>Durumu</span>
                <strong>{request.condition || "—"}</strong>
              </div>
              <div className={ls.kpi}>
                <span>Konum</span>
                <strong>{request.district || "—"}</strong>
              </div>
              <div className={`${ls.kpi} ${ls.kpiGold}`}>
                <span>Müşteri beklentisi</span>
                <strong>{expected ? formatCurrency(expected) : "Belirtilmedi"}</strong>
              </div>
            </div>
          </div>

          <Section title="Açıklama" icon="file-text">
            <Quote>{request.description || "Müşteri açıklama girmedi."}</Quote>
          </Section>

          <Section title="Durum" icon="layers">
            <StatusPipeline kind="sell" flow={FLOW} side={SIDE} value={status} saved={request.status} onChange={setStatus} disabled={busy} />
          </Section>

          <Section title="Teklif ver" icon="tag" meta={request.offeredPrice ? `Kayıtlı teklif: ${formatCurrency(request.offeredPrice)}` : undefined}>
            <div className={ls.offer}>
              <label className={`admin-field ${ls.offerInput}`}>
                <span>Alış teklifimiz (TL)</span>
                <input
                  inputMode="decimal"
                  value={priceText}
                  onChange={(event) => setPriceText(event.target.value)}
                  placeholder="Örn. 2.500"
                  aria-invalid={!priceValid}
                  disabled={busy}
                />
              </label>
              {presets.length > 0 && (
                <div className={ls.presets} aria-label="Hazır tutarlar">
                  {presets.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      className={ls.preset}
                      onClick={() => setPriceText(formatAdminPriceInput(preset.value))}
                    >
                      {preset.label}: {formatCurrency(preset.value)}
                    </button>
                  ))}
                </div>
              )}
              {!priceValid && <p className="admin-form-error">Fiyatı sayı olarak yaz (örn. 2.500).</p>}
              <label className="admin-field">
                <span>Not (iç kullanım)</span>
                <textarea
                  rows={3}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Eksik bilgi, görüşme notu, teslim alma planı…"
                  disabled={busy}
                />
              </label>
              <button
                type="button"
                className="admin-primary-button admin-primary-button--gold"
                onClick={() => void giveOffer()}
                disabled={busy}
              >
                <Icon name="check" size={16} /> Teklif ver ve kaydet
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

          <Section title="Zaman çizelgesi" icon="clock" meta="Ayrıntılı durum geçmişi tutulmuyor">
            <Timeline
              nowMs={nowMs}
              events={[
                { label: "Talep geldi", at: request.createdAt, tone: "gold", detail: `${photos.length} fotoğraf` },
                request.updatedAt !== request.createdAt
                  ? {
                      label: "Son güncelleme",
                      at: request.updatedAt,
                      tone: request.status === "completed" ? "success" : request.status === "rejected" ? "danger" : "info",
                    }
                  : { label: "" },
              ]}
            />
          </Section>
        </div>
      </Sheet>
    </>
  );
}
