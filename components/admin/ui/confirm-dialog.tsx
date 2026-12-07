"use client";

import { useCallback, useId, useRef, useState, type ReactNode } from "react";

import Icon from "@/components/ui/icon";

import { useBodyScrollLock, useEscape, useFocusTrap } from "./hooks";
import { Layer } from "./layer";

export interface ConfirmOptions {
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** danger: kırmızı düğme + uyarı ikonu (silme vb.) */
  tone?: "default" | "danger";
}

export interface ConfirmDialogProps extends ConfirmOptions {
  open: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  /** Onay işlemi sürerken düğmeyi kilitle */
  busy?: boolean;
}

export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Onayla",
  cancelLabel = "Vazgeç",
  tone = "default",
  onConfirm,
  onCancel,
  busy,
}: ConfirmDialogProps) {
  const ref = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  // Tehlikeli işlemde ilk odak "Vazgeç"te: yanlışlıkla Enter silmesin.
  useFocusTrap(ref, open, tone === "danger" ? cancelRef : undefined);
  useBodyScrollLock(open);
  useEscape(open && !busy, onCancel);

  if (!open) return null;

  return (
    <Layer>
      <div className="aui-dialog-root">
        <div className="aui-backdrop" aria-hidden="true" onClick={busy ? undefined : onCancel} />
        <div
          ref={ref}
          className={`aui-dialog aui-dialog--${tone}`}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
        >
          {tone === "danger" && (
            <span className="aui-dialog__icon" aria-hidden="true">
              <Icon name="trash" size={20} />
            </span>
          )}
          <h2 id={titleId}>{title}</h2>
          {description && <div className="aui-dialog__desc">{description}</div>}
          <div className="aui-dialog__actions">
            <button ref={cancelRef} type="button" className="admin-secondary-button" onClick={onCancel} disabled={busy}>
              {cancelLabel}
            </button>
            <button
              type="button"
              className={tone === "danger" ? "admin-danger-button" : "admin-primary-button"}
              onClick={() => void onConfirm()}
              disabled={busy}
            >
              {busy ? "İşleniyor…" : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </Layer>
  );
}

/**
 * Söz (Promise) tabanlı onay: window.confirm yerine.
 *   const { confirm, dialog } = useConfirm();
 *   if (await confirm({ title: "Silinsin mi?", tone: "danger" })) …
 *   return <>{dialog}…</>;
 */
export function useConfirm() {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((value: boolean) => void) | null>(null);

  const confirm = useCallback((next: ConfirmOptions) => {
    resolver.current?.(false);
    setOptions(next);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const close = useCallback((value: boolean) => {
    resolver.current?.(value);
    resolver.current = null;
    setOptions(null);
  }, []);

  const handleCancel = useCallback(() => close(false), [close]);

  const dialog = (
    <ConfirmDialog
      open={options !== null}
      title={options?.title ?? ""}
      description={options?.description}
      confirmLabel={options?.confirmLabel}
      cancelLabel={options?.cancelLabel}
      tone={options?.tone}
      onConfirm={() => close(true)}
      onCancel={handleCancel}
    />
  );

  return { confirm, dialog };
}
