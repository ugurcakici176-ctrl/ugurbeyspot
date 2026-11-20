"use client";

import Link from "next/link";
import {
  type FormEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import Icon from "@/components/ui/icon";
import { usePublicSession } from "@/hooks/use-public-session";
import { trackLeadConversion } from "@/lib/analytics";
import { getCategories } from "@/lib/categories";
import { DEFAULT_SITE_SETTINGS } from "@/lib/default-content";
import { createProductAlert, PRODUCT_ALERT_LIMITS } from "@/lib/product-alerts";
import type { Category } from "@/lib/types";
import { buildWhatsappUrl } from "@/lib/utils";

import styles from "./product-alert-modal.module.css";

/* ------------------------------------------------------------------ */
/* Sabitler                                                            */
/* ------------------------------------------------------------------ */

const OTHER_CATEGORY = "Diğer";

const KONYA_DISTRICTS = [
  "Selçuklu", "Meram", "Karatay", "Ahırlı", "Akören", "Akşehir", "Altınekin",
  "Beyşehir", "Bozkır", "Cihanbeyli", "Çeltik", "Çumra", "Derbent", "Derebucak",
  "Doğanhisar", "Emirgazi", "Ereğli", "Güneysınır", "Hadim", "Halkapınar",
  "Hüyük", "Ilgın", "Kadınhanı", "Karapınar", "Kulu", "Sarayönü", "Seydişehir",
  "Taşkent", "Tuzlukçu", "Yalıhüyük", "Yunak",
];

const BUDGET_PRESETS = [5000, 10000, 20000, 40000];

const DESCRIPTION_MIN = PRODUCT_ALERT_LIMITS.descriptionMin;
const DESCRIPTION_MAX = PRODUCT_ALERT_LIMITS.descriptionMax;

interface ProductAlertModalProps {
  open: boolean;
  onClose: () => void;
  /** Kategori adı (örn. "Beyaz Eşya"); listede yoksa "Diğer" seçilir. */
  initialCategory?: string;
  /** Arama kutusundaki metin; açıklamaya önceden yazılır. */
  initialQuery?: string;
}

interface Fields {
  category: string;
  description: string;
  maxBudget: string;
  district: string;
  fullName: string;
  phone: string;
}

type FieldErrors = Partial<Record<keyof Fields | "consent", string>>;

const EMPTY_FIELDS: Fields = {
  category: "",
  description: "",
  maxBudget: "",
  district: "",
  fullName: "",
  phone: "",
};

/* ------------------------------------------------------------------ */
/* Yardımcılar                                                         */
/* ------------------------------------------------------------------ */

let categoriesPromise: Promise<Category[]> | null = null;

function loadCategories(): Promise<Category[]> {
  if (!categoriesPromise) {
    categoriesPromise = getCategories().catch((reason: unknown) => {
      categoriesPromise = null;
      console.error("Kategoriler yüklenemedi:", reason);
      return [];
    });
  }
  return categoriesPromise;
}

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase("tr-TR");
}

/** "5551234567" → "0555 123 45 67" */
function formatPhone(value: string): string {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("90")) digits = digits.slice(2);
  if (digits.length > 0 && !digits.startsWith("0")) digits = `0${digits}`;
  digits = digits.slice(0, 11);

  const parts = [digits.slice(0, 4), digits.slice(4, 7), digits.slice(7, 9), digits.slice(9, 11)];
  return parts.filter(Boolean).join(" ");
}

function isValidPhone(value: string): boolean {
  return /^05\d{9}$/.test(value.replace(/\D/g, ""));
}

function formatPrice(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 9);
  return digits ? Number(digits).toLocaleString("tr-TR") : "";
}

function priceNumber(value: string): number | undefined {
  const digits = value.replace(/\D/g, "");
  return digits ? Number(digits) : undefined;
}

function getReadableError(reason: unknown): string {
  if (!(reason instanceof Error)) {
    return "Talebiniz gönderilemedi. Lütfen tekrar deneyin.";
  }

  const message = reason.message.toLowerCase();

  if (message.includes("network") || message.includes("offline")) {
    return "Bağlantı sorunu nedeniyle gönderilemedi. İnternetinizi kontrol edip tekrar deneyin.";
  }

  if (message.includes("permission")) {
    return "Talep kaydedilemedi. Sayfayı yenileyip tekrar deneyin.";
  }

  return reason.message || "Talebiniz gönderilemedi.";
}

/* ------------------------------------------------------------------ */
/* Bileşen                                                             */
/* ------------------------------------------------------------------ */

