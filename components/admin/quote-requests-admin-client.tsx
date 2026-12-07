"use client";

import { useMemo, useState } from "react";

import {
  formatAdminPriceInput,
  parseAdminPrice,
  useCanDeleteRecords,
} from "@/components/admin/admin-form-utils";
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
  deleteQuickQuoteRequest,
  getQuickQuoteRequests,
  updateQuickQuoteRequestByAdmin,
} from "@/lib/quote-requests";
import type { QuoteRequest, QuoteRequestStatus } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";

type QuoteFilter = "all" | QuoteRequestStatus;

const FLOW: QuoteRequestStatus[] = ["new", "reviewing", "offered"];
const SIDE: QuoteRequestStatus[] = ["closed"];

const BUDGET_LABELS: Record<string, string> = {
  "0-5000": "0 – 5.000 TL",
  "5000-15000": "5.000 – 15.000 TL",
  "15000-50000": "15.000 – 50.000 TL",
  "50000+": "50.000 TL ve üzeri",
  belirsiz: "Birlikte netleştirilecek",
};

const URGENCY_LABELS: Record<string, string> = {
  acil: "Acil, 24–48 saat",
  "1-7-gun": "1–7 gün",
  "1-4-hafta": "1–4 hafta",
  esnek: "Esnek",
};

const PURCHASE_LABELS: Record<string, string> = {
  single: "Tek ürün",
  bundle: "Toplu / set",
  unsure: "Kararsız",
};

const CONDITION_LABELS: Record<string, string> = {
  new: "Sıfır",
  used: "İkinci el",
  mixed: "Fark etmez",
};

const DELIVERY_LABELS: Record<string, string> = {
  store: "Mağazadan alım",
  delivery: "Adrese teslim",
  installation: "Teslim + kurulum",
};

function productsTotal(request: QuoteRequest): number {
  return request.selectedProducts.reduce((total, product) => total + product.price, 0);
}

function headline(request: QuoteRequest): string {
  return request.answers.need || request.selectedProducts[0]?.title || "Genel teklif talebi";
}

function estimateText(request: QuoteRequest): string {
  const estimate = request.estimate;
  if (!estimate || (!estimate.min && !estimate.max)) return "";
  if (estimate.min === estimate.max) return formatCurrency(estimate.min);
  return `${formatCurrency(estimate.min)} – ${formatCurrency(estimate.max)}`;
}

function quoteWhatsappText(request: QuoteRequest, price: number | null): string {
  const items = request.selectedProducts.map((item) => item.title).slice(0, 3).join(", ");
  let text = `Merhaba ${firstName(request.fullName)}, Uğur Bey Spot'tan yazıyoruz. Teklif talebinizi aldık`;
  text += items ? ` (${items}).` : ".";
  text += price ? ` Size özel fiyatımız ${formatCurrency(price)}.` : " Detayları konuşmak için uygun musunuz?";
  return text;
}

