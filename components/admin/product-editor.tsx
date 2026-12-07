"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type DragEvent,
  type FormEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  formatAdminPriceInput,
  KeywordsField,
  parseAdminPrice,
} from "@/components/admin/admin-form-utils";
import {
  EmptyState,
  PageHeader,
  RequestStatusBadge,
  Segmented,
  Skeleton,
  SkeletonText,
  TabPanel,
  Tabs,
  cx,
  getStatusMeta,
  useConfirm,
  useIsCompact,
  useToast,
} from "@/components/admin/ui";
import Icon from "@/components/ui/icon";
import { getCategories } from "@/lib/categories";
import {
  DEFAULT_SEO,
  PRODUCT_LIMITS,
  ROUTES,
  STOCK_STATUS_LABELS,
  STORAGE_PATHS,
  UPLOAD_LIMITS,
} from "@/lib/constants";
import {
  createProduct,
  getProductById,
  isProductSlugAvailable,
  updateProduct,
} from "@/lib/products";
import { deleteImageAsset, uploadImage } from "@/lib/storage";
import { normalizeProductTitle, replaceTitleInSeo } from "@/lib/product-name";
import type {
  Category,
  ImageAsset,
  Product,
  ProductFormValues,
  ProductStatus,
  StockStatus,
} from "@/lib/types";
import {
  createId,
  formatCurrency,
  getDiscountPercent,
  slugify,
} from "@/lib/utils";

import styles from "./product-editor.module.css";

/* =========================================================
   Sabitler ve yardımcılar
========================================================= */

const EMPTY_VALUES: ProductFormValues = {
  title: "",
  slug: "",
  categoryId: "",
  shortDescription: "",
  description: "",
  price: 0,
  compareAtPrice: null,
  status: "active",
  stockStatus: "in_stock",
  featured: false,
  isNew: true,
  images: [],
  specifications: [],
  seo: {
    ...DEFAULT_SEO,
    title: "",
    description: "",
    keywords: [],
  },
};

const FLASH_MESSAGE_KEY = "ugurbey:product-editor-flash";
const ACCEPT = "image/jpeg,image/png,image/webp,image/avif";
const STATUS_OPTIONS: ProductStatus[] = ["active", "passive", "sold_out"];
const STOCK_OPTIONS: StockStatus[] = ["in_stock", "low_stock", "out_of_stock"];
const SPEC_SUGGESTIONS = ["Marka", "Model", "Durum", "Renk", "Ölçüler", "Kapasite", "Enerji sınıfı", "Garanti"];

type TabKey = "temel" | "fiyat" | "gorseller" | "ozellikler" | "seo" | "onizleme";
type FieldKey = "title" | "slug" | "categoryId" | "price" | "compareAtPrice";

const FIELD_TAB: Record<FieldKey, TabKey> = {
  title: "temel",
  slug: "temel",
  categoryId: "temel",
  price: "fiyat",
  compareAtPrice: "fiyat",
};

const FIELD_LABEL: Record<FieldKey, string> = {
  title: "Ürün adı",
  slug: "Bağlantı",
  categoryId: "Kategori",
  price: "Satış fiyatı",
  compareAtPrice: "Eski fiyat",
};

/** Görsel listesindeki öğe: kayıtlı görsel ya da kaydedilince yüklenecek dosya. */
type ImageItem =
  | { key: string; kind: "existing"; image: ImageAsset }
  | { key: string; kind: "new"; file: File; preview: string };

function writeFlashMessage(message: string): void {
  try {
    window.sessionStorage.setItem(FLASH_MESSAGE_KEY, message);
  } catch {
    // sessionStorage kullanılamıyorsa mesaj gösterilmeden devam edilir.
  }
}

function readFlashMessage(): string | null {
  try {
    const message = window.sessionStorage.getItem(FLASH_MESSAGE_KEY);
    window.sessionStorage.removeItem(FLASH_MESSAGE_KEY);
    return message;
  } catch {
    return null;
  }
}

function getErrorMessage(reason: unknown, fallback: string): string {
  return reason instanceof Error && reason.message ? reason.message : fallback;
}

/** Eksik alanları (eski kayıtlar: seo/specifications yok vb.) varsayılanlarla doldurur. */
function productToFormValues(product: Product): ProductFormValues {
  const seo: Partial<ProductFormValues["seo"]> = product.seo ?? {};

  return {
    title: product.title ?? "",
    slug: product.slug ?? "",
    categoryId: product.categoryId ?? "",
    shortDescription: product.shortDescription ?? "",
    description: product.description ?? "",
    price: typeof product.price === "number" ? product.price : 0,
    compareAtPrice: product.compareAtPrice || null,
    status: product.status ?? "active",
    stockStatus: product.stockStatus ?? "in_stock",
    featured: Boolean(product.featured),
    isNew: Boolean(product.isNew),
    images: Array.isArray(product.images) ? product.images : [],
    specifications: Array.isArray(product.specifications)
      ? product.specifications
      : [],
    seo: {
      ...EMPTY_VALUES.seo,
      ...seo,
      title: typeof seo.title === "string" ? seo.title : "",
      description: typeof seo.description === "string" ? seo.description : "",
      keywords: Array.isArray(seo.keywords) ? seo.keywords : [],
    },
  };
}

function imagesToItems(images: ImageAsset[]): ImageItem[] {
  return [...images]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((image) => ({ key: image.id || image.storagePath || image.url, kind: "existing", image }));
}

