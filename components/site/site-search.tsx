"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import Icon from "@/components/ui/icon";
import { trackGa4Event } from "@/lib/analytics";
import { getCategories } from "@/lib/categories";
import { ROUTES } from "@/lib/constants";
import { DEFAULT_SITE_SETTINGS } from "@/lib/default-content";
import { getProducts } from "@/lib/products";
import type { Category, Product } from "@/lib/types";
import { buildWhatsappUrl, formatCurrency } from "@/lib/utils";

import styles from "./site-search.module.css";

const RECENT_KEY = "ugurbey_recent_searches_v1";
const MAX_RESULTS = 8;
const POPULAR = ["Buzdolabı", "Çamaşır makinesi", "Koltuk takımı", "Yatak odası", "Bulaşık makinesi"];

/* Ürünler bir kez çekilir, pencere her açılışta yeniden beklemez. */
let catalogPromise: Promise<{ products: Product[]; categories: Category[] }> | null = null;

function loadCatalog() {
  if (!catalogPromise) {
    catalogPromise = Promise.all([
      getProducts({ includePassive: true }),
      getCategories(),
    ])
      .then(([products, categories]) => ({
        products: products.filter((item) => item.status !== "passive"),
        categories,
      }))
      .catch((error: unknown) => {
        catalogPromise = null;
        throw error;
      });
  }
  return catalogPromise;
}

/** Türkçe karaktersiz yazımı da eşler: "camasir" → "çamaşır". */
function fold(value: string): string {
  return value
    .toLocaleLowerCase("tr-TR")
    .replace(/[çc]/g, "c")
    .replace(/[ğg]/g, "g")
    .replace(/[ıi]/g, "i")
    .replace(/[öo]/g, "o")
    .replace(/[şs]/g, "s")
    .replace(/[üu]/g, "u")
    .replace(/\s+/g, " ")
    .trim();
}

function readRecent(): string[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(RECENT_KEY) || "[]") as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string").slice(0, 5) : [];
  } catch {
    return [];
  }
}

function saveRecent(term: string): void {
  try {
    const next = [term, ...readRecent().filter((item) => fold(item) !== fold(term))].slice(0, 5);
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // depolama kapalı
  }
}

interface ScoredProduct {
  product: Product;
  score: number;
}

function searchProducts(products: Product[], query: string): ScoredProduct[] {
  const tokens = fold(query).split(" ").filter(Boolean);
  if (tokens.length === 0) return [];

  return products
    .map((product) => {
      const title = fold(product.title);
      const haystack = fold(
        [product.title, product.categoryName, product.shortDescription, product.description]
          .filter(Boolean)
          .join(" "),
      );

      if (!tokens.every((token) => haystack.includes(token))) return null;

      let score = 0;
      for (const token of tokens) {
        if (title.startsWith(token)) score += 6;
        else if (title.includes(` ${token}`)) score += 4;
        else if (title.includes(token)) score += 3;
        else score += 1;
      }
      if (product.status === "sold_out" || product.stockStatus === "out_of_stock") score -= 3;
      if (product.featured) score += 1;

      return { product, score };
    })
    .filter((item): item is ScoredProduct => item !== null)
    .sort((a, b) => b.score - a.score || b.product.createdAt.localeCompare(a.product.createdAt));
}

/** Eşleşen kısmı vurgular. */
function Highlight({ text, query }: { text: string; query: string }) {
  const tokens = fold(query).split(" ").filter((token) => token.length > 1);
  if (tokens.length === 0) return <>{text}</>;

  const folded = fold(text);
  // fold() harf sayısını koruduğu için konumlar orijinal metinle örtüşür.
  const marks = new Array<boolean>(text.length).fill(false);
  for (const token of tokens) {
    let index = folded.indexOf(token);
    while (index !== -1) {
      for (let i = index; i < index + token.length && i < marks.length; i += 1) marks[i] = true;
      index = folded.indexOf(token, index + token.length);
    }
  }

  const parts: { text: string; mark: boolean }[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const last = parts[parts.length - 1];
    if (last && last.mark === marks[i]) last.text += text[i];
    else parts.push({ text: text[i], mark: marks[i] });
  }

  return (
    <>
      {parts.map((part, index) =>
        part.mark ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>,
      )}
    </>
  );
}