export default function QuoteRequestsAdminClient() {
  const list = useRequestList(getQuickQuoteRequests, "Teklif talepleri yüklenemedi.");
  const { items, loading, error, reload, open, setOpenId } = list;
  const nowMs = useNowMs();
  const [filter, setFilter] = useState<QuoteFilter>("all");
  const [search, setSearch] = useState("");

  const counts = useMemo(() => {
    const result: Record<QuoteFilter, number> = { all: items.length, new: 0, reviewing: 0, offered: 0, closed: 0 };
    for (const item of items) result[item.status] += 1;
    return result;
  }, [items]);

  const stats = useMemo(() => {
    const offeredTotal = items.reduce((sum, item) => sum + (item.offeredPrice ?? 0), 0);
    const ads = items.filter((item) => summarizeSource(item.tracking).tone === "ads").length;
    return { offeredTotal, ads };
  }, [items]);

  const visible = useMemo(() => {
    const term = normalizeSearch(search);
    return items.filter((item) => {
      if (filter !== "all" && item.status !== filter) return false;
      if (!term) return true;
      const touch = item.tracking?.lastTouch ?? item.tracking?.firstTouch;
      return normalizeSearch(
        [
          item.fullName,
          item.phone,
          item.email,
          item.answers.need,
          item.answers.additionalNotes,
          item.adminNote,
          touch?.utmCampaign,
          touch?.utmSource,
          ...item.selectedProducts.map((product) => product.title),
        ].join(" "),
      ).includes(term);
    });
  }, [items, filter, search]);

  const paged = usePaged(visible, 25, `${filter}|${search}`);

  return (
    <LeadPage>
      <RequestsNav />
      <PageHeader
        eyebrow="TALEPLER"
        title="Hızlı teklifler"
        description="Müşteri taleplerini incele, fiyatlandır ve tek dokunuşla ara ya da WhatsApp'tan yaz."
        actions={
          <button type="button" className="admin-secondary-button" onClick={() => void reload()} disabled={loading}>
            <Icon name="refresh" size={16} /> Yenile
          </button>
        }
      />

      <ErrorBanner message={error} onRetry={() => void reload()} />

      <StatGrid>
        <StatCard
          icon="inbox"
          tone="ink"
          label="Toplam talep"
          value={counts.all}
          hint={stats.ads ? `${stats.ads} tanesi Google Ads'ten` : undefined}
          loading={loading}
        />
        <StatCard
          icon="sparkles"
          tone={counts.new > 0 ? "gold" : "default"}
          label="Yeni bekleyen"
          value={counts.new}
          hint={counts.new > 0 ? "İlk dönüşü bekliyor" : "Hepsine dönülmüş"}
          loading={loading}
        />
        <StatCard icon="eye" tone="info" label="İnceleniyor" value={counts.reviewing} loading={loading} />
        <StatCard
          icon="tag"
          tone="success"
          label="Teklif verilen"
          value={counts.offered}
          hint={stats.offeredTotal ? `Toplam ${formatCurrency(stats.offeredTotal)}` : undefined}
          loading={loading}
        />
      </StatGrid>

      <DataTable<QuoteRequest>
        caption="Hızlı teklif talepleri"
        rows={paged.items}
        getRowId={(row) => row.id}
        onRowClick={(row) => setOpenId(row.id)}
        selectedId={open?.id}
        loading={loading}
        toolbar={
          <>
            <SearchInput value={search} onChange={setSearch} placeholder="Müşteri, telefon, ürün, kampanya ara" />
            <FilterChips<QuoteFilter>
              ariaLabel="Durum filtresi"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "Tümü", count: counts.all },
                { value: "new", label: "Yeni", count: counts.new, highlight: true },
                { value: "reviewing", label: "İnceleniyor", count: counts.reviewing },
                { value: "offered", label: "Teklif verildi", count: counts.offered },
                { value: "closed", label: "Kapatıldı", count: counts.closed },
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
            key: "need",
            header: "Talep",
            cell: (row) => (
              <span className={ls.leadText}>
                <span className={ls.clamp}>{headline(row)}</span>
                <small>
                  {row.selectedProducts.length > 0 ? `${row.selectedProducts.length} ürün` : "Ürün seçilmedi"}
                  {row.answers.urgency ? ` · ${URGENCY_LABELS[row.answers.urgency] || row.answers.urgency}` : ""}
                </small>
              </span>
            ),
          },
          {
            key: "amount",
            header: "Tutar",
            align: "right",
            sortValue: (row) => row.offeredPrice ?? productsTotal(row),
            cell: (row) =>
              row.offeredPrice ? (
                <span className={ls.money}>{formatCurrency(row.offeredPrice)}</span>
              ) : row.selectedProducts.length ? (
                <span className={ls.money}>{formatCurrency(productsTotal(row))}</span>
              ) : (
                "—"
              ),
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
            sortValue: (row) => FLOW.indexOf(row.status),
            cell: (row) => <RequestStatusBadge kind="quote" status={row.status} />,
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
            <EmptyState icon="sparkles" title="Henüz teklif talebi yok" description="Sitedeki hızlı teklif formundan gelen talepler burada listelenir." />
          ) : (
            <EmptyState icon="search" title="Eşleşen talep yok" description="Aramayı ya da durum filtresini değiştir." size="compact" />
          )
        }
        footer={<LoadMore {...paged} />}
      />

      {open && (
        <QuoteDetail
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

function QuoteDetail({
  request,
  nowMs,
  onClose,
  onSaved,
  onDeleted,
}: {
  request: QuoteRequest;
  nowMs: number;
  onClose: () => void;
  onSaved: () => void;
  onDeleted: () => void;
}) {
  const canDelete = useCanDeleteRecords();
  const { toast, refreshBadges } = useLeadFeedback();
  const { confirm, dialog } = useConfirm();
  const [status, setStatus] = useState<QuoteRequestStatus>(request.status);
  const [priceText, setPriceText] = useState(formatAdminPriceInput(request.offeredPrice));
  const [note, setNote] = useState(request.adminNote ?? "");
  const [busy, setBusy] = useState(false);

  const total = productsTotal(request);
  const parsedPrice = parseAdminPrice(priceText);
  const priceValid = parsedPrice === null || (Number.isFinite(parsedPrice) && parsedPrice >= 0);
  const dirty =
    status !== request.status ||
    note !== (request.adminNote ?? "") ||
    priceText !== formatAdminPriceInput(request.offeredPrice);
  const estimate = estimateText(request);

  async function persist(nextStatus: QuoteRequestStatus, successText: string) {
    if (!priceValid) {
      toast.error("Geçerli bir teklif fiyatı gir.");
      return;
    }
    setBusy(true);
    try {
      await updateQuickQuoteRequestByAdmin(request.id, {
        status: nextStatus,
        adminNote: note,
        offeredPrice: parsedPrice,
      });
      toast.success(successText);
      refreshBadges();
      onSaved();
    } catch (reason: unknown) {
      toast.error("Kaydedilemedi", getErrorMessage(reason, "Teklif talebi güncellenemedi."));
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
      title: "Teklif talebi silinsin mi?",
      description: `${request.fullName} adlı müşterinin talebi kalıcı olarak silinir. Bu işlem geri alınamaz.`,
      confirmLabel: "Kalıcı olarak sil",
      tone: "danger",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await deleteQuickQuoteRequest(request.id);
      toast.success("Teklif talebi silindi");
      refreshBadges();
      onDeleted();
    } catch (reason: unknown) {
      toast.error("Silinemedi", getErrorMessage(reason, "Teklif talebi silinemedi."));
      setBusy(false);
    }
  }

  const presets = [
    request.estimate?.min ? { label: "Tahmin alt", value: request.estimate.min } : null,
    request.estimate?.max ? { label: "Tahmin üst", value: request.estimate.max } : null,
    total ? { label: "Ürün toplamı", value: total } : null,
  ].filter((item): item is { label: string; value: number } => Boolean(item));

  return (
    <>
      {dialog}
      <Sheet
        open
        onClose={onClose}
        size="lg"
        title={request.fullName}
        description={`Hızlı teklif · ${headline(request)}`}
        headerExtra={<RequestStatusBadge kind="quote" status={request.status} size="md" />}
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
              onClick={() =>
                void persist(status, status === "offered" ? "Teklif kaydedildi" : "Teklif talebi güncellendi")
              }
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
              email={request.email}
              emailSubject="Uğur Bey Spot hızlı teklif talebiniz"
              whatsappText={quoteWhatsappText(request, parsedPrice && priceValid ? parsedPrice : null)}
            />
            <div className={ls.kpis}>
              <div className={ls.kpi}>
                <span>Bütçe</span>
                <strong>{BUDGET_LABELS[request.answers.budgetRange] || request.answers.budgetRange || "—"}</strong>
              </div>
              <div className={ls.kpi}>
                <span>Zamanlama</span>
                <strong>{URGENCY_LABELS[request.answers.urgency] || request.answers.urgency || "—"}</strong>
              </div>
              <div className={`${ls.kpi} ${ls.kpiGold}`}>
                <span>{request.offeredPrice ? "Verilen teklif" : "Ürün toplamı"}</span>
                <strong>{formatCurrency(request.offeredPrice ?? total)}</strong>
              </div>
            </div>
          </div>

          <Section title="Durum" icon="layers">
            <StatusPipeline kind="quote" flow={FLOW} side={SIDE} value={status} saved={request.status} onChange={setStatus} disabled={busy} />
          </Section>

          <Section title="Teklif ver" icon="tag" meta={estimate ? `Site tahmini: ${estimate}` : undefined}>
            <div className={ls.offer}>
              <div className={ls.offerRow}>
                <label className={`admin-field ${ls.offerInput}`}>
                  <span>Kesin teklif fiyatı (TL)</span>
                  <input
                    inputMode="decimal"
                    value={priceText}
                    onChange={(event) => setPriceText(event.target.value)}
                    placeholder="Örn. 27.500"
                    aria-invalid={!priceValid}
                    disabled={busy}
                  />
                </label>
              </div>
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
              {!priceValid && <p className="admin-form-error">Fiyatı sayı olarak yaz (örn. 27.500).</p>}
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

          <Section title="Müşteri ihtiyacı" icon="file-text">
            <Quote>{request.answers.need || "Müşteri açıklama girmedi."}</Quote>
            {request.answers.additionalNotes && (
              <>
                <p className={ls.muted}>Ek not</p>
                <Quote>{request.answers.additionalNotes}</Quote>
              </>
            )}
            <Facts
              items={[
                { label: "Alım şekli", value: PURCHASE_LABELS[request.answers.purchaseType ?? ""] || "—" },
                { label: "Ürün durumu", value: CONDITION_LABELS[request.answers.condition ?? ""] || "—" },
                { label: "Teslimat", value: DELIVERY_LABELS[request.answers.delivery ?? ""] || "—" },
                { label: "Site tahmini", value: estimate || "—" },
              ]}
            />
          </Section>

          <Section
            title="Seçilen ürünler"
            icon="package"
            meta={request.selectedProducts.length ? `${request.selectedProducts.length} ürün · ${formatCurrency(total)}` : undefined}
          >
            {request.selectedProducts.length === 0 ? (
              <p className={ls.muted}>Müşteri belirli bir ürün seçmedi.</p>
            ) : (
              <ul className={ls.itemList}>
                {request.selectedProducts.map((product) => (
                  <li key={product.productId} className={ls.itemRow}>
                    <a className={ls.itemLink} href={`/urunler/${product.slug}`} target="_blank" rel="noreferrer">
                      <strong>{product.title}</strong>
                      <small>/urunler/{product.slug}</small>
                    </a>
                    <b className={ls.money}>{formatCurrency(product.price)}</b>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Admin notu" icon="edit">
            <label className="admin-field">
              <span className="a-sr-only">Admin notu</span>
              <textarea
                rows={4}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Stok durumu, alternatif ürünler, teslimat ve görüşme notları…"
                disabled={busy}
              />
            </label>
          </Section>

          <Section title="Müşteri" icon="users">
            <Facts
              items={[
                { label: "Ad soyad", value: request.fullName },
                { label: "Telefon", value: request.phone || "—" },
                { label: "E-posta", value: request.email || "—" },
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
                request.offeredAt
                  ? {
                      label: "Teklif verildi",
                      at: request.offeredAt,
                      tone: "success",
                      detail: request.offeredPrice ? formatCurrency(request.offeredPrice) : undefined,
                    }
                  : { label: "" },
                request.updatedAt && request.updatedAt !== request.createdAt && request.updatedAt !== request.offeredAt
                  ? { label: "Son güncelleme", at: request.updatedAt, tone: "info" }
                  : { label: "" },
              ]}
            />
          </Section>
        </div>
      </Sheet>
    </>
  );
}