export default function ProductAlertModal({
  open,
  onClose,
  initialCategory,
  initialQuery,
}: ProductAlertModalProps) {
  const { session, profile, authenticated } = usePublicSession();
  const uid = useId();

  const panelRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const [categories, setCategories] = useState<Category[]>([]);
  const [fields, setFields] = useState<Fields>(EMPTY_FIELDS);
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ id: string } | null>(null);

  const registeredName =
    profile?.fullName?.trim() ||
    session?.user.displayName?.trim() ||
    "";

  const contact = DEFAULT_SITE_SETTINGS.contact;

  /* Kategoriler (bir kez, pencere ilk açıldığında). */
  useEffect(() => {
    if (!open) return;
    let active = true;
    void loadCategories().then((list) => {
      if (active) setCategories(list);
    });
    return () => {
      active = false;
    };
  }, [open]);

  /* Açılışta sayfadaki arama / kategori ile doldur. */
  useEffect(() => {
    if (!open) return;

    const frame = window.requestAnimationFrame(() => {
      setFields((current) => ({
        ...current,
        category: current.category || initialCategory?.trim() || "",
        description: current.description || initialQuery?.trim().slice(0, DESCRIPTION_MAX) || "",
      }));
    });

    return () => window.cancelAnimationFrame(frame);
  }, [open, initialCategory, initialQuery]);

  /* Hesap bilgileri geldiğinde yalnızca boş alanları doldur. */
  useEffect(() => {
    if (!open) return;

    const frame = window.requestAnimationFrame(() => {
      setFields((current) => ({
        ...current,
        fullName: current.fullName || registeredName,
        phone: current.phone || (profile?.phone ? formatPhone(profile.phone) : ""),
        district: current.district || profile?.district || "",
      }));
    });

    return () => window.cancelAnimationFrame(frame);
  }, [open, registeredName, profile?.phone, profile?.district]);

  /* Sayfa kaydırmasını kilitle. */
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  /* Açılışta / başarıda odak. */
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    return () => {
      opener?.focus?.({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    bodyRef.current?.scrollTo({ top: 0 });
    const frame = window.requestAnimationFrame(() => {
      const target = panelRef.current?.querySelector<HTMLElement>("[data-autofocus]");
      target?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, result]);

  const resetAll = useCallback(() => {
    setFields(EMPTY_FIELDS);
    setConsent(false);
    setErrors({});
    setFormError("");
    setResult(null);
  }, []);

  const requestClose = useCallback(() => {
    if (submitting) return;
    if (result) {
      resetAll();
    } else {
      setErrors({});
      setFormError("");
    }
    onClose();
  }, [onClose, resetAll, result, submitting]);

  /* Esc ile kapat, Tab ile pencere içinde kal. */
  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        event.preventDefault();
        requestClose();
        return;
      }

      if (event.key !== "Tab" || !panelRef.current) return;

      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.offsetParent !== null);

      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (!panelRef.current.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, requestClose]);

  function setField<K extends keyof Fields>(key: K, value: Fields[K]): void {
    setFields((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setFormError("");
  }

  /* Kategori seçenekleri: aktif kategoriler + "Diğer". Sayfadan gelen ama
   * listede olmayan bir ad varsa o da gösterilir. */
  const categoryNames = categories.map((item) => item.name);
  const options = [...categoryNames];
  if (
    fields.category &&
    fields.category !== OTHER_CATEGORY &&
    !categoryNames.some((name) => normalize(name) === normalize(fields.category))
  ) {
    options.push(fields.category);
  }
  options.push(OTHER_CATEGORY);

  function validate(): FieldErrors {
    const next: FieldErrors = {};
    if (!fields.category) next.category = "Ne aradığınızı bir kategoriyle belirtin.";
    if (fields.description.trim().length < DESCRIPTION_MIN) {
      next.description = `Aradığınız ürünü biraz anlatın (en az ${DESCRIPTION_MIN} karakter).`;
    }
    if (fields.fullName.trim().length < 2) next.fullName = "Adınızı yazın.";
    if (!isValidPhone(fields.phone)) next.phone = "Telefonu 05xx xxx xx xx biçiminde yazın.";
    if (!consent) next.consent = "Devam etmek için aydınlatma metnini onaylayın.";
    return next;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (submitting) return;

    const next = validate();
    setErrors(next);

    if (Object.keys(next).length > 0) {
      window.requestAnimationFrame(() => {
        const field = bodyRef.current?.querySelector<HTMLElement>("[aria-invalid='true']");
        field?.focus({ preventScroll: true });
        bodyRef.current
          ?.querySelector(`.${styles.error}`)
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
      return;
    }

    setSubmitting(true);
    setFormError("");

    const matched = categories.find((item) => normalize(item.name) === normalize(fields.category));
    const phoneDigits = fields.phone.replace(/\D/g, "");
    const sourcePage = `${window.location.pathname}${window.location.search}`;

    try {
      const alertId = await createProductAlert({
        fullName: fields.fullName,
        phone: fields.phone,
        district: fields.district,
        category: matched?.name || fields.category,
        categoryId: matched?.id,
        description: fields.description,
        maxBudget: priceNumber(fields.maxBudget),
        sourcePage,
      });

      trackLeadConversion({
        formName: "contact",
        transactionId: alertId,
        sourcePage,
        userData: {
          email: session?.user.email || undefined,
          phone: phoneDigits,
        },
      });

      setResult({ id: alertId });
    } catch (reason: unknown) {
      console.error("Ürün talebi gönderilemedi:", reason);
      setFormError(getReadableError(reason));
    } finally {
      setSubmitting(false);
    }
  }

  // open yalnızca kullanıcı etkileşimiyle true olur; sunucuda portal açılmaz.
  if (!open) return null;

  const titleId = `${uid}-title`;
  const descId = `${uid}-desc`;
  const budgetValue = priceNumber(fields.maxBudget);
  const whatsappUrl = buildWhatsappUrl(
    contact.whatsapp,
    `Merhaba, haber listenize ekledim: ${fields.category || "ürün"} arıyorum. ${fields.description.trim()}`.slice(0, 600),
  );

  const content = (
    <div className={styles.root} data-state={result ? "success" : "form"}>
      <button
        type="button"
        className={styles.backdrop}
        aria-label="Pencereyi kapat"
        tabIndex={-1}
        onClick={requestClose}
      />

      <section
        ref={panelRef}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
      >
        <header className={styles.header}>
          <span className={styles.mark} aria-hidden="true">
            <Icon name={result ? "check" : "bell"} size={22} />
          </span>
          <div className={styles.headText}>
            <p className={styles.eyebrow}>Uğur Bey Spot · Haber listesi</p>
            {result ? (
              <h2 id={titleId}>Haber listesine <em>eklendiniz</em></h2>
            ) : (
              <h2 id={titleId}>Aradığınızı <em>biz bulalım</em></h2>
            )}
          </div>
          <button
            type="button"
            className={styles.iconButton}
            onClick={requestClose}
            disabled={submitting}
            aria-label="Kapat"
          >
            <Icon name="x" size={18} />
          </button>
        </header>

        {result ? (
          <div ref={bodyRef} className={styles.body}>
            <div className={styles.success} role="status">
              <p id={descId}>
                Mağazamıza <strong>{fields.category}</strong> kategorisinde aradığınıza uygun bir ürün
                geldiğinde <strong>{fields.phone}</strong> numarasından sizi arayacak ya da
                WhatsApp&apos;tan yazacağız.
              </p>

              <div className={styles.recap}>
                <span>Aradığınız</span>
                <strong>{fields.description.trim()}</strong>
                {budgetValue ? <small>En fazla ₺{fields.maxBudget}</small> : null}
              </div>

              <ul className={styles.notes}>
                <li><Icon name="clock" size={16} /> Her gün yeni ürün geliyor; ilk size haber veririz.</li>
                <li><Icon name="shield-check" size={16} /> Ücretsiz ve bağlayıcı değil.</li>
                <li><Icon name="lock" size={16} /> Numaranız yalnızca bu talep için kullanılır.</li>
              </ul>

              <div className={styles.actions}>
                {whatsappUrl && (
                  <a
                    className={styles.primary}
                    href={whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                    data-autofocus=""
                  >
                    <Icon name="message-circle" size={18} />
                    WhatsApp&apos;tan yazın
                  </a>
                )}
                <button type="button" className={styles.secondary} onClick={requestClose}>
                  Kapat
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form className={styles.form} onSubmit={(event) => void handleSubmit(event)} noValidate>
            <div ref={bodyRef} className={styles.body}>
              <p id={descId} className={styles.lead}>
                Ne aradığınızı yazın; uygun ürün mağazaya girdiğinde sizi ilk biz arayalım.
              </p>

              <fieldset className={styles.fieldset}>
                <legend>Kategori</legend>
                <div className={styles.chips} role="group" aria-label="Kategori">
                  {options.map((name) => {
                    const active = normalize(fields.category) === normalize(name);
                    return (
                      <button
                        key={name}
                        type="button"
                        className={styles.chip}
                        aria-pressed={active}
                        onClick={() => setField("category", name)}
                      >
                        {active && <Icon name="check" size={14} />}
                        {name}
                      </button>
                    );
                  })}
                </div>
                {errors.category && <p className={styles.error}>{errors.category}</p>}
              </fieldset>

              <label className={styles.field}>
                <span>Ne arıyorsunuz?</span>
                <textarea
                  value={fields.description}
                  onChange={(event) => setField("description", event.target.value.slice(0, DESCRIPTION_MAX))}
                  rows={3}
                  placeholder="Örn. No-Frost buzdolabı, Arçelik ya da Bosch, en az 180 cm"
                  aria-invalid={errors.description ? "true" : undefined}
                  data-autofocus=""
                />
                <span className={styles.charCount}>
                  {fields.description.trim().length}/{DESCRIPTION_MAX}
                </span>
              </label>
              {errors.description && <p className={styles.error}>{errors.description}</p>}

              <div className={styles.field}>
                <label htmlFor={`${uid}-budget`}>
                  En fazla bütçe <em>isteğe bağlı</em>
                </label>
                <span className={styles.priceInput}>
                  <i>₺</i>
                  <input
                    id={`${uid}-budget`}
                    inputMode="numeric"
                    value={fields.maxBudget}
                    onChange={(event) => setField("maxBudget", formatPrice(event.target.value))}
                    placeholder="Fark etmez"
                    autoComplete="off"
                  />
                </span>
                <div className={styles.presets} role="group" aria-label="Hazır bütçeler">
                  {BUDGET_PRESETS.map((amount) => {
                    const label = amount.toLocaleString("tr-TR");
                    return (
                      <button
                        key={amount}
                        type="button"
                        className={styles.preset}
                        aria-pressed={budgetValue === amount}
                        onClick={() => setField("maxBudget", budgetValue === amount ? "" : label)}
                      >
                        ₺{label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={styles.row}>
                <label className={styles.field}>
                  <span>Ad soyad</span>
                  <input
                    value={fields.fullName}
                    onChange={(event) => setField("fullName", event.target.value.slice(0, PRODUCT_ALERT_LIMITS.fullNameMax))}
                    autoComplete="name"
                    placeholder="Adınız soyadınız"
                    aria-invalid={errors.fullName ? "true" : undefined}
                  />
                  {errors.fullName && <span className={styles.error}>{errors.fullName}</span>}
                </label>

                <label className={styles.field}>
                  <span>Telefon</span>
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={fields.phone}
                    onChange={(event) => setField("phone", formatPhone(event.target.value))}
                    placeholder="05xx xxx xx xx"
                    aria-invalid={errors.phone ? "true" : undefined}
                  />
                  {errors.phone && <span className={styles.error}>{errors.phone}</span>}
                </label>
              </div>

              <label className={styles.field}>
                <span>İlçe / mahalle <em>isteğe bağlı</em></span>
                <input
                  value={fields.district}
                  onChange={(event) => setField("district", event.target.value.slice(0, PRODUCT_ALERT_LIMITS.districtMax))}
                  list={`${uid}-districts`}
                  placeholder="Örn. Selçuklu"
                  autoComplete="address-level2"
                />
                <datalist id={`${uid}-districts`}>
                  {KONYA_DISTRICTS.map((district) => (
                    <option key={district} value={district} />
                  ))}
                </datalist>
              </label>

              <label className={styles.consent}>
                <input
                  type="checkbox"
                  checked={consent}
                  aria-invalid={errors.consent ? "true" : undefined}
                  onChange={(event) => {
                    setConsent(event.target.checked);
                    setErrors((current) => ({ ...current, consent: undefined }));
                  }}
                />
                <span>
                  Bilgilerimin uygun ürün geldiğinde benimle iletişime geçilmesi amacıyla işlenmesine
                  ilişkin{" "}
                  <Link href="/kvkk-aydinlatma-metni" target="_blank">
                    KVKK aydınlatma metnini
                  </Link>{" "}
                  okudum.
                </span>
              </label>
              {errors.consent && <p className={styles.error}>{errors.consent}</p>}
            </div>

            <footer className={styles.footer}>
              {formError && (
                <p className={styles.formError} role="alert">
                  {formError}
                </p>
              )}
              <div className={styles.footerActions}>
                {authenticated ? (
                  <span className={styles.hint}>
                    <Icon name="check" size={15} /> Hesabınızdaki bilgilerle dolduruldu
                  </span>
                ) : (
                  <button type="button" className={styles.ghost} onClick={requestClose} disabled={submitting}>
                    Vazgeç
                  </button>
                )}
                <button
                  type="submit"
                  className={styles.primary}
                  disabled={submitting}
                  data-busy={submitting ? "true" : undefined}
                >
                  {submitting ? "Gönderiliyor…" : "Haber ver"}
                  {!submitting && <Icon name="bell" size={18} />}
                </button>
              </div>
            </footer>
          </form>
        )}
      </section>
    </div>
  );

  return createPortal(content, document.body);
}