function limitSeoText(value: string, maxLength: number): string {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

function createProductSeo(
  title: string,
  categoryName: string,
  shortDescription: string,
  description: string,
): ProductFormValues["seo"] {
  const cleanTitle = title.trim();
  const cleanCategory = categoryName.trim();
  const titleParts = [
    cleanTitle,
    cleanCategory ? `Konya ${cleanCategory}` : "Konya İkinci El Eşya",
  ].filter(Boolean);

  const descriptionSource =
    shortDescription.trim() ||
    description.trim() ||
    `${cleanTitle || "Bu ürün"} hakkında fiyat, özellik ve güncel stok bilgilerini inceleyin.`;

  const keywordSource = [
    cleanTitle,
    cleanCategory,
    "Konya",
    "ikinci el",
    "spot",
    "Uğur Bey Spot",
  ];
  const keywords = Array.from(
    new Set(
      keywordSource
        .flatMap((item) => [item.trim(), ...item.trim().split(/\s+/)])
        .filter((item) => item.length > 2),
    ),
  ).slice(0, 12);

  return {
    ...DEFAULT_SEO,
    // Kategori eklenince sığmıyorsa ürün adı kesilmez, kategori bırakılır.
    title:
      titleParts.join(" | ").length <= 58
        ? titleParts.join(" | ")
        : limitSeoText(cleanTitle, 58),
    description: limitSeoText(
      `${descriptionSource} Konya Uğur Bey Spot'ta güncel fiyat ve detayları keşfedin.`,
      155,
    ),
    keywords,
  };
}

/** Son kaydedilen (ya da yüklenen) hâl: değişiklik karşılaştırması ve geri alma için. */
interface SavedState {
  values: ProductFormValues;
  priceText: string;
  compareText: string;
  items: ImageItem[];
}

const EMPTY_SAVED: SavedState = { values: EMPTY_VALUES, priceText: "", compareText: "", items: [] };

/** Kaydedilmemiş değişiklik karşılaştırması için durumun izi. */
function snapshotOf(
  values: ProductFormValues,
  priceText: string,
  compareText: string,
  items: ImageItem[],
): string {
  return JSON.stringify({
    ...values,
    price: priceText.trim(),
    compareAtPrice: compareText.trim(),
    images: items.map((item) => item.key),
    specifications: values.specifications.map((item) => [item.name, item.value]),
  });
}

function Counter({ value, max }: { value: number; max: number }) {
  return (
    <span className={value > max ? styles.counterOver : undefined}>
      {value}/{max}
    </span>
  );
}

function FieldError({ children }: { children: ReactNode }) {
  return (
    <small className={styles.error} role="alert">
      <Icon name="alert-circle" size={13} />
      {children}
    </small>
  );
}

/* =========================================================
   Bileşen
========================================================= */

export default function ProductEditor({
  productId,
}: {
  productId?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const compact = useIsCompact();

  const [values, setValues] = useState<ProductFormValues>(EMPTY_VALUES);
  const [priceText, setPriceText] = useState("");
  const [compareText, setCompareText] = useState("");
  const [items, setItems] = useState<ImageItem[]>([]);
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [pendingImageDeletes, setPendingImageDeletes] = useState<ImageAsset[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [saved, setSaved] = useState<SavedState>(EMPTY_SAVED);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(productId));
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [touched, setTouched] = useState<Partial<Record<FieldKey, boolean>>>({});
  const [tab, setTab] = useState<TabKey>("temel");
  const [titleAutoFixed, setTitleAutoFixed] = useState<string | null>(null);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [savedProductStatus, setSavedProductStatus] = useState<ProductStatus | null>(null);

  const seoTitleEdited = useRef(Boolean(productId));
  const seoDescriptionEdited = useRef(Boolean(productId));
  const seoKeywordsEdited = useRef(Boolean(productId));
  const skipGuard = useRef(false);
  const itemsRef = useRef<ImageItem[]>([]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // Sayfadan çıkınca önizleme adreslerini serbest bırak.
  useEffect(() => {
    return () => {
      for (const item of itemsRef.current) {
        if (item.kind === "new") URL.revokeObjectURL(item.preview);
      }
    };
  }, []);

  /* ---------- Yükleme ---------- */
  useEffect(() => {
    let active = true;

    void Promise.all([
      getCategories({ includePassive: true }),
      productId ? getProductById(productId) : Promise.resolve(null),
    ])
      .then(([categoryData, product]) => {
        if (!active) return;
        setCategories(categoryData);

        if (product) {
          const next = productToFormValues(product);
          const nextItems = imagesToItems(next.images);
          const nextPrice = formatAdminPriceInput(next.price);
          const nextCompare = formatAdminPriceInput(next.compareAtPrice);
          setValues(next);
          setItems(nextItems);
          setPriceText(nextPrice);
          setCompareText(nextCompare);
          setSaved({ values: next, priceText: nextPrice, compareText: nextCompare, items: nextItems });
          setSavedProductStatus(next.status);
        } else if (productId) {
          setNotFound(true);
        }

        const flash = readFlashMessage();
        if (flash) toast.success(flash);
      })
      .catch((reason: unknown) => {
        console.error("Product editor load error:", reason);
        if (active) setLoadError(getErrorMessage(reason, "Ürün bilgileri yüklenemedi."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
    // toast nesnesi sağlayıcıdan gelir; yalnız ürün değişince yeniden yükle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  /* ---------- Türetilmiş değerler ---------- */
  const price = parseAdminPrice(priceText);
  const compareAtPrice = parseAdminPrice(compareText);
  const categoryName = categories.find((item) => item.id === values.categoryId)?.name || "";
  const slugPreview = slugify(values.slug || values.title);

  const errors = useMemo(() => {
    const result: Partial<Record<FieldKey, string>> = {};
    const title = values.title.trim();
    if (!title) result.title = "Ürün adı zorunlu.";
    else if (title.length < PRODUCT_LIMITS.titleMinLength) result.title = `En az ${PRODUCT_LIMITS.titleMinLength} karakter olmalı.`;
    else if (title.length > PRODUCT_LIMITS.titleMaxLength) result.title = `En fazla ${PRODUCT_LIMITS.titleMaxLength} karakter olabilir.`;
    if (title && !slugPreview) result.slug = "Geçerli bir bağlantı oluşturulamadı; harf veya rakam kullanın.";
    if (!values.categoryId) result.categoryId = "Bir kategori seçin.";
    if (price === null) result.price = "Satış fiyatı zorunlu.";
    else if (Number.isNaN(price) || price < 0) result.price = "Geçerli bir fiyat girin (ör. 12.500 veya 12500,50).";
    if (compareAtPrice !== null && (Number.isNaN(compareAtPrice) || compareAtPrice < 0)) {
      result.compareAtPrice = "Geçerli bir fiyat girin ya da boş bırakın.";
    }
    return result;
  }, [values.title, values.categoryId, slugPreview, price, compareAtPrice]);

  const errorKeys = Object.keys(errors) as FieldKey[];
  const showError = (key: FieldKey) => (submitted || touched[key]) && errors[key];
  const touch = (key: FieldKey) => setTouched((current) => (current[key] ? current : { ...current, [key]: true }));

  const baseline = useMemo(
    () => snapshotOf(saved.values, saved.priceText, saved.compareText, saved.items),
    [saved],
  );
  const dirty = snapshotOf(values, priceText, compareText, items) !== baseline;
  const newCount = items.filter((item) => item.kind === "new").length;

  /* ---------- Kaydedilmemiş değişiklik uyarısı ---------- */
  useEffect(() => {
    if (!dirty) return;

    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (skipGuard.current) return;
      event.preventDefault();
      event.returnValue = "";
    }

    function onClick(event: MouseEvent) {
      if (skipGuard.current || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;

      // React'in bağlantı işleyicisinden önce yakala, onay sonrası yönlendir.
      event.preventDefault();
      event.stopPropagation();
      void confirm({
        title: "Kaydedilmemiş değişiklikler var",
        description: "Bu sayfadan çıkarsan yaptığın değişiklikler kaybolur.",
        confirmLabel: "Kaydetmeden çık",
        cancelLabel: "Sayfada kal",
        tone: "danger",
      }).then((ok) => {
        if (!ok) return;
        skipGuard.current = true;
        router.push(url.pathname + url.search + url.hash);
      });
    }

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, confirm, router]);

  /* ---------- Alan güncelleme ---------- */
  function withAutomaticSeo(
    current: ProductFormValues,
    changes: Partial<ProductFormValues>,
  ): ProductFormValues {
    const next = { ...current, ...changes };
    if (productId) return next;

    const nextCategory = categories.find((item) => item.id === next.categoryId)?.name || "";
    const generated = createProductSeo(next.title, nextCategory, next.shortDescription, next.description);

    return {
      ...next,
      seo: {
        ...next.seo,
        title: seoTitleEdited.current ? next.seo.title : generated.title,
        description: seoDescriptionEdited.current ? next.seo.description : generated.description,
        keywords: seoKeywordsEdited.current ? next.seo.keywords : generated.keywords,
      },
    };
  }

  function regenerateSeo(): void {
    seoTitleEdited.current = false;
    seoDescriptionEdited.current = false;
    seoKeywordsEdited.current = false;
    setValues((current) => ({
      ...current,
      seo: createProductSeo(current.title, categoryName, current.shortDescription, current.description),
    }));
    toast.info("SEO alanları ürün bilgilerine göre yenilendi");
  }

  function updateField<TKey extends keyof ProductFormValues>(key: TKey, value: ProductFormValues[TKey]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  /* ---------- Görseller ---------- */
  function addFiles(list: FileList | File[] | null) {
    const selected = Array.from(list || []);
    if (selected.length === 0) return;

    const valid: File[] = [];
    const rejected: string[] = [];
    for (const file of selected) {
      if (!UPLOAD_LIMITS.allowedImageTypes.includes(file.type as (typeof UPLOAD_LIMITS.allowedImageTypes)[number])) {
        rejected.push(`${file.name}: desteklenmeyen biçim`);
      } else if (file.size > UPLOAD_LIMITS.maxImageSizeBytes) {
        rejected.push(`${file.name}: 10 MB'tan büyük`);
      } else {
        valid.push(file);
      }
    }

    const available = PRODUCT_LIMITS.maxImages - items.length;
    const accepted = valid.slice(0, Math.max(0, available));

    if (accepted.length > 0) {
      const nextItems: ImageItem[] = accepted.map((file) => ({
        key: `new-${createId()}`,
        kind: "new",
        file,
        preview: URL.createObjectURL(file),
      }));
      setItems((current) => [...current, ...nextItems]);
    }

    if (valid.length > accepted.length) {
      toast.error(
        `En fazla ${PRODUCT_LIMITS.maxImages} görsel eklenebilir`,
        `${valid.length - accepted.length} görsel eklenmedi.`,
      );
    }
    if (rejected.length > 0) {
      toast.error("Bazı dosyalar eklenmedi", rejected.slice(0, 3).join(" · "));
    }
  }

  function moveItem(key: string, toIndex: number) {
    setItems((current) => {
      const from = current.findIndex((item) => item.key === key);
      if (from < 0) return current;
      const target = Math.max(0, Math.min(current.length - 1, toIndex));
      if (target === from) return current;
      const next = [...current];
      const [moved] = next.splice(from, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }

  async function removeItem(item: ImageItem) {
    if (item.kind === "new") {
      URL.revokeObjectURL(item.preview);
      setItems((current) => current.filter((entry) => entry.key !== item.key));
      return;
    }

    const ok = await confirm({
      title: "Görsel kaldırılsın mı?",
      description: "Görsel, ürün kaydedildiğinde depolamadan kalıcı olarak silinir. Kaydetmeden çıkarsan silinmez.",
      confirmLabel: "Kaldır",
      tone: "danger",
    });
    if (!ok) return;

    // Dosya hemen silinmez; ürün başarıyla kaydedildikten sonra silinir.
    if (item.image.storagePath) {
      setPendingImageDeletes((current) => [...current, item.image]);
    }
    setItems((current) => current.filter((entry) => entry.key !== item.key));
  }

  function onTileDragStart(event: DragEvent<HTMLLIElement>, key: string) {
    setDragKey(key);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", key);
  }

  function onTileDrop(event: DragEvent<HTMLLIElement>, index: number) {
    event.preventDefault();
    event.stopPropagation();
    const key = dragKey || event.dataTransfer.getData("text/plain");
    if (key) moveItem(key, index);
    else if (event.dataTransfer.files.length > 0) addFiles(event.dataTransfer.files);
    setDragKey(null);
    setOverKey(null);
  }

  async function uploadNewItems(
    targetId: string,
    alt: string,
  ): Promise<{ uploaded: Map<string, ImageAsset>; error: unknown }> {
    const uploaded = new Map<string, ImageAsset>();
    const queue = items
      .map((item, index) => ({ item, index }))
      .filter((entry): entry is { item: Extract<ImageItem, { kind: "new" }>; index: number } => entry.item.kind === "new");

    for (const { item, index } of queue) {
      try {
        setProgress((current) => ({ ...current, [item.key]: 0 }));
        const image = await uploadImage(
          item.file,
          STORAGE_PATHS.product(targetId),
          alt,
          index,
          ({ percent }) => setProgress((current) => ({ ...current, [item.key]: percent })),
        );
        uploaded.set(item.key, image);
        setProgress((current) => ({ ...current, [item.key]: 100 }));
      } catch (error) {
        return { uploaded, error };
      }
    }
    return { uploaded, error: null };
  }

  function buildImages(uploaded: Map<string, ImageAsset>): ImageAsset[] {
    return items
      .map((item) => (item.kind === "existing" ? item.image : uploaded.get(item.key)))
      .filter((image): image is ImageAsset => Boolean(image))
      .map((image, index) => ({ ...image, sortOrder: index }));
  }

  async function flushPendingImageDeletes(): Promise<number> {
    if (pendingImageDeletes.length === 0) return 0;
    const results = await Promise.allSettled(pendingImageDeletes.map((image) => deleteImageAsset(image)));
    setPendingImageDeletes([]);
    const failedCount = results.filter((item) => item.status === "rejected").length;
    if (failedCount > 0) {
      console.warn("Some removed product images could not be deleted:", results);
    }
    return failedCount;
  }

  /* ---------- Kaydet ---------- */
  function jumpToFirstError(keys: FieldKey[]) {
    const first = keys[0];
    if (!first) return;
    setTab(FIELD_TAB[first]);
    window.setTimeout(() => {
      document.getElementById(`pe-${first}`)?.focus();
    }, 60);
  }

  async function handleSubmit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (saving) return;
    setSubmitted(true);

    if (errorKeys.length > 0) {
      toast.error("Kaydetmeden önce hataları düzelt", errorKeys.map((key) => FIELD_LABEL[key]).join(", "));
      jumpToFirstError(errorKeys);
      return;
    }

    setSaving(true);

    try {
      const slug = slugPreview;
      const slugAvailable = await isProductSlugAvailable(slug, productId);
      if (!slugAvailable) {
        setTab("temel");
        throw new Error("Bu ürün bağlantısı başka bir üründe kullanılıyor. Bağlantıyı değiştir.");
      }

      if (items.length > PRODUCT_LIMITS.maxImages) {
        throw new Error(`Bir üründe en fazla ${PRODUCT_LIMITS.maxImages} görsel olabilir.`);
      }

      const selectedCategory = categories.find((item) => item.id === values.categoryId);
      const cleanPrice = price ?? 0;
      const cleanCompare = compareAtPrice !== null && compareAtPrice > 0 ? compareAtPrice : null;

      const payload: ProductFormValues = {
        ...values,
        title: values.title.trim(),
        slug,
        price: cleanPrice,
        compareAtPrice: cleanCompare,
        shortDescription: values.shortDescription.trim(),
        description: values.description.trim(),
        specifications: values.specifications
          .filter((item) => item.name.trim() && item.value.trim())
          .map((item, index) => ({
            ...item,
            name: item.name.trim(),
            value: item.value.trim(),
            sortOrder: index,
          })),
        seo: {
          ...values.seo,
          title: values.seo.title.trim() || values.title.trim(),
          description: values.seo.description.trim() || values.shortDescription.trim(),
          keywords: values.seo.keywords.map((item) => item.trim()).filter(Boolean),
        },
      };

      const productPayload = {
        ...payload,
        categoryName: selectedCategory?.name,
      };

      if (productId) {
        const { uploaded, error: uploadError } = await uploadNewItems(productId, payload.title);

        if (uploadError) {
          // Kısmen yüklenen dosyaları geri al; ürün kaydı değişmedi.
          await Promise.allSettled([...uploaded.values()].map((image) => deleteImageAsset(image)));
          throw new Error(`Görseller yüklenemedi: ${getErrorMessage(uploadError, "bilinmeyen hata")}`);
        }

        const images = buildImages(uploaded);
        await updateProduct(productId, { ...productPayload, images });

        for (const item of items) {
          if (item.kind === "new") URL.revokeObjectURL(item.preview);
        }
        const nextValues = { ...payload, images };
        const nextItems = imagesToItems(images);
        const nextPrice = formatAdminPriceInput(cleanPrice);
        const nextCompare = formatAdminPriceInput(cleanCompare);
        setValues(nextValues);
        setItems(nextItems);
        setPriceText(nextPrice);
        setCompareText(nextCompare);
        setProgress({});
        setSaved({ values: nextValues, priceText: nextPrice, compareText: nextCompare, items: nextItems });
        setSavedProductStatus(nextValues.status);
        setSubmitted(false);
        setTouched({});

        const failedDeletes = await flushPendingImageDeletes();
        if (failedDeletes > 0) {
          toast.info("Ürün güncellendi", `${failedDeletes} eski görsel depolamadan silinemedi.`);
        } else {
          toast.success("Ürün kaydedildi", payload.title);
        }
      } else {
        const created = await createProduct({ ...productPayload, images: [] });
        let flash = "Ürün oluşturuldu.";

        if (newCount > 0) {
          const { uploaded, error: uploadError } = await uploadNewItems(created.id, payload.title);
          const images = buildImages(uploaded);

          try {
            if (images.length > 0) {
              await updateProduct(created.id, { images });
            }
          } catch (reason: unknown) {
            console.error("Created product image update error:", reason);
            flash = `Ürün oluşturuldu ancak görseller ürüne eklenemedi: ${getErrorMessage(reason, "bilinmeyen hata")}`;
          }

          if (uploadError) {
            console.error("Created product image upload error:", uploadError);
            flash = `Ürün oluşturuldu ancak ${newCount - uploaded.size} görsel yüklenemedi: ${getErrorMessage(uploadError, "bilinmeyen hata")}. Görselleri bu ekrandan tekrar ekleyebilirsin.`;
          }
        }

        // Ürün artık mevcut; "yeni ürün" ekranında kalıp tekrar kaydetmek
        // mükerrer ürün oluşturacağı için her durumda düzenleme ekranına geç.
        skipGuard.current = true;
        writeFlashMessage(flash);
        router.replace(ROUTES.editProduct(created.id));
      }
    } catch (reason: unknown) {
      toast.error("Ürün kaydedilemedi", getErrorMessage(reason, "Bilinmeyen hata"));
    } finally {
      setSaving(false);
    }
  }

  async function discardChanges() {
    const ok = await confirm({
      title: "Değişiklikler geri alınsın mı?",
      description: "Son kaydedilen hâle dönülür. Eklenen ama kaydedilmemiş görseller de kaldırılır.",
      confirmLabel: "Geri al",
      tone: "danger",
    });
    if (!ok) return;
    for (const item of items) {
      if (item.kind === "new") URL.revokeObjectURL(item.preview);
    }
    setValues(saved.values);
    setPriceText(saved.priceText);
    setCompareText(saved.compareText);
    setItems(saved.items);
    setPendingImageDeletes([]);
    setSubmitted(false);
    setTouched({});
    toast.info("Değişiklikler geri alındı");
  }

  /* ---------- Özellikler ---------- */
  function addSpec(name = "") {
    if (values.specifications.length >= PRODUCT_LIMITS.maxSpecifications) {
      toast.error(`En fazla ${PRODUCT_LIMITS.maxSpecifications} özellik eklenebilir`);
      return;
    }
    const id = createId();
    setValues((current) => ({
      ...current,
      specifications: [
        ...current.specifications,
        { id, name, value: "", sortOrder: current.specifications.length },
      ],
    }));
    window.setTimeout(() => {
      document.getElementById(`spec-${name ? "value" : "name"}-${id}`)?.focus();
    }, 30);
  }

  function updateSpec(id: string, changes: { name?: string; value?: string }) {
    setValues((current) => ({
      ...current,
      specifications: current.specifications.map((item) => (item.id === id ? { ...item, ...changes } : item)),
    }));
  }

  function moveSpec(index: number, delta: number) {
    setValues((current) => {
      const target = index + delta;
      if (target < 0 || target >= current.specifications.length) return current;
      const next = [...current.specifications];
      [next[index], next[target]] = [next[target], next[index]];
      return { ...current, specifications: next };
    });
  }

  /* =========================================================
     Render
  ========================================================= */

  if (loading) {
    return (
      <>
        <PageHeader eyebrow="ÜRÜN EDİTÖRÜ" title="Yükleniyor…" />
        <div className={styles.layout}>
          <div className={styles.loading}>
            <Skeleton height={48} radius={12} />
            <div className={styles.card}>
              <SkeletonText lines={6} />
            </div>
          </div>
          <div className={styles.card}>
            <Skeleton height={220} radius={14} />
            <SkeletonText lines={3} />
          </div>
        </div>
      </>
    );
  }

  if (notFound || loadError) {
    return (
      <>
        <PageHeader eyebrow="ÜRÜN EDİTÖRÜ" title={notFound ? "Ürün bulunamadı" : "Yüklenemedi"} />
        <EmptyState
          tone={loadError ? "error" : undefined}
          icon={loadError ? "alert-circle" : "package"}
          title={notFound ? "Bu ürün bulunamadı" : "Ürün bilgileri yüklenemedi"}
          description={loadError ?? "Ürün silinmiş ya da bağlantı hatalı olabilir."}
          action={
            <Link href={ROUTES.adminProducts} className="admin-secondary-button">
              <Icon name="arrow-left" size={16} /> Ürün listesine dön
            </Link>
          }
        />
      </>
    );
  }

  /* ---------- Önizleme ---------- */
  const cover = items[0];
  const coverUrl = cover ? (cover.kind === "existing" ? cover.image.url : cover.preview) : null;
  const previewPrice = price !== null && !Number.isNaN(price) ? price : 0;
  const discount = getDiscountPercent(previewPrice, compareAtPrice !== null && !Number.isNaN(compareAtPrice) ? compareAtPrice : null);
  const soldOut = values.status === "sold_out" || values.stockStatus === "out_of_stock";

  const checklist = [
    { label: "Ürün adı", done: !errors.title },
    { label: "Kategori", done: Boolean(values.categoryId) },
    { label: "Fiyat", done: !errors.price && previewPrice > 0 },
    { label: "En az 1 görsel", done: items.length > 0 },
    { label: "Kısa açıklama", done: values.shortDescription.trim().length >= 20 },
    { label: "Teknik özellik", done: values.specifications.some((item) => item.name.trim() && item.value.trim()) },
  ];
  const checklistDone = checklist.filter((item) => item.done).length;

  const previewCard = (
    <div className={styles.card}>
      <div className={styles.previewLabel}>
        <span>Sitede böyle görünür</span>
        <RequestStatusBadge kind="product" status={values.status} />
      </div>
      <article className={cx(styles.preview, values.status === "passive" && styles.previewHidden)} aria-label="Ürün kartı önizlemesi">
        <div className={styles.previewMedia}>
          {coverUrl ? <img src={coverUrl} alt="" /> : <Icon name="package" size={38} />}
          <div className={styles.previewBadges}>
            {values.isNew && <span className={styles.previewBadge}>Yeni</span>}
            {discount > 0 && <span className={cx(styles.previewBadge, styles.previewBadgeAccent)}>%{discount}</span>}
            {soldOut && <span className={cx(styles.previewBadge, styles.previewBadgeDark)}>Tükendi</span>}
          </div>
        </div>
        <div className={styles.previewBody}>
          <span className={styles.previewCategory}>{categoryName || "Ürün"}</span>
          <h3 className={styles.previewTitle}>{values.title.trim() || "Ürün adı"}</h3>
          <p className={styles.previewDesc}>{values.shortDescription.trim() || "Kısa açıklama burada görünür."}</p>
          <div className={styles.previewFoot}>
            <span className={styles.previewPrice}>
              <strong>{formatCurrency(previewPrice)}</strong>
              {discount > 0 && compareAtPrice !== null && <del>{formatCurrency(compareAtPrice)}</del>}
            </span>
            <span className={cx(styles.previewCta, soldOut && styles.previewCtaOff)}>
              <Icon name="shopping-bag" size={14} />
              {soldOut ? "Stokta Yok" : "Sepete Ekle"}
            </span>
          </div>
        </div>
      </article>
      {values.status === "passive" && (
        <p className={styles.previewNote}>
          <Icon name="lock" size={15} /> Pasif ürünler sitede listelenmez.
        </p>
      )}
      {productId && savedProductStatus === "active" && slugPreview && (
        <a className="admin-secondary-button" href={ROUTES.product(values.slug || slugPreview)} target="_blank" rel="noreferrer">
          <Icon name="external-link" size={15} /> Sitede aç
        </a>
      )}
      <div>
        <span className={styles.groupLabel}>
          Hazırlık {checklistDone}/{checklist.length}
        </span>
        <ul className={styles.checklist}>
          {checklist.map((item) => (
            <li key={item.label} className={item.done ? styles.done : undefined}>
              <span className={styles.checkDot}>{item.done && <Icon name="check" size={11} />}</span>
              {item.label}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );

  const tabItems: { value: TabKey; label: string; icon?: string; count?: number }[] = [
    { value: "temel", label: "Temel", icon: "file-text" },
    { value: "fiyat", label: "Fiyat & durum", icon: "tag" },
    { value: "gorseller", label: "Görseller", icon: "image", count: items.length },
    { value: "ozellikler", label: "Özellikler", icon: "layers", count: values.specifications.length },
    { value: "seo", label: "SEO", icon: "search" },
    ...(compact ? [{ value: "onizleme" as const, label: "Önizleme", icon: "eye" }] : []),
  ];
  const activeTab: TabKey = !compact && tab === "onizleme" ? "temel" : tab;
  const visibleErrors = submitted ? errorKeys : [];

  const saveLabel = saving
    ? newCount > 0
      ? "Görseller yükleniyor…"
      : "Kaydediliyor…"
    : productId
      ? "Kaydet"
      : "Ürünü oluştur";

  return (
    <>
      {dialog}

      <PageHeader
        eyebrow="ÜRÜN EDİTÖRÜ"
        title={productId ? values.title || "Ürünü düzenle" : "Yeni ürün"}
        description={
          productId
            ? "Bilgileri, fiyatı, görselleri ve SEO alanlarını güncelle."
            : "Bilgileri doldur; görseller kaydedildiğinde yüklenir."
        }
       
        meta={productId ? <RequestStatusBadge kind="product" status={savedProductStatus ?? values.status} /> : undefined}
      />

      <form onSubmit={(event) => void handleSubmit(event)} noValidate>
        <div className={styles.layout}>
          <div className={styles.main}>
            {visibleErrors.length > 0 && (
              <div className={styles.errorSummary} role="alert">
                <strong>
                  <Icon name="alert-circle" size={16} />
                  {visibleErrors.length} alan düzeltilmeli
                </strong>
                <ul>
                  {visibleErrors.map((key) => (
                    <li key={key}>
                      <button type="button" onClick={() => jumpToFirstError([key])}>
                        {FIELD_LABEL[key]}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className={styles.tabsWrap}>
              <Tabs<TabKey> id="urun-editor" ariaLabel="Ürün bölümleri" items={tabItems} value={activeTab} onChange={setTab} />
            </div>

            {/* ---------- Temel bilgiler ---------- */}
            <TabPanel id="urun-editor" value="temel" active={activeTab}>
              <section className={styles.card}>
                <div className={styles.cardHead}>
                  <div>
                    <h2>Temel bilgiler</h2>
                    <p>Ürünün mağazada görünen adı, kategorisi ve açıklaması.</p>
                  </div>
                </div>

                <label className={cx("admin-field", showError("title") && styles.invalid)}>
                  <span>Ürün adı *</span>
                  <input
                    id="pe-title"
                    value={values.title}
                    maxLength={PRODUCT_LIMITS.titleMaxLength + 20}
                    aria-invalid={Boolean(showError("title"))}
                    onChange={(event) => {
                      const title = event.target.value;
                      setValues((current) =>
                        withAutomaticSeo(current, {
                          title,
                          slug: productId ? current.slug : slugify(title),
                        }),
                      );
                    }}
                    onBlur={() => {
                      touch("title");
                      const fixed = normalizeProductTitle(values.title);
                      if (fixed === values.title) return;
                      setTitleAutoFixed(`"${values.title.trim()}" → "${fixed}"`);
                      setValues((current) => {
                        const next = withAutomaticSeo(current, {
                          title: fixed,
                          slug: productId ? current.slug : slugify(fixed),
                        });
                        // Kayıtlı üründe SEO başlığı otomatik üretilmez; eski adı içeriyorsa güncellenir.
                        return productId
                          ? {
                              ...next,
                              seo: {
                                ...next.seo,
                                title: replaceTitleInSeo(next.seo.title, current.title, fixed),
                              },
                            }
                          : next;
                      });
                    }}
                    placeholder="Örn. Samsung 55 İnç Smart TV"
                  />
                  <span className={styles.fieldMeta}>
                    {showError("title") ? <FieldError>{errors.title}</FieldError> : <span>Marka, model ve ana özelliği yaz.</span>}
                    <Counter value={values.title.trim().length} max={PRODUCT_LIMITS.titleMaxLength} />
                  </span>
                  {titleAutoFixed && <small className="admin-field-hint">Yazım otomatik düzeltildi: {titleAutoFixed}</small>}
                </label>

                <div className={styles.grid2}>
                  <label className={cx("admin-field", showError("categoryId") && styles.invalid)}>
                    <span>Kategori *</span>
                    <select
                      id="pe-categoryId"
                      value={values.categoryId}
                      aria-invalid={Boolean(showError("categoryId"))}
                      onBlur={() => touch("categoryId")}
                      onChange={(event) => {
                        touch("categoryId");
                        setValues((current) => withAutomaticSeo(current, { categoryId: event.target.value }));
                      }}
                    >
                      <option value="">Kategori seçin</option>
                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                          {category.status === "passive" ? " (pasif)" : ""}
                        </option>
                      ))}
                    </select>
                    {showError("categoryId") && <FieldError>{errors.categoryId}</FieldError>}
                    {categories.length === 0 && (
                      <small>
                        Henüz kategori yok. <Link href={ROUTES.adminCategories}>Kategori ekle</Link>
                      </small>
                    )}
                  </label>

                  <label className={cx("admin-field", showError("slug") && styles.invalid)}>
                    <span>Bağlantı (slug)</span>
                    <span className={styles.slugRow}>
                      <span className={styles.slugPrefix}>/urunler/</span>
                      <input
                        id="pe-slug"
                        value={values.slug}
                        placeholder={slugify(values.title) || "urun-adi"}
                        onChange={(event) => updateField("slug", event.target.value)}
                        onBlur={() => {
                          touch("slug");
                          setValues((current) => ({ ...current, slug: slugify(current.slug) }));
                        }}
                      />
                    </span>
                    {showError("slug") ? (
                      <FieldError>{errors.slug}</FieldError>
                    ) : productId ? (
                      <small>Değiştirirsen eski bağlantı çalışmaz; Google&apos;daki adres de değişir.</small>
                    ) : (
                      <small>Ürün adından otomatik oluşur.</small>
                    )}
                  </label>
                </div>

                <label className="admin-field">
                  <span>Kısa açıklama</span>
                  <textarea
                    rows={3}
                    value={values.shortDescription}
                    placeholder="Ürün kartında görünen 1–2 cümlelik özet"
                    onChange={(event) =>
                      setValues((current) => withAutomaticSeo(current, { shortDescription: event.target.value }))
                    }
                  />
                  <span className={styles.fieldMeta}>
                    {values.shortDescription.length > PRODUCT_LIMITS.shortDescriptionMaxLength ? (
                      <span className={styles.warn}>Kartta kısaltılarak gösterilir.</span>
                    ) : (
                      <span>Ürün kartında ve aramada görünür.</span>
                    )}
                    <Counter value={values.shortDescription.length} max={PRODUCT_LIMITS.shortDescriptionMaxLength} />
                  </span>
                </label>

                <label className="admin-field">
                  <span>Detaylı açıklama</span>
                  <textarea
                    rows={8}
                    value={values.description}
                    placeholder="Kullanım durumu, kusurlar, teslimat ve garanti bilgisi…"
                    onChange={(event) =>
                      setValues((current) => withAutomaticSeo(current, { description: event.target.value }))
                    }
                  />
                </label>
              </section>
            </TabPanel>

            {/* ---------- Fiyat & durum ---------- */}
            <TabPanel id="urun-editor" value="fiyat" active={activeTab}>
              <section className={styles.card}>
                <div className={styles.cardHead}>
                  <div>
                    <h2>Fiyat</h2>
                    <p>Türkçe biçimde yazabilirsin: 12.500 ya da 12500,50.</p>
                  </div>
                </div>
                <div className={styles.grid2}>
                  <label className={cx("admin-field", showError("price") && styles.invalid)}>
                    <span>Satış fiyatı (₺) *</span>
                    <input
                      id="pe-price"
                      inputMode="decimal"
                      autoComplete="off"
                      value={priceText}
                      placeholder="0"
                      aria-invalid={Boolean(showError("price"))}
                      onChange={(event) => setPriceText(event.target.value)}
                      onBlur={() => {
                        touch("price");
                        const parsed = parseAdminPrice(priceText);
                        if (parsed !== null && !Number.isNaN(parsed)) setPriceText(formatAdminPriceInput(parsed));
                      }}
                    />
                    {showError("price") ? (
                      <FieldError>{errors.price}</FieldError>
                    ) : (
                      <small>{price !== null && !Number.isNaN(price) ? `Sitede: ${formatCurrency(price)}` : " "}</small>
                    )}
                  </label>
                  <label className={cx("admin-field", showError("compareAtPrice") && styles.invalid)}>
                    <span>Eski fiyat (₺)</span>
                    <input
                      id="pe-compareAtPrice"
                      inputMode="decimal"
                      autoComplete="off"
                      value={compareText}
                      placeholder="İsteğe bağlı"
                      aria-invalid={Boolean(showError("compareAtPrice"))}
                      onChange={(event) => setCompareText(event.target.value)}
                      onBlur={() => {
                        touch("compareAtPrice");
                        const parsed = parseAdminPrice(compareText);
                        if (parsed !== null && !Number.isNaN(parsed)) setCompareText(formatAdminPriceInput(parsed));
                      }}
                    />
                    {showError("compareAtPrice") ? (
                      <FieldError>{errors.compareAtPrice}</FieldError>
                    ) : compareAtPrice !== null && price !== null && compareAtPrice <= price ? (
                      <small className={styles.warn}>Satış fiyatından yüksek olmalı; aksi hâlde indirim gösterilmez.</small>
                    ) : (
                      <small>Üstü çizili gösterilir.</small>
                    )}
                  </label>
                </div>
                {discount > 0 && (
                  <span className={styles.discount}>
                    <Icon name="badge-percent" size={15} /> Kartta %{discount} indirim rozeti görünecek
                  </span>
                )}
              </section>

              <section className={styles.card}>
                <div className={styles.cardHead}>
                  <div>
                    <h2>Yayın ve stok</h2>
                    <p>Pasif ürünler sitede görünmez; satılan ürünler &ldquo;Tükendi&rdquo; olarak kalır.</p>
                  </div>
                </div>
                <div>
                  <span className={styles.groupLabel}>Yayın durumu</span>
                  <Segmented<ProductStatus>
                    ariaLabel="Yayın durumu"
                    stretch
                    value={values.status}
                    onChange={(status) => updateField("status", status)}
                    options={STATUS_OPTIONS.map((status) => ({
                      value: status,
                      label: getStatusMeta("product", status).label,
                    }))}
                  />
                </div>
                <div>
                  <span className={styles.groupLabel}>Stok durumu</span>
                  <Segmented<StockStatus>
                    ariaLabel="Stok durumu"
                    stretch
                    value={values.stockStatus}
                    onChange={(stock) => updateField("stockStatus", stock)}
                    options={STOCK_OPTIONS.map((stock) => ({ value: stock, label: STOCK_STATUS_LABELS[stock] }))}
                  />
                </div>
                <div className={styles.switches}>
                  <label className="admin-switch">
                    <input
                      type="checkbox"
                      checked={values.featured}
                      onChange={(event) => updateField("featured", event.target.checked)}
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
                      checked={values.isNew}
                      onChange={(event) => updateField("isNew", event.target.checked)}
                    />
                    <span />
                    <div>
                      <strong>&ldquo;Yeni&rdquo; etiketi</strong>
                      <small>Ürün kartında yeni rozeti göster.</small>
                    </div>
                  </label>
                </div>
              </section>
            </TabPanel>

            {/* ---------- Görseller ---------- */}
            <TabPanel id="urun-editor" value="gorseller" active={activeTab}>
              <section className={styles.card}>
                <div className={styles.cardHead}>
                  <div>
                    <h2>Görseller</h2>
                    <p>İlk görsel kapak olur. Sürükleyerek ya da oklarla sırala.</p>
                  </div>
                  <span className={styles.fieldMeta}>
                    <Counter value={items.length} max={PRODUCT_LIMITS.maxImages} />
                  </span>
                </div>

                <label
                  className={cx(
                    styles.dropzone,
                    dropActive && styles.dropzoneActive,
                    (saving || items.length >= PRODUCT_LIMITS.maxImages) && styles.dropzoneDisabled,
                  )}
                  onDragOver={(event) => {
                    if (dragKey) return;
                    event.preventDefault();
                    setDropActive(true);
                  }}
                  onDragLeave={() => setDropActive(false)}
                  onDrop={(event) => {
                    if (dragKey) return;
                    event.preventDefault();
                    setDropActive(false);
                    if (!saving) addFiles(event.dataTransfer.files);
                  }}
                >
                  <span className={styles.dropIcon}>
                    <Icon name="upload" size={20} />
                  </span>
                  <strong>{compact ? "Fotoğraf seç ya da çek" : "Görselleri sürükle bırak ya da seç"}</strong>
                  <small>
                    JPG, PNG, WebP, AVIF · en fazla 10 MB · ürün başına {PRODUCT_LIMITS.maxImages} görsel
                  </small>
                  <input
                    type="file"
                    multiple
                    accept={ACCEPT}
                    disabled={saving || items.length >= PRODUCT_LIMITS.maxImages}
                    onChange={(event) => {
                      addFiles(event.target.files);
                      event.target.value = "";
                    }}
                  />
                </label>

                {(newCount > 0 || pendingImageDeletes.length > 0) && (
                  <p className={styles.pendingNote}>
                    <Icon name="clock" size={14} />
                    {newCount > 0 && <span>{newCount} yeni görsel kaydedince yüklenecek.</span>}
                    {pendingImageDeletes.length > 0 && (
                      <span>{pendingImageDeletes.length} görsel kaydedince silinecek.</span>
                    )}
                  </p>
                )}

                {items.length === 0 ? (
                  <EmptyState
                    size="compact"
                    icon="image"
                    title="Henüz görsel yok"
                    description="Görselli ürünler çok daha fazla ilgi görür. En az bir fotoğraf ekle."
                  />
                ) : (
                  <ul className={styles.imageGrid} aria-label="Ürün görselleri">
                    {items.map((item, index) => {
                      const url = item.kind === "existing" ? item.image.url : item.preview;
                      const pct = progress[item.key];
                      const uploading = saving && item.kind === "new";
                      return (
                        <li
                          key={item.key}
                          className={cx(
                            styles.tile,
                            index === 0 && styles.tileCover,
                            dragKey === item.key && styles.tileDragging,
                            overKey === item.key && dragKey !== item.key && styles.tileOver,
                          )}
                          draggable={!saving}
                          onDragStart={(event) => onTileDragStart(event, item.key)}
                          onDragEnd={() => {
                            setDragKey(null);
                            setOverKey(null);
                          }}
                          onDragOver={(event) => {
                            event.preventDefault();
                            if (overKey !== item.key) setOverKey(item.key);
                          }}
                          onDrop={(event) => onTileDrop(event, index)}
                        >
                          <div className={styles.tileMedia}>
                            <img src={url} alt={item.kind === "existing" ? item.image.alt || values.title : item.file.name} />
                            <div className={styles.tileBadges}>
                              {index === 0 && <span className={cx(styles.tileBadge, styles.tileBadgeGold)}>Kapak</span>}
                              {item.kind === "new" && <span className={styles.tileBadge}>Yeni</span>}
                            </div>
                            <span className={styles.tileIndex}>{index + 1}</span>
                            {uploading && (
                              <>
                                <span className={styles.progressLabel}>
                                  {pct === undefined ? "Sırada" : pct >= 100 ? "✓" : `%${pct}`}
                                </span>
                                <span className={styles.progress} aria-hidden="true">
                                  <span style={{ width: `${pct ?? 0}%` }} />
                                </span>
                              </>
                            )}
                          </div>
                          <div className={styles.tileBar}>
                            <div>
                              <button
                                type="button"
                                className={styles.tileBtn}
                                disabled={saving || index === 0}
                                aria-label="Sola taşı"
                                title="Sola taşı"
                                onClick={() => moveItem(item.key, index - 1)}
                              >
                                <Icon name="chevron-left" size={16} />
                              </button>
                              <button
                                type="button"
                                className={styles.tileBtn}
                                disabled={saving || index === items.length - 1}
                                aria-label="Sağa taşı"
                                title="Sağa taşı"
                                onClick={() => moveItem(item.key, index + 1)}
                              >
                                <Icon name="chevron-right" size={16} />
                              </button>
                            </div>
                            <div>
                              <button
                                type="button"
                                className={cx(styles.tileBtn, index === 0 && styles.tileBtnActive)}
                                disabled={saving || index === 0}
                                aria-label={index === 0 ? "Kapak görseli" : "Kapak yap"}
                                title={index === 0 ? "Kapak görseli" : "Kapak yap"}
                                onClick={() => moveItem(item.key, 0)}
                              >
                                <Icon name="star" size={15} />
                              </button>
                              <button
                                type="button"
                                className={cx(styles.tileBtn, styles.tileBtnDanger)}
                                disabled={saving}
                                aria-label="Görseli kaldır"
                                title="Kaldır"
                                onClick={() => void removeItem(item)}
                              >
                                <Icon name="trash" size={15} />
                              </button>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {items.length > 1 && (
                  <p className={styles.imageNote}>İpucu: Kapak için ürünün tamamını gösteren, aydınlık bir fotoğraf seç.</p>
                )}
              </section>
            </TabPanel>

            {/* ---------- Özellikler ---------- */}
            <TabPanel id="urun-editor" value="ozellikler" active={activeTab}>
              <section className={styles.card}>
                <div className={styles.cardHead}>
                  <div>
                    <h2>Teknik özellikler</h2>
                    <p>Ürün sayfasında tablo olarak görünür. Boş satırlar kaydedilmez.</p>
                  </div>
                  <button type="button" className="admin-secondary-button" onClick={() => addSpec()}>
                    <Icon name="plus" size={16} /> Özellik ekle
                  </button>
                </div>

                {values.specifications.length === 0 ? (
                  <EmptyState
                    size="compact"
                    icon="layers"
                    title="Özellik eklenmedi"
                    description="Marka, model, ölçü gibi bilgiler müşterinin karar vermesini kolaylaştırır."
                  />
                ) : (
                  <ul className={styles.specList}>
                    {values.specifications.map((spec, index) => {
                      const half = Boolean(spec.name.trim()) !== Boolean(spec.value.trim());
                      return (
                        <li key={spec.id} className={cx(styles.specRow, half && submitted && styles.invalid)}>
                          <span className={styles.specMove}>
                            <button
                              type="button"
                              aria-label="Yukarı taşı"
                              disabled={index === 0}
                              onClick={() => moveSpec(index, -1)}
                            >
                              <Icon name="chevron-down" size={14} className={styles.flip} />
                            </button>
                            <button
                              type="button"
                              aria-label="Aşağı taşı"
                              disabled={index === values.specifications.length - 1}
                              onClick={() => moveSpec(index, 1)}
                            >
                              <Icon name="chevron-down" size={14} />
                            </button>
                          </span>
                          <input
                            id={`spec-name-${spec.id}`}
                            value={spec.name}
                            placeholder="Özellik (ör. Marka)"
                            aria-label={`${index + 1}. özellik adı`}
                            onChange={(event) => updateSpec(spec.id, { name: event.target.value })}
                          />
                          <input
                            id={`spec-value-${spec.id}`}
                            value={spec.value}
                            placeholder="Değer (ör. Arçelik)"
                            aria-label={`${index + 1}. özellik değeri`}
                            onChange={(event) => updateSpec(spec.id, { value: event.target.value })}
                          />
                          <button
                            type="button"
                            className="admin-icon-button admin-icon-button--danger"
                            aria-label="Özelliği sil"
                            onClick={() =>
                              setValues((current) => ({
                                ...current,
                                specifications: current.specifications.filter((item) => item.id !== spec.id),
                              }))
                            }
                          >
                            <Icon name="trash" size={15} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {values.specifications.some((spec) => Boolean(spec.name.trim()) !== Boolean(spec.value.trim())) && (
                  <small className={styles.warn}>Adı ya da değeri boş olan satırlar kaydedilmez.</small>
                )}

                <div>
                  <span className={styles.groupLabel}>Hızlı ekle</span>
                  <div className={styles.suggestions}>
                    {SPEC_SUGGESTIONS.filter(
                      (name) =>
                        !values.specifications.some(
                          (spec) => spec.name.trim().toLocaleLowerCase("tr-TR") === name.toLocaleLowerCase("tr-TR"),
                        ),
                    ).map((name) => (
                      <button key={name} type="button" onClick={() => addSpec(name)}>
                        <Icon name="plus" size={12} /> {name}
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            </TabPanel>

            {/* ---------- SEO ---------- */}
            <TabPanel id="urun-editor" value="seo" active={activeTab}>
              <section className={styles.card}>
                <div className={styles.cardHead}>
                  <div>
                    <h2>Arama motoru (SEO)</h2>
                    <p>Ürün bilgilerine göre otomatik hazırlanır; istersen düzenle.</p>
                  </div>
                  <button type="button" className="admin-secondary-button" onClick={regenerateSeo}>
                    <Icon name="sparkles" size={16} /> Otomatik doldur
                  </button>
                </div>

                <div className={styles.serp} aria-label="Google sonuç önizlemesi">
                  <span className={styles.serpUrl}>
                    ugurbeyspot.com › urunler › {slugPreview || "urun-adi"}
                  </span>
                  <span className={styles.serpTitle}>{values.seo.title.trim() || values.title.trim() || "Ürün başlığı"}</span>
                  <span className={styles.serpDesc}>
                    {values.seo.description.trim() || values.shortDescription.trim() || "Açıklama burada görünür."}
                  </span>
                </div>

                <label className="admin-field">
                  <span>SEO başlığı</span>
                  <input
                    value={values.seo.title}
                    placeholder={values.title || "Boş bırakılırsa ürün adı kullanılır"}
                    onChange={(event) => {
                      seoTitleEdited.current = true;
                      setValues((current) => ({ ...current, seo: { ...current.seo, title: event.target.value } }));
                    }}
                  />
                  <span className={styles.fieldMeta}>
                    <span>Google&apos;da 50–60 karakter idealdir.</span>
                    <Counter value={values.seo.title.length} max={60} />
                  </span>
                </label>

                <label className="admin-field">
                  <span>SEO açıklaması</span>
                  <textarea
                    rows={3}
                    value={values.seo.description}
                    placeholder="Boş bırakılırsa kısa açıklama kullanılır"
                    onChange={(event) => {
                      seoDescriptionEdited.current = true;
                      setValues((current) => ({ ...current, seo: { ...current.seo, description: event.target.value } }));
                    }}
                  />
                  <span className={styles.fieldMeta}>
                    <span>120–155 karakter idealdir.</span>
                    <Counter value={values.seo.description.length} max={155} />
                  </span>
                </label>

                <label className="admin-field">
                  <span>Anahtar kelimeler</span>
                  <KeywordsField
                    value={values.seo.keywords}
                    placeholder="Virgülle ayırın: konya, ikinci el, spot"
                    onKeywordsChange={(keywords) => {
                      seoKeywordsEdited.current = true;
                      setValues((current) => ({ ...current, seo: { ...current.seo, keywords } }));
                    }}
                  />
                  <small>{values.seo.keywords.length} anahtar kelime</small>
                </label>
              </section>
            </TabPanel>

            {compact && (
              <TabPanel id="urun-editor" value="onizleme" active={activeTab}>
                {previewCard}
              </TabPanel>
            )}
          </div>

          {!compact && <aside className={styles.side} aria-label="Canlı önizleme">{previewCard}</aside>}
        </div>

        <div className={cx("admin-sticky-save", styles.saveBar)}>
          <div className={styles.saveState} aria-live="polite">
            <span
              className={cx(
                styles.dot,
                dirty && styles.dotDirty,
                submitted && errorKeys.length > 0 && styles.dotError,
              )}
            />
            <div className="admin-sticky-save__status">
              <div>
                <strong>
                  {submitted && errorKeys.length > 0
                    ? `${errorKeys.length} alan düzeltilmeli`
                    : dirty
                      ? "Kaydedilmemiş değişiklikler"
                      : productId
                        ? "Tüm değişiklikler kaydedildi"
                        : "Yeni ürün taslağı"}
                </strong>
                <small>
                  {newCount > 0 ? `${newCount} görsel yüklenecek` : productId ? "Kaydet ile sitede güncellenir" : "Kaydet ile oluşturulur"}
                </small>
              </div>
            </div>
          </div>
          <div className={styles.saveActions}>
            {productId && dirty && (
              <button type="button" className="admin-secondary-button" disabled={saving} onClick={() => void discardChanges()}>
                Geri al
              </button>
            )}
            <button className="admin-primary-button" type="submit" disabled={saving || (Boolean(productId) && !dirty)}>
              <Icon name="save" size={17} />
              {saveLabel}
            </button>
          </div>
        </div>
      </form>
    </>
  );
}
