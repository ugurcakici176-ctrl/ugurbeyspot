"use client";

import Link from "next/link";
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";

import { buildAdminWhatsappHref, useCanDeleteRecords } from "@/components/admin/admin-form-utils";
import {
  avatarTone,
  dayKey,
  formatClock,
  formatDayLabel,
  formatListTime,
  formatRelative,
  getInitials,
  normalizeSearch,
  useNow,
} from "@/components/admin/inbox-utils";
import styles from "@/components/admin/messages-admin.module.css";
import { useAdminBadges } from "@/components/admin/shell/badges";
import {
  EmptyState,
  FilterChips,
  PageHeader,
  RequestStatusBadge,
  SearchInput,
  Sheet,
  SkeletonRows,
  StatusBadge,
  cx,
  useBodyScrollLock,
  useConfirm,
  useEscape,
  useMediaQuery,
  useToast,
} from "@/components/admin/ui";
import Icon from "@/components/ui/icon";
import { ROUTES } from "@/lib/constants";
import {
  deleteContactMessage,
  observeContactChatMessages,
  observeContactMessages,
  replyToContactMessage,
  updateMessageStatus,
} from "@/lib/messages";
import { getProducts } from "@/lib/products";
import { getSiteSettings } from "@/lib/site-content";
import type {
  ContactChatMessage,
  ContactMessage,
  ContactSettings,
  MessageStatus,
  Product,
} from "@/lib/types";
import { formatCurrency, formatDate, isValidEmail, normalizeTurkeyPhone } from "@/lib/utils";

/* ---------------------------------------------------------
   Sabitler ve yardımcılar
--------------------------------------------------------- */

type InboxFilter = "all" | "unread" | "waiting" | "answered";

const REPLY_MAX = 2000;
const ACTIVE_WINDOW_MS = 90_000;
/** Bu genişliğin altında liste ve sohbet tek panelde gösterilir. */
const NARROW_QUERY = "(max-width: 899px)";

function displayName(message: ContactMessage): string {
  const name = message.fullName.trim();
  return !name || name === "Musteri" ? "Ziyaretçi" : name;
}

function firstName(message: ContactMessage): string {
  const name = displayName(message);
  return name === "Ziyaretçi" ? "" : name.split(/\s+/)[0];
}

function isUnread(message: ContactMessage): boolean {
  return message.status === "new";
}

function isAnswered(message: ContactMessage): boolean {
  return message.status === "answered" || message.status === "replied";
}

function isWaiting(message: ContactMessage): boolean {
  if (message.lastSender) return message.lastSender === "customer";
  return !isAnswered(message);
}

function isCustomerActive(message: ContactMessage, nowMs: number): boolean {
  if (!message.customerOnline || !nowMs) return false;
  if (!message.lastCustomerSeenAt) return true;
  const seenAt = new Date(message.lastCustomerSeenAt).getTime();
  if (Number.isNaN(seenAt)) return true;
  return nowMs - seenAt < ACTIVE_WINDOW_MS;
}

function callablePhone(phone: string): string {
  const digits = normalizeTurkeyPhone(phone);
  return digits.length >= 10 ? phone.replace(/\s+/g, "") : "";
}

