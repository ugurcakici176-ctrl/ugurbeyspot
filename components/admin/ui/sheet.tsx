"use client";

import { useId, useRef, type ReactNode } from "react";

import Icon from "@/components/ui/icon";

import { useBodyScrollLock, useEscape, useFocusTrap } from "./hooks";
import { Layer } from "./layer";

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  /** Başlık yanında rozet vb. */
  headerExtra?: ReactNode;
  children: ReactNode;
  /** Alt sabit düğme alanı */
  footer?: ReactNode;
  size?: "md" | "lg" | "xl";
}

/**
 * Kayıt detayı paneli: masaüstünde sağdan açılan çekmece,
 * telefonda alttan açılan sayfa (bottom sheet). Odak içeride kalır,
 * Escape / arka plana tıklama kapatır, sayfa kaydırması kilitlenir.
 */
export default function Sheet({
  open,
  onClose,
  title,
  description,
  headerExtra,
  children,
  footer,
  size = "md",
}: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();

  useFocusTrap(panelRef, open);
  useBodyScrollLock(open);
  useEscape(open, onClose);

  if (!open) return null;

  return (
    <Layer>
      <div className="aui-sheet-root">
        <div className="aui-backdrop" aria-hidden="true" onClick={onClose} />
        <div
          ref={panelRef}
          className={`aui-sheet aui-sheet--${size}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={description ? descId : undefined}
          tabIndex={-1}
        >
          <span className="aui-sheet__grip" aria-hidden="true" />
          <header className="aui-sheet__header">
            <div>
              <h2 id={titleId}>{title}</h2>
              {description && <p id={descId}>{description}</p>}
            </div>
            {headerExtra}
            <button type="button" className="admin-icon-button" aria-label="Kapat" onClick={onClose}>
              <Icon name="x" size={18} />
            </button>
          </header>
          <div className="aui-sheet__body">{children}</div>
          {footer && <footer className="aui-sheet__footer">{footer}</footer>}
        </div>
      </div>
    </Layer>
  );
}
