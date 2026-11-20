"use client";

import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import Icon from "@/components/ui/icon";
import type { ImageAsset } from "@/lib/types";

import styles from "./product-gallery.module.css";

const ZOOM = 2;
const TAP_SLOP = 6;

interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  startTime: number;
  startPanX: number;
  startPanY: number;
  moved: boolean;
  mode: "swipe" | "pan";
  onImage: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Tam ekran görsel görüntüleyici. Sayfanın üstüne (document.body) portal ile
 * açılır: kaydırma kilidi, odak tuzağı, klavye (←/→/Esc), parmakla sürükle-bırak,
 * tıklayınca 2x yakınlaştırma ve yakınken sürükleyerek gezinme.
 */
export default function ProductLightbox({
  images,
  startIndex,
  title,
  onClose,
}: {
  images: ImageAsset[];
  startIndex: number;
  title: string;
  onClose: (index: number) => void;
}) {
  const count = images.length;
  const [index, setIndex] = useState(startIndex);
  const [loaded, setLoaded] = useState<Set<number>>(
    () => new Set([startIndex - 1, startIndex, startIndex + 1]),
  );
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const activeImageRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const indexRef = useRef(startIndex);

  const goTo = useCallback(
    (next: number) => {
      const target = clamp(next, 0, count - 1);
      indexRef.current = target;
      setIndex(target);
      setZoom(null);
      setPan({ x: 0, y: 0 });
      setDragX(0);
      setLoaded((previous) => {
        if (previous.has(target - 1) && previous.has(target) && previous.has(target + 1)) {
          return previous;
        }
        const copy = new Set(previous);
        copy.add(target - 1);
        copy.add(target);
        copy.add(target + 1);
        return copy;
      });
    },
    [count],
  );

  const close = useCallback(() => {
    onClose(indexRef.current);
  }, [onClose]);

  // Kaydırma kilidi + odak yönetimi.
  useEffect(() => {
    const body = document.body;
    const previousOverflow = body.style.overflow;
    const previousPadding = body.style.paddingRight;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    const opener = document.activeElement as HTMLElement | null;

    body.style.overflow = "hidden";
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
    closeRef.current?.focus({ preventScroll: true });

    return () => {
      body.style.overflow = previousOverflow;
      body.style.paddingRight = previousPadding;
      opener?.focus?.({ preventScroll: true });
    };
  }, []);

  // Klavye: Esc, oklar ve Tab odak tuzağı.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        goTo(indexRef.current - 1);
        return;
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        goTo(indexRef.current + 1);
        return;
      }

      if (event.key === "Tab" && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((element) => element.offsetParent !== null);

        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const current = document.activeElement;

        if (event.shiftKey && (current === first || !dialogRef.current.contains(current))) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (current === last || !dialogRef.current.contains(current))) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [close, goTo]);

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>): void {
    if (event.button !== 0) return;
    if ((event.target as HTMLElement).closest("button")) return;

    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startTime: event.timeStamp,
      startPanX: pan.x,
      startPanY: pan.y,
      moved: false,
      mode: zoom ? "pan" : "swipe",
      onImage: event.target === activeImageRef.current,
    };
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>): void {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;

    if (!drag.moved && Math.hypot(dx, dy) < TAP_SLOP) return;

    if (!drag.moved) {
      drag.moved = true;
      setDragging(true);
    }

    if (drag.mode === "pan" && zoom && activeImageRef.current) {
      const width = activeImageRef.current.offsetWidth;
      const height = activeImageRef.current.offsetHeight;
      const originX = (zoom.x / 100) * width;
      const originY = (zoom.y / 100) * height;
      // Görsel kenarları ekrandan içeri kaçmasın (ölçek = 2).
      setPan({
        x: clamp(drag.startPanX + dx, originX - width, originX),
        y: clamp(drag.startPanY + dy, originY - height, originY),
      });
      return;
    }

    const atEdge = (index === 0 && dx > 0) || (index === count - 1 && dx < 0);
    setDragX(atEdge ? dx * 0.32 : dx);
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>): void {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    dragRef.current = null;
    setDragging(false);

    if (!drag.moved) {
      handleTap(event, drag.onImage);
      return;
    }

    if (drag.mode === "pan") return;

    const dx = event.clientX - drag.startX;
    const elapsed = Math.max(1, event.timeStamp - drag.startTime);
    const velocity = dx / elapsed;
    const width = viewportRef.current?.offsetWidth ?? window.innerWidth;

    if ((dx < -width * 0.18 || velocity < -0.45) && index < count - 1) {
      goTo(index + 1);
    } else if ((dx > width * 0.18 || velocity > 0.45) && index > 0) {
      goTo(index - 1);
    } else {
      setDragX(0);
    }
  }

  function handlePointerCancel(): void {
    dragRef.current = null;
    setDragging(false);
    setDragX(0);
  }

  function handleTap(event: ReactPointerEvent<HTMLDivElement>, onImage: boolean): void {
    const image = activeImageRef.current;

    if (zoom) {
      setZoom(null);
      setPan({ x: 0, y: 0 });
      return;
    }

    if (!onImage || !image) {
      close();
      return;
    }

    const rect = image.getBoundingClientRect();
    setZoom({
      x: clamp(((event.clientX - rect.left) / rect.width) * 100, 0, 100),
      y: clamp(((event.clientY - rect.top) / rect.height) * 100, 0, 100),
    });
    setPan({ x: 0, y: 0 });
  }

  const trackStyle = {
    transform: `translate3d(calc(${-index * 100}% + ${dragX}px), 0, 0)`,
  };

  return createPortal(
    <div
      ref={dialogRef}
      className={styles.lightbox}
      role="dialog"
      aria-modal="true"
      aria-label={`${title} görselleri`}
    >
      <div className={styles.lightboxTop}>
        <span className={styles.lightboxCounter} aria-live="polite">
          {index + 1} / {count}
        </span>
        <span className={styles.lightboxTitle}>{title}</span>
        <button
          ref={closeRef}
          type="button"
          className={styles.lightboxButton}
          onClick={close}
          aria-label="Kapat"
        >
          <Icon name="x" size={22} />
        </button>
      </div>

      <div
        ref={viewportRef}
        className={`${styles.lightboxViewport} ${zoom ? styles.isZoomed : ""}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      >
        <div
          className={`${styles.lightboxTrack} ${dragging ? styles.isDragging : ""}`}
          style={trackStyle}
        >
          {images.map((image, imageIndex) => {
            const active = imageIndex === index;
            const imageStyle =
              active && zoom
                ? {
                    transformOrigin: `${zoom.x}% ${zoom.y}%`,
                    transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${ZOOM})`,
                  }
                : undefined;

            return (
              <div
                key={image.id}
                className={styles.lightboxSlide}
                aria-hidden={!active}
              >
                {loaded.has(imageIndex) && (
                  <img
                    ref={active ? activeImageRef : undefined}
                    src={image.url}
                    alt={image.alt || title}
                    width={image.width}
                    height={image.height}
                    draggable={false}
                    decoding="async"
                    className={`${styles.lightboxImage} ${active && dragging && zoom ? styles.isPanning : ""}`}
                    style={imageStyle}
                  />
                )}
              </div>
            );
          })}
        </div>

        {count > 1 && (
          <>
            <button
              type="button"
              className={`${styles.lightboxButton} ${styles.lightboxPrev}`}
              onClick={() => goTo(index - 1)}
              disabled={index === 0}
              aria-label="Önceki görsel"
            >
              <Icon name="chevron-left" size={24} />
            </button>
            <button
              type="button"
              className={`${styles.lightboxButton} ${styles.lightboxNext}`}
              onClick={() => goTo(index + 1)}
              disabled={index === count - 1}
              aria-label="Sonraki görsel"
            >
              <Icon name="chevron-right" size={24} />
            </button>
          </>
        )}

        <span className={styles.lightboxHint} aria-hidden="true">
          {zoom ? "Sürükleyerek gezinin · kapatmak için dokunun" : "Yakınlaştırmak için dokunun"}
        </span>
      </div>

      {count > 1 && (
        <div className={styles.lightboxThumbs}>
          {images.map((image, imageIndex) => (
            <button
              key={image.id}
              type="button"
              className={imageIndex === index ? styles.isActive : undefined}
              onClick={() => goTo(imageIndex)}
              aria-label={`${imageIndex + 1}. görsel`}
              aria-current={imageIndex === index ? "true" : undefined}
            >
              <img src={image.url} alt="" loading="lazy" decoding="async" draggable={false} />
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body,
  );
}