export default function SiteSearch({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [catalog, setCatalog] = useState<{ products: Product[]; categories: Category[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;

    let active = true;
    const frame = window.requestAnimationFrame(() => {
      setRecent(readRecent());
      inputRef.current?.focus();
    });

    loadCatalog()
      .then((data) => {
        if (active) setCatalog(data);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      active = false;
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = previous;
    };
  }, [open]);

  const results = useMemo(
    () => (catalog && query.trim() ? searchProducts(catalog.products, query).slice(0, MAX_RESULTS) : []),
    [catalog, query],
  );

  const matchedCategories = useMemo(() => {
    if (!catalog || !query.trim()) return [];
    const folded = fold(query);
    return catalog.categories.filter((category) => fold(category.name).includes(folded)).slice(0, 4);
  }, [catalog, query]);

  const latest = useMemo(
    () =>
      catalog
        ? [...catalog.products]
            .filter((item) => item.status === "active")
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .slice(0, 4)
        : [],
    [catalog],
  );

  // Klavyeyle gezilen liste: sorgu varsa sonuçlar, yoksa son eklenenler.
  const navigable = query.trim() ? results.map((item) => item.product) : latest;

  function close(): void {
    setQuery("");
    setActiveIndex(0);
    onClose();
  }

  function openProduct(product: Product): void {
    if (query.trim()) {
      saveRecent(query.trim());
      trackGa4Event("search", { search_term: query.trim() });
    }
    close();
    router.push(ROUTES.product(product.slug));
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>): void {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }

    if (navigable.length === 0) return;

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((current) => {
        const next =
          event.key === "ArrowDown"
            ? (current + 1) % navigable.length
            : (current - 1 + navigable.length) % navigable.length;
        listRef.current
          ?.querySelector<HTMLElement>(`[data-index="${next}"]`)
          ?.scrollIntoView({ block: "nearest" });
        return next;
      });
    }

    if (event.key === "Enter" && navigable[activeIndex]) {
      event.preventDefault();
      openProduct(navigable[activeIndex]);
    }
  }

  if (!open) return null;

  const whatsappAsk = buildWhatsappUrl(
    DEFAULT_SITE_SETTINGS.contact.whatsapp,
    `Merhaba, "${query.trim()}" arıyorum. Elinizde var mı?`,
  );

  const renderProduct = (product: Product, index: number) => {
    const image = [...product.images].sort((a, b) => a.sortOrder - b.sortOrder)[0];
    const soldOut = product.status === "sold_out" || product.stockStatus === "out_of_stock";

    return (
      <button
        key={product.id}
        type="button"
        className={styles.result}
        data-index={index}
        data-active={index === activeIndex ? "true" : undefined}
        role="option"
        aria-selected={index === activeIndex}
        onMouseEnter={() => setActiveIndex(index)}
        onClick={() => openProduct(product)}
      >
        <span className={styles.thumb}>
          {image ? <img src={image.url} alt="" loading="lazy" /> : <Icon name="package" size={20} />}
        </span>
        <span className={styles.resultText}>
          <strong>
            <Highlight text={product.title} query={query} />
          </strong>
          <small>{product.categoryName || "Ürün"}</small>
        </span>
        <span className={styles.resultPrice}>
          {soldOut ? <em>Satıldı</em> : formatCurrency(product.price)}
        </span>
        <Icon name="arrow-right" size={16} className={styles.resultArrow} />
      </button>
    );
  };

  return createPortal(
    <div className={styles.root} onKeyDown={handleKeyDown}>
      <button type="button" className={styles.backdrop} aria-label="Aramayı kapat" tabIndex={-1} onClick={close} />

      <div className={styles.panel} role="dialog" aria-modal="true" aria-label="Ürün ara">
        <div className={styles.inputRow}>
          <Icon name="search" size={21} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value.slice(0, 80));
              setActiveIndex(0);
            }}
            placeholder="Buzdolabı, koltuk takımı, marka…"
            aria-label="Ürün ara"
            role="combobox"
            aria-expanded="true"
            aria-controls="site-search-results"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
          />
          {query && (
            <button type="button" className={styles.clear} onClick={() => setQuery("")} aria-label="Temizle">
              <Icon name="x" size={16} />
            </button>
          )}
          <button type="button" className={styles.esc} onClick={close}>
            Esc
          </button>
        </div>

        <div ref={listRef} id="site-search-results" className={styles.body} role="listbox">
          {!catalog && !failed && (
            <div className={styles.skeleton} aria-label="Yükleniyor">
              {[0, 1, 2].map((item) => (
                <span key={item} />
              ))}
            </div>
          )}

          {failed && <p className={styles.message}>Ürünler şu an yüklenemedi. Biraz sonra tekrar deneyin.</p>}

          {catalog && !query.trim() && (
            <>
              {recent.length > 0 && (
                <section className={styles.section}>
                  <h3>Son aramalar</h3>
                  <div className={styles.chips}>
                    {recent.map((term) => (
                      <button key={term} type="button" onClick={() => setQuery(term)}>
                        <Icon name="clock" size={14} /> {term}
                      </button>
                    ))}
                  </div>
                </section>
              )}

              <section className={styles.section}>
                <h3>Popüler</h3>
                <div className={styles.chips}>
                  {POPULAR.map((term) => (
                    <button key={term} type="button" onClick={() => setQuery(term)}>
                      {term}
                    </button>
                  ))}
                </div>
              </section>

              {latest.length > 0 && (
                <section className={styles.section}>
                  <h3>Yeni gelenler</h3>
                  {latest.map(renderProduct)}
                </section>
              )}
            </>
          )}

          {catalog && query.trim() && (
            <>
              {matchedCategories.length > 0 && (
                <section className={styles.section}>
                  <h3>Kategoriler</h3>
                  <div className={styles.chips}>
                    {matchedCategories.map((category) => (
                      <Link
                        key={category.id}
                        href={ROUTES.category(category.slug)}
                        onClick={close}
                      >
                        <Icon name="grid" size={14} /> {category.name}
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              {results.length > 0 ? (
                <section className={styles.section}>
                  <h3>
                    Ürünler <span>{results.length}</span>
                  </h3>
                  {results.map((item, index) => renderProduct(item.product, index))}
                </section>
              ) : (
                <div className={styles.empty}>
                  <strong>&ldquo;{query.trim()}&rdquo; için ürün bulunamadı</strong>
                  <p>Stoklar her gün değişiyor. Aradığınızı yazın, gelince haber verelim.</p>
                  {whatsappAsk && (
                    <a className={styles.emptyAction} href={whatsappAsk} target="_blank" rel="noreferrer">
                      <Icon name="message-circle" size={17} />
                      WhatsApp&apos;tan sor
                    </a>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <footer className={styles.footer}>
          <span><kbd>↑</kbd><kbd>↓</kbd> gezin</span>
          <span><kbd>Enter</kbd> aç</span>
          <span><kbd>Esc</kbd> kapat</span>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