function productSlugFrom(sourcePage: string | undefined): string | null {
  if (!sourcePage) return null;
  const match = /^\/urunler\/([^/?#]+)/.exec(sourcePage);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function hasRealSubject(message: ContactMessage): boolean {
  return Boolean(message.subject.trim()) && !/^canl[ıi] sohbet$/i.test(message.subject.trim());
}

function sourceLabel(sourcePage: string | undefined): string {
  if (!sourcePage) return "";
  if (sourcePage === "/") return "Ana sayfa";
  if (sourcePage.startsWith("/urunler/")) return "Ürün sayfası";
  if (sourcePage.startsWith("/urunler")) return "Ürünler";
  if (sourcePage.startsWith("/kategori/")) return "Kategori sayfası";
  if (sourcePage.startsWith("/sepet")) return "Sepet";
  if (sourcePage.startsWith("/iletisim")) return "İletişim";
  if (sourcePage.startsWith("/hesabim")) return "Hesabım";
  if (sourcePage.startsWith("/nakliye")) return "Nakliye";
  if (sourcePage.startsWith("/esyani-sat")) return "Eşyanı sat";
  return sourcePage;
}

function shortDevice(userAgent: string | undefined): string {
  if (!userAgent) return "";
  if (/iPhone/.test(userAgent)) return "iPhone";
  if (/iPad/.test(userAgent)) return "iPad";
  if (/Android/.test(userAgent)) return "Android";
  if (/Macintosh/.test(userAgent)) return "Mac";
  if (/Windows/.test(userAgent)) return "Windows";
  return "Tarayıcı";
}

const PRODUCT_STATUS_LABEL: Record<Product["status"], { label: string; tone: "success" | "neutral" | "danger" }> = {
  active: { label: "Satışta", tone: "success" },
  passive: { label: "Yayında değil", tone: "neutral" },
  sold_out: { label: "Satıldı", tone: "danger" },
};

/* Hazır yanıtlar ------------------------------------------------ */

interface QuickReply {
  key: string;
  label: string;
  icon: string;
  text: string;
}

function buildQuickReplies(
  message: ContactMessage,
  product: Product | null,
  contact: ContactSettings | null,
): QuickReply[] {
  const name = firstName(message);
  const hello = name ? `Merhaba ${name},` : "Merhaba,";
  const productName = product?.title ?? "sorduğunuz ürün";

  const addressParts = [contact?.address, [contact?.district, contact?.city].filter(Boolean).join("/")]
    .filter(Boolean)
    .join(", ");
  const location = addressParts
    ? `${hello} mağazamız ${addressParts} adresinde. Gelmeden önce haber verirseniz ürünü sizin için hazır ederiz.${contact?.googleMapsUrl ? `\nYol tarifi: ${contact.googleMapsUrl}` : ""}`
    : `${hello} mağazamız Konya'da. Konumu WhatsApp'tan paylaşabiliriz; gelmeden önce haber verirseniz ürünü hazır ederiz.`;

  const replies: QuickReply[] = [
    {
      key: "satista",
      label: "Ürün hâlâ satışta",
      icon: "check",
      text: `${hello} ${productName} hâlâ satışta. Mağazamızda yerinde inceleyebilirsiniz; isterseniz sizin için bir süre ayırabiliriz.`,
    },
    {
      key: "fiyat",
      label: "Fiyat bilgisi",
      icon: "tag",
      text:
        product && product.price > 0
          ? `${hello} ${product.title} için fiyatımız ${formatCurrency(product.price)}. Konya içi teslimat ve kurulum konusunda da yardımcı oluruz.`
          : `${hello} fiyat bilgisi için ürünün adını ya da bağlantısını paylaşır mısınız? Hemen dönüş yapalım.`,
    },
    { key: "konum", label: "Konum / yol tarifi", icon: "map-pin", text: location },
    {
      key: "teslimat",
      label: "Teslimat",
      icon: "truck",
      text: `${hello} Konya içinde aynı gün ya da ertesi gün teslim ediyoruz, kurulum da bizden. Adresinizi ve size uygun saati yazarsanız teslimatı planlayalım.`,
    },
  ];

  if (product?.status === "sold_out") {
    replies.unshift({
      key: "satildi",
      label: "Ürün satıldı",
      icon: "alert-circle",
      text: `${hello} ${product.title} maalesef satıldı. Benzer ürünler geldiğinde size haber verelim mi? Güncel ürünlerimize sitemizden de bakabilirsiniz.`,
    });
  }

  return replies;
}

/* Klavye yüksekliği (telefonda yazma kutusunu klavyenin üstünde tutar) */

function subscribeViewport(onChange: () => void) {
  const viewport = window.visualViewport;
  if (!viewport) return () => undefined;
  viewport.addEventListener("resize", onChange);
  viewport.addEventListener("scroll", onChange);
  return () => {
    viewport.removeEventListener("resize", onChange);
    viewport.removeEventListener("scroll", onChange);
  };
}

function getKeyboardInset(): number {
  const viewport = window.visualViewport;
  if (!viewport) return 0;
  const inset = Math.round(window.innerHeight - viewport.height - viewport.offsetTop);
  return inset > 80 ? inset : 0;
}

function useKeyboardInset(): number {
  return useSyncExternalStore(subscribeViewport, getKeyboardInset, () => 0);
}

/* Sohbet satırları (gün ayırıcı + art arda mesaj gruplama) ------- */

type ThreadRow =
  | { kind: "day"; key: string; iso: string }
  | { kind: "message"; key: string; item: ContactChatMessage; groupStart: boolean; groupEnd: boolean };

function buildThreadRows(items: ContactChatMessage[]): ThreadRow[] {
  const rows: ThreadRow[] = [];
  let lastDay = "";
  items.forEach((item, index) => {
    const day = dayKey(item.createdAt);
    if (day !== lastDay) {
      rows.push({ kind: "day", key: `day-${day}`, iso: item.createdAt });
      lastDay = day;
    }
    const previous = items[index - 1];
    const next = items[index + 1];
    const sameAsPrevious =
      previous && previous.sender === item.sender && dayKey(previous.createdAt) === day;
    const sameAsNext = next && next.sender === item.sender && dayKey(next.createdAt) === day;
    rows.push({
      kind: "message",
      key: item.id,
      item,
      groupStart: !sameAsPrevious,
      groupEnd: !sameAsNext,
    });
  });
  return rows;
}

/* ---------------------------------------------------------
   Bileşen
--------------------------------------------------------- */

export default function MessagesAdminClient() {
  const canDelete = useCanDeleteRecords();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const { refresh: refreshBadges } = useAdminBadges();
  const nowMs = useNow();
  const isNarrow = useMediaQuery(NARROW_QUERY);
  const finePointer = useMediaQuery("(pointer: fine)", true);
  const keyboardInset = useKeyboardInset();

  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** Yönetici bir görüşmeyi açıkça açtıysa dolu; telefonda sohbet paneli bununla açılır. */
  const [openedId, setOpenedId] = useState<string | null>(null);

  const [chatMessages, setChatMessages] = useState<ContactChatMessage[]>([]);
  const [threadFor, setThreadFor] = useState<string | null>(null);

  const [filter, setFilter] = useState<InboxFilter>("all");
  const [searchText, setSearchText] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);

  const [productsBySlug, setProductsBySlug] = useState<Map<string, Product>>(() => new Map());
  const [contactSettings, setContactSettings] = useState<ContactSettings | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  /* Görüşmeler (canlı) */
  useEffect(() => {
    const unsubscribe = observeContactMessages(
      (items) => {
        setMessages(items);
        setLoadError(null);
        setSelectedId((current) =>
          current && items.some((item) => item.id === current) ? current : (items[0]?.id ?? null),
        );
        setLoading(false);
      },
      (reason: unknown) => {
        setLoadError(reason instanceof Error ? reason.message : "Mesajlar yüklenemedi.");
        setLoading(false);
      },
    );
    return unsubscribe;
  }, []);

  /* Ürün kartı ve hazır yanıtlar için ürünler + iletişim ayarları (bir kez) */
  useEffect(() => {
    let active = true;
    void getProducts({ includePassive: true })
      .then((items) => {
        if (active) setProductsBySlug(new Map(items.map((item) => [item.slug, item])));
      })
      .catch(() => undefined);
    void getSiteSettings()
      .then((settings) => {
        if (active) setContactSettings(settings.contact ?? null);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  /* Seçili görüşmenin mesajları (canlı) */
  useEffect(() => {
    if (!selectedId) return;
    const unsubscribe = observeContactChatMessages(
      selectedId,
      (items) => {
        setChatMessages(items);
        setThreadFor(selectedId);
      },
      (reason: unknown) => {
        toast.error("Sohbet yüklenemedi", reason instanceof Error ? reason.message : undefined);
        setThreadFor(selectedId);
      },
    );
    return unsubscribe;
  }, [selectedId, toast]);

  const selected = useMemo(
    () => messages.find((item) => item.id === selectedId) ?? null,
    [messages, selectedId],
  );
  const threadReady = threadFor === selectedId;
  const thread = useMemo(() => (threadReady ? chatMessages : []), [chatMessages, threadReady]);
  const threadRows = useMemo(() => buildThreadRows(thread), [thread]);

  /* Açılan "yeni" görüşme okundu sayılır (otomatik seçilen ilk görüşme değil). */
  useEffect(() => {
    if (!selected || selected.id !== openedId || selected.status !== "new") return;
    const id = selected.id;
    const timeoutId = window.setTimeout(() => {
      void updateMessageStatus(id, "read")
        .then(() => refreshBadges())
        .catch((reason: unknown) => console.error("Mesaj okundu yapılamadı:", reason));
    }, 350);
    return () => window.clearTimeout(timeoutId);
  }, [selected, openedId, refreshBadges]);

  /* Yeni mesaj gelince en alta kaydır */
  const lastThreadId = thread[thread.length - 1]?.id;
  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [lastThreadId, selectedId, threadReady]);

  /* Menü dışına tıklayınca kapat */
  useEffect(() => {
    if (!menuOpen) return;
    const handler = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("pointerdown", handler);
    return () => document.removeEventListener("pointerdown", handler);
  }, [menuOpen]);

  const mobileThreadOpen = isNarrow && Boolean(openedId) && Boolean(selected);
  useBodyScrollLock(mobileThreadOpen);

  const closeThread = useCallback(() => {
    setOpenedId(null);
    setMenuOpen(false);
  }, []);
  useEscape(mobileThreadOpen && !infoOpen && !menuOpen, closeThread);
  useEscape(menuOpen, () => setMenuOpen(false));

  /* Sayılar + filtre */
  const counts = useMemo(
    () => ({
      all: messages.length,
      unread: messages.filter(isUnread).length,
      waiting: messages.filter(isWaiting).length,
      answered: messages.filter(isAnswered).length,
      online: nowMs ? messages.filter((item) => isCustomerActive(item, nowMs)).length : 0,
    }),
    [messages, nowMs],
  );

  const visible = useMemo(() => {
    const query = normalizeSearch(searchText);
    return messages.filter((item) => {
      if (filter === "unread" && !isUnread(item)) return false;
      if (filter === "waiting" && !isWaiting(item)) return false;
      if (filter === "answered" && !isAnswered(item)) return false;
      if (!query) return true;
      return normalizeSearch(
        [item.fullName, item.phone, item.email ?? "", item.subject, item.message, item.lastMessage ?? ""].join(" "),
      ).includes(query);
    });
  }, [filter, messages, searchText]);

  const selectedProduct = useMemo(() => {
    const slug = productSlugFrom(selected?.sourcePage);
    return slug ? (productsBySlug.get(slug) ?? null) : null;
  }, [productsBySlug, selected?.sourcePage]);

  const quickReplies = useMemo(
    () => (selected ? buildQuickReplies(selected, selectedProduct, contactSettings) : []),
    [contactSettings, selected, selectedProduct],
  );

  const draft = selected ? (drafts[selected.id] ?? "") : "";
  const customerActive = selected ? isCustomerActive(selected, nowMs) : false;
  const canEmail = selected ? isValidEmail(selected.email?.trim() ?? "") : false;

  /* İşlemler -------------------------------------------------- */

  function openConversation(id: string) {
    setSelectedId(id);
    setOpenedId(id);
    setMenuOpen(false);
    if (id !== selectedId) setThreadFor(null);
  }

  function setDraft(value: string) {
    if (!selected) return;
    const id = selected.id;
    setDrafts((current) => ({ ...current, [id]: value }));
  }

  function resizeComposer() {
    const node = composerRef.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${node.scrollHeight}px`;
  }

  function insertQuickReply(text: string) {
    const current = draft.trim();
    setDraft(current ? `${current}\n${text}` : text);
    window.requestAnimationFrame(() => {
      resizeComposer();
      const node = composerRef.current;
      if (!node) return;
      node.focus();
      node.setSelectionRange(node.value.length, node.value.length);
    });
  }

  async function handleSend() {
    if (!selected || sending) return;
    const text = draft.trim();
    if (!text) return;
    if (text.length > REPLY_MAX) {
      toast.error("Yanıt çok uzun", `En fazla ${REPLY_MAX} karakter yazabilirsiniz.`);
      return;
    }
    const id = selected.id;
    setSending(true);
    try {
      const result = await replyToContactMessage(id, text);
      setDrafts((current) => ({ ...current, [id]: "" }));
      window.requestAnimationFrame(resizeComposer);
      if (result.customerActive) toast.success("Yanıt iletildi", "Müşteri sitede; mesajı anında gördü.");
      else if (result.emailed) toast.success("Yanıt gönderildi", "Müşteri çevrim dışı, e-posta ile bildirildi.");
      else toast.success("Yanıt kaydedildi", "Müşteri sohbeti açınca görecek.");
      refreshBadges();
    } catch (reason: unknown) {
      toast.error("Yanıt gönderilemedi", reason instanceof Error ? reason.message : undefined);
    } finally {
      setSending(false);
    }
  }

  function handleComposerKey(event: ReactKeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    const send = event.metaKey || event.ctrlKey || (finePointer && !event.shiftKey);
    if (send) {
      event.preventDefault();
      void handleSend();
    }
  }

  async function handleStatus(status: MessageStatus) {
    if (!selected) return;
    const id = selected.id;
    setMenuOpen(false);
    setBusy(true);
    // Okunmadı yapılınca otomatik "okundu" tetiklenmesin.
    if (status === "new") setOpenedId(null);
    try {
      await updateMessageStatus(id, status);
      refreshBadges();
      toast.success(
        status === "new"
          ? "Okunmadı olarak işaretlendi"
          : status === "read"
            ? "Okundu olarak işaretlendi"
            : "Yanıtlandı olarak işaretlendi",
      );
    } catch (reason: unknown) {
      toast.error("Durum güncellenemedi", reason instanceof Error ? reason.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!selected) return;
    setMenuOpen(false);
    const target = selected;
    const ok = await confirm({
      title: "Görüşme silinsin mi?",
      description: `${displayName(target)} ile tüm sohbet geçmişi kalıcı olarak silinir. Bu işlem geri alınamaz.`,
      confirmLabel: "Sil",
      tone: "danger",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await deleteContactMessage(target.id);
      setOpenedId(null);
      setInfoOpen(false);
      setSelectedId(null);
      refreshBadges();
      toast.success("Görüşme silindi");
    } catch (reason: unknown) {
      toast.error("Silinemedi", reason instanceof Error ? reason.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function copyPhone() {
    if (!selected?.phone) return;
    setMenuOpen(false);
    try {
      await navigator.clipboard.writeText(selected.phone);
      toast.success("Telefon kopyalandı", selected.phone);
    } catch {
      toast.error("Kopyalanamadı");
    }
  }

  /* Görünüm --------------------------------------------------- */

  const phoneHref = selected ? callablePhone(selected.phone) : "";
  const whatsappHref = selected ? buildAdminWhatsappHref(selected.phone) : "";

  const filterOptions = [
    { value: "all" as const, label: "Tümü", count: counts.all },
    { value: "unread" as const, label: "Okunmamış", count: counts.unread, highlight: counts.unread > 0 },
    { value: "waiting" as const, label: "Yanıt bekliyor", count: counts.waiting },
    { value: "answered" as const, label: "Yanıtlandı", count: counts.answered },
  ];

  const threadStyle = { "--kb": `${keyboardInset}px` } as CSSProperties;

  return (
    <>
      {dialog}

      <PageHeader
        eyebrow="MESAJLAR"
        title="Gelen kutusu"
        description="Canlı sohbetler ve iletişim formu mesajları tek yerde. Çevrim dışı müşteriye yanıtınız e-postayla da gider."
        meta={
          <div className={styles.meta}>
            <StatusBadge tone={counts.unread ? "new" : "neutral"} dot>
              {counts.unread} okunmamış
            </StatusBadge>
            <StatusBadge tone={counts.waiting ? "warning" : "neutral"} dot>
              {counts.waiting} yanıt bekliyor
            </StatusBadge>
            {counts.online > 0 && (
              <StatusBadge tone="success" dot>
                {counts.online} müşteri sitede
              </StatusBadge>
            )}
          </div>
        }
      />

      <div className={styles.inbox}>
        {/* ---------------- Liste ---------------- */}
        <section className={styles.list} aria-label="Görüşmeler">
          <div className={styles.listHead}>
            <SearchInput
              value={searchText}
              onChange={setSearchText}
              placeholder="İsim, telefon veya mesaj ara"
              aria-label="Görüşmelerde ara"
            />
            <FilterChips ariaLabel="Görüşme filtresi" options={filterOptions} value={filter} onChange={setFilter} />
          </div>

          <div className={styles.listItems}>
            {loading ? (
              <div className={styles.listPad}>
                <SkeletonRows rows={7} avatar />
              </div>
            ) : loadError ? (
              <EmptyState tone="error" size="compact" title="Mesajlar yüklenemedi" description={loadError} />
            ) : visible.length === 0 ? (
              <EmptyState
                size="compact"
                icon={searchText ? "search" : "inbox"}
                title={messages.length === 0 ? "Henüz mesaj yok" : "Sonuç yok"}
                description={
                  messages.length === 0
                    ? "Müşteriler sitedeki sohbetten ya da iletişim formundan yazınca burada görünür."
                    : "Aramayı ya da filtreyi değiştirmeyi deneyin."
                }
              />
            ) : (
              <ul className={styles.convList}>
                {visible.map((item) => {
                  const online = isCustomerActive(item, nowMs);
                  const unread = isUnread(item);
                  const waiting = isWaiting(item);
                  const name = displayName(item);
                  const preview = item.lastMessage || item.message || item.subject;
                  const productSlug = productSlugFrom(item.sourcePage);
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={cx(
                          styles.conv,
                          item.id === selectedId && styles.convActive,
                          unread && styles.convUnread,
                        )}
                        aria-current={item.id === selectedId ? "true" : undefined}
                        onClick={() => openConversation(item.id)}
                      >
                        <span className={styles.avatar} data-tone={avatarTone(name)} aria-hidden="true">
                          {name === "Ziyaretçi" ? <Icon name="users" size={18} /> : getInitials(name)}
                          {online && <span className={styles.onlineDot} />}
                        </span>
                        <span className={styles.convBody}>
                          <span className={styles.convTop}>
                            <strong className={styles.convName}>{name}</strong>
                            <time className={styles.convTime} dateTime={item.lastMessageAt || item.createdAt}>
                              {formatListTime(item.lastMessageAt || item.createdAt, nowMs)}
                            </time>
                          </span>
                          <span className={styles.convBottom}>
                            <span className={styles.convPreview}>
                              {item.lastSender === "admin" && <span className={styles.youPrefix}>Siz: </span>}
                              {preview}
                            </span>
                            {unread ? (
                              <span className={styles.unreadDot} aria-label="Okunmamış" />
                            ) : waiting ? (
                              <span className={styles.waitingTag}>Yanıt bekliyor</span>
                            ) : null}
                          </span>
                          {(productSlug || hasRealSubject(item)) && (
                            <span className={styles.convTags}>
                              {productSlug && (
                                <span className={styles.convTag}>
                                  <Icon name="package" size={12} />
                                  <span className={styles.tagText}>{productsBySlug.get(productSlug)?.title ?? "Ürün"}</span>
                                </span>
                              )}
                              {hasRealSubject(item) && (
                                <span className={styles.convTag}>
                                  <span className={styles.tagText}>{item.subject}</span>
                                </span>
                              )}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* ---------------- Sohbet ---------------- */}
        <section
          className={cx(styles.thread, mobileThreadOpen && styles.threadOpen)}
          style={threadStyle}
          aria-label="Sohbet"
          aria-hidden={isNarrow && !mobileThreadOpen ? true : undefined}
        >
          {selected ? (
            <>
              <header className={styles.threadHead}>
                <button type="button" className={styles.backButton} onClick={closeThread} aria-label="Görüşmelere dön">
                  <Icon name="arrow-left" size={20} />
                </button>
                <button
                  type="button"
                  className={styles.threadWho}
                  onClick={() => setInfoOpen(true)}
                  aria-label={`${displayName(selected)} — müşteri bilgileri`}
                >
                  <span className={styles.avatar} data-tone={avatarTone(displayName(selected))} aria-hidden="true">
                    {displayName(selected) === "Ziyaretçi" ? <Icon name="users" size={18} /> : getInitials(displayName(selected))}
                    {customerActive && <span className={styles.onlineDot} />}
                  </span>
                  <span className={styles.threadWhoText}>
                    <strong>{displayName(selected)}</strong>
                    <small className={customerActive ? styles.presenceOn : undefined}>
                      {customerActive
                        ? "Şu an sitede"
                        : selected.lastCustomerSeenAt
                          ? `Son görülme ${formatRelative(selected.lastCustomerSeenAt, nowMs)}`
                          : selected.phone || "Çevrim dışı"}
                    </small>
                  </span>
                </button>

                <div className={styles.threadActions}>
                  {phoneHref && (
                    <a className={styles.iconAction} href={`tel:${phoneHref}`} aria-label="Ara" title="Ara">
                      <Icon name="phone" size={18} />
                    </a>
                  )}
                  {whatsappHref && (
                    <a
                      className={cx(styles.iconAction, styles.iconWhatsapp)}
                      href={whatsappHref}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="WhatsApp'tan yaz"
                      title="WhatsApp"
                    >
                      <Icon name="message-circle" size={18} />
                    </a>
                  )}
                  <div className={styles.menuWrap} ref={menuRef}>
                    <button
                      type="button"
                      className={styles.iconAction}
                      aria-label="Diğer işlemler"
                      aria-haspopup="menu"
                      aria-expanded={menuOpen}
                      onClick={() => setMenuOpen((value) => !value)}
                      disabled={busy}
                    >
                      <Icon name="dots" size={18} />
                    </button>
                    {menuOpen && (
                      <div className={styles.menu} role="menu">
                        {selected.status === "new" ? (
                          <button type="button" role="menuitem" onClick={() => void handleStatus("read")}>
                            <Icon name="eye" size={16} /> Okundu olarak işaretle
                          </button>
                        ) : (
                          <button type="button" role="menuitem" onClick={() => void handleStatus("new")}>
                            <Icon name="mail" size={16} /> Okunmadı olarak işaretle
                          </button>
                        )}
                        {!isAnswered(selected) && (
                          <button type="button" role="menuitem" onClick={() => void handleStatus("answered")}>
                            <Icon name="check" size={16} /> Yanıtlandı say
                          </button>
                        )}
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            setInfoOpen(true);
                          }}
                        >
                          <Icon name="users" size={16} /> Müşteri bilgileri
                        </button>
                        {selected.phone && (
                          <button type="button" role="menuitem" onClick={() => void copyPhone()}>
                            <Icon name="file-text" size={16} /> Telefonu kopyala
                          </button>
                        )}
                        {selected.email && (
                          <a role="menuitem" href={`mailto:${selected.email}`} onClick={() => setMenuOpen(false)}>
                            <Icon name="mail" size={16} /> E-posta gönder
                          </a>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            role="menuitem"
                            className={styles.menuDanger}
                            onClick={() => void handleDelete()}
                          >
                            <Icon name="trash" size={16} /> Görüşmeyi sil
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </header>

              <div className={styles.threadScroll} ref={scrollRef}>
                <div className={styles.threadInner}>
                  {(selectedProduct || hasRealSubject(selected) || selected.sourcePage) && (
                    <div className={styles.contextStack}>
                      {selectedProduct ? (
                        <div className={styles.productCard}>
                          <span className={styles.productThumb}>
                            {selectedProduct.images[0]?.url ? (
                              <img src={selectedProduct.images[0].url} alt="" loading="lazy" />
                            ) : (
                              <Icon name="image" size={20} />
                            )}
                          </span>
                          <span className={styles.productText}>
                            <small>Müşteri bu üründen yazdı</small>
                            <strong>{selectedProduct.title}</strong>
                            <span className={styles.productMeta}>
                              {selectedProduct.price > 0 && <b>{formatCurrency(selectedProduct.price)}</b>}
                              <StatusBadge tone={PRODUCT_STATUS_LABEL[selectedProduct.status].tone} size="sm">
                                {PRODUCT_STATUS_LABEL[selectedProduct.status].label}
                              </StatusBadge>
                            </span>
                          </span>
                          <span className={styles.productLinks}>
                            <Link href={ROUTES.editProduct(selectedProduct.id)} className={styles.linkButton}>
                              Düzenle
                            </Link>
                            <a
                              href={ROUTES.product(selectedProduct.slug)}
                              target="_blank"
                              rel="noreferrer"
                              className={styles.linkButton}
                              aria-label="Ürün sayfasını aç"
                            >
                              <Icon name="external-link" size={14} />
                            </a>
                          </span>
                        </div>
                      ) : (
                        <div className={styles.subjectCard}>
                          <Icon name="message-circle" size={16} />
                          <span>
                            <small>{hasRealSubject(selected) ? "Konu" : "Canlı sohbet"}</small>
                            <strong>{hasRealSubject(selected) ? selected.subject : "Sitedeki sohbet penceresinden yazdı"}</strong>
                          </span>
                          {selected.sourcePage && (
                            <span className={styles.sourceTag}>{sourceLabel(selected.sourcePage)}</span>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {!threadReady ? (
                    <div className={styles.threadLoading}>
                      <SkeletonRows rows={3} />
                    </div>
                  ) : thread.length === 0 ? (
                    <div className={styles.legacyMessage}>
                      <div className={cx(styles.bubbleRow, styles.rowCustomer)}>
                        <div className={cx(styles.bubble, styles.bubbleCustomer, styles.groupStart, styles.groupEnd)}>
                          <p>{selected.message}</p>
                          <span className={styles.bubbleMeta}>{formatClock(selected.createdAt)}</span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <ol className={styles.messages}>
                      {threadRows.map((row) =>
                        row.kind === "day" ? (
                          <li key={row.key} className={styles.daySep}>
                            <span>{formatDayLabel(row.iso, nowMs)}</span>
                          </li>
                        ) : (
                          <li
                            key={row.key}
                            className={cx(
                              styles.bubbleRow,
                              row.item.sender === "admin" ? styles.rowAdmin : styles.rowCustomer,
                              row.groupStart && styles.rowGroupStart,
                            )}
                          >
                            <div
                              className={cx(
                                styles.bubble,
                                row.item.sender === "admin" ? styles.bubbleAdmin : styles.bubbleCustomer,
                                row.groupStart && styles.groupStart,
                                row.groupEnd && styles.groupEnd,
                              )}
                            >
                              <p>{row.item.text}</p>
                              <span className={styles.bubbleMeta}>
                                <time dateTime={row.item.createdAt}>{formatClock(row.item.createdAt)}</time>
                                {row.item.sender === "admin" && (
                                  <span
                                    className={cx(styles.ticks, row.item.read && styles.ticksRead)}
                                    aria-label={row.item.read ? "Müşteri gördü" : "Gönderildi"}
                                    title={row.item.read ? "Müşteri gördü" : "Gönderildi"}
                                  >
                                    <Icon name="check" size={13} />
                                    {row.item.read && <Icon name="check" size={13} />}
                                  </span>
                                )}
                              </span>
                            </div>
                          </li>
                        ),
                      )}
                    </ol>
                  )}
                </div>
              </div>

              <footer className={styles.composer}>
                <div className={styles.quickReplies} role="group" aria-label="Hazır yanıtlar">
                  {quickReplies.map((reply) => (
                    <button
                      key={reply.key}
                      type="button"
                      className={styles.quickReply}
                      onClick={() => insertQuickReply(reply.text)}
                      title={reply.text}
                    >
                      <Icon name={reply.icon} size={13} />
                      {reply.label}
                    </button>
                  ))}
                </div>
                <div className={styles.composeRow}>
                  <label className={styles.composeField}>
                    <span className="sr-only">Yanıt</span>
                    <textarea
                      ref={composerRef}
                      rows={1}
                      value={draft}
                      maxLength={REPLY_MAX}
                      onChange={(event) => {
                        setDraft(event.target.value);
                        resizeComposer();
                      }}
                      onKeyDown={handleComposerKey}
                      placeholder={customerActive ? "Canlı yanıt yazın…" : "Yanıtınızı yazın…"}
                      disabled={sending}
                    />
                  </label>
                  <button
                    type="button"
                    className={styles.sendButton}
                    onClick={() => void handleSend()}
                    disabled={sending || !draft.trim()}
                    aria-label="Yanıtı gönder"
                  >
                    {sending ? <span className={styles.spinner} aria-hidden="true" /> : <Icon name="arrow-right" size={20} />}
                  </button>
                </div>
                <p className={styles.deliveryHint}>
                  <span className={cx(styles.deliveryDot, customerActive && styles.deliveryLive)} aria-hidden="true" />
                  <span className={styles.deliveryText}>
                    {customerActive
                      ? "Müşteri sitede, yanıtınız anında görünür."
                      : canEmail
                        ? `Çevrim dışı · yanıt ${selected.email} adresine e-postayla da gider.`
                        : "Çevrim dışı · yanıt sohbet geçmişine kaydedilir."}
                  </span>
                  {draft.length > REPLY_MAX - 200 && (
                    <span className={styles.charCount}>
                      {draft.length}/{REPLY_MAX}
                    </span>
                  )}
                  {finePointer && <span className={styles.keyHint}>Enter gönderir · Shift+Enter yeni satır</span>}
                </p>
              </footer>
            </>
          ) : (
            <div className={styles.threadEmpty}>
              <EmptyState
                icon="message-circle"
                title={loading ? "Yükleniyor…" : "Bir görüşme seçin"}
                description="Soldaki listeden bir görüşme seçince sohbet burada açılır."
              />
            </div>
          )}
        </section>
      </div>

      {/* ---------------- Müşteri bilgileri ---------------- */}
      <Sheet
        open={infoOpen && Boolean(selected)}
        onClose={() => setInfoOpen(false)}
        title={selected ? displayName(selected) : ""}
        description="Müşteri ve görüşme bilgileri"
        footer={
          selected && (
            <div className={styles.sheetFooter}>
              {phoneHref && (
                <a className="admin-secondary-button" href={`tel:${phoneHref}`}>
                  <Icon name="phone" size={16} /> Ara
                </a>
              )}
              {whatsappHref && (
                <a className="admin-secondary-button" href={whatsappHref} target="_blank" rel="noreferrer">
                  <Icon name="message-circle" size={16} /> WhatsApp
                </a>
              )}
              {selected.email && (
                <a className="admin-secondary-button" href={`mailto:${selected.email}`}>
                  <Icon name="mail" size={16} /> E-posta
                </a>
              )}
            </div>
          )
        }
      >
        {selected && (
          <div className={styles.info}>
            <div className={styles.infoStatus}>
              <RequestStatusBadge kind="message" status={selected.status} />
              {customerActive ? (
                <StatusBadge tone="success" dot>
                  Şu an sitede
                </StatusBadge>
              ) : (
                <StatusBadge tone="neutral">Çevrim dışı</StatusBadge>
              )}
            </div>
            <dl className={styles.infoList}>
              <div>
                <dt>Telefon</dt>
                <dd>{selected.phone || "—"}</dd>
              </div>
              <div>
                <dt>E-posta</dt>
                <dd>{selected.email || "—"}</dd>
              </div>
              <div>
                <dt>Konu</dt>
                <dd>{hasRealSubject(selected) ? selected.subject : "Canlı sohbet"}</dd>
              </div>
              <div>
                <dt>Başlangıç</dt>
                <dd>
                  {formatDate(selected.createdAt, {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </dd>
              </div>
              {selected.lastCustomerSeenAt && (
                <div>
                  <dt>Son görülme</dt>
                  <dd>{formatRelative(selected.lastCustomerSeenAt, nowMs) || formatDate(selected.lastCustomerSeenAt)}</dd>
                </div>
              )}
              {selected.repliedAt && (
                <div>
                  <dt>Son yanıtınız</dt>
                  <dd>{formatRelative(selected.repliedAt, nowMs) || formatDate(selected.repliedAt)}</dd>
                </div>
              )}
              {selected.sourcePage && (
                <div>
                  <dt>Yazdığı sayfa</dt>
                  <dd>
                    <a href={selected.sourcePage} target="_blank" rel="noreferrer" className={styles.infoLink}>
                      {sourceLabel(selected.sourcePage)} <Icon name="external-link" size={12} />
                    </a>
                  </dd>
                </div>
              )}
              {selected.userAgent && (
                <div>
                  <dt>Cihaz</dt>
                  <dd title={selected.userAgent}>{shortDevice(selected.userAgent)}</dd>
                </div>
              )}
              <div>
                <dt>Hesap</dt>
                <dd>{selected.customerUid ? "Üye müşteri" : "Misafir"}</dd>
              </div>
            </dl>
            <div className={styles.infoActions}>
              {selected.status === "new" ? (
                <button type="button" className="admin-secondary-button" onClick={() => void handleStatus("read")} disabled={busy}>
                  Okundu yap
                </button>
              ) : (
                <button type="button" className="admin-secondary-button" onClick={() => void handleStatus("new")} disabled={busy}>
                  Okunmadı yap
                </button>
              )}
              {selected.phone && (
                <button type="button" className="admin-secondary-button" onClick={() => void copyPhone()}>
                  Telefonu kopyala
                </button>
              )}
              {canDelete && (
                <button type="button" className="admin-danger-button" onClick={() => void handleDelete()} disabled={busy}>
                  <Icon name="trash" size={16} /> Sil
                </button>
              )}
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}
