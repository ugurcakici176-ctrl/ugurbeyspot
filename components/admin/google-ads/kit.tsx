"use client";
// Admin › Google Ads için küçük arayüz takımı (Kılıç Spot panel kitinin aynı adlı parçalarının sade karşılıkları).
// Stiller google-ads.css'te, hepsi .kga kökü altında.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

import { auth } from "@/lib/firebase";

import { CheckCircle2, CircleAlert, Inbox, LoaderCircle, X, type Ikon } from "./icons";

export const cx = (...a: (string | false | null | undefined | 0)[]) => a.filter(Boolean).join(" ");

// ───────────── istek ─────────────
/** Oturum jetonunu Authorization: Bearer olarak ekleyen fetch */
export async function panelFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = await auth.currentUser?.getIdToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (typeof init.body === "string" && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  return fetch(url, { ...init, headers, cache: "no-store" });
}

/** panelFetch + JSON: `body` verilirse POST; { ok:false, msg } ya da HTTP hatasında Error(msg) fırlatır */
export async function panelCall<T = Record<string, unknown>>(url: string, body?: unknown, init: RequestInit = {}): Promise<T> {
  let r: Response;
  try {
    r = await panelFetch(url, body === undefined ? init : { method: "POST", ...init, body: JSON.stringify(body) });
  } catch {
    throw new Error("İnternet bağlantını kontrol et.");
  }
  const j = (await r.json().catch(() => null)) as (T & { ok?: boolean; msg?: string }) | null;
  if (!r.ok || !j || j.ok === false) throw new Error(j?.msg || `İstek başarısız (${r.status}).`);
  return j;
}

// ───────────── düzen ─────────────
export function PageHead({ title, sub, action }: { title: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <header className="admin-page-heading kga-pagehead">
      <div>
        <span>PAZARLAMA</span>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {action && <div className="admin-page-heading__actions">{action}</div>}
    </header>
  );
}

export type TabItem<T extends string = string> = { id: T; label: ReactNode; count?: number | null };
export function Tabs<T extends string = string>({ items, value, onChange }: { items: TabItem<T>[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="adm-tabs" role="tablist">
      {items.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={t.id === value} className={cx("adm-tab", t.id === value && "is-on")} onClick={() => onChange(t.id)}>
          {t.label}
          {t.count != null && <span className="adm-tab-count">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Empty({ icon: I = Inbox, title, text, children }: { icon?: Ikon; title: ReactNode; text?: ReactNode; children?: ReactNode }) {
  return (
    <div className="adm-empty">
      <span className="adm-empty-ico">
        <I className="adm-ico" />
      </span>
      <p className="adm-empty-title">{title}</p>
      {text && <p className="adm-muted">{text}</p>}
      {children}
    </div>
  );
}

const SKEL = [62, 74, 58, 81, 67, 55, 78, 70, 60, 72];
export function RowSkeleton({ n = 4 }: { n?: number }) {
  return (
    <div className="adm-skel-list" aria-busy="true" aria-label="Yükleniyor">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="adm-skel-row">
          <span className="adm-skel" style={{ width: 36, height: 36, borderRadius: 10 }} />
          <span className="adm-skel-lines">
            <span className="adm-skel" style={{ width: `${SKEL[i % SKEL.length]}%` }} />
            <span className="adm-skel" style={{ width: `${30 + ((i * 7) % 20)}%`, height: 10 }} />
          </span>
        </div>
      ))}
    </div>
  );
}

function Modal({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: ReactNode; children?: ReactNode; footer?: ReactNode }) {
  const id = useId();
  const kapat = useRef(onClose);
  useEffect(() => {
    kapat.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && kapat.current();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [open]);
  if (!open) return null;
  return (
    <div className="adm-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="adm-modal is-sm" role="dialog" aria-modal="true" aria-labelledby={id}>
        <div className="adm-modal-head">
          <h2 id={id} className="adm-h2">
            {title}
          </h2>
          <button type="button" className="adm-iconbtn" aria-label="Kapat" onClick={onClose}>
            <X className="adm-ico" />
          </button>
        </div>
        <div className="adm-modal-body">{children}</div>
        {footer && <div className="adm-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

// ───────────── form ─────────────
export function Field({ label, hint, error, children, group, className }: { label: ReactNode; hint?: ReactNode; error?: ReactNode; children: ReactNode; group?: boolean; className?: string }) {
  const body = (
    <>
      <span className="adm-label">{label}</span>
      {children}
      {error ? <span className="adm-field-err">{error}</span> : hint ? <span className="adm-hint">{hint}</span> : null}
    </>
  );
  return group ? <div className={cx("adm-field", className)}>{body}</div> : <label className={cx("adm-field", className)}>{body}</label>;
}

type Invalid = { invalid?: boolean };
export function Input({ invalid, className, autoComplete = "off", ...p }: InputHTMLAttributes<HTMLInputElement> & Invalid) {
  return <input {...p} autoComplete={autoComplete} aria-invalid={invalid || undefined} className={cx("adm-input", invalid && "is-invalid", className)} />;
}
export function Textarea({ invalid, className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement> & Invalid) {
  return <textarea {...p} aria-invalid={invalid || undefined} className={cx("adm-input adm-textarea", invalid && "is-invalid", className)} />;
}
export function Select({ invalid, className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement> & Invalid) {
  return (
    <select {...p} aria-invalid={invalid || undefined} className={cx("adm-input adm-select", invalid && "is-invalid", className)}>
      {children}
    </select>
  );
}

export function Switch({ checked, onChange, label, disabled, hint }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; disabled?: boolean; hint?: ReactNode }) {
  return (
    <span className={cx("adm-switch-row", disabled && "is-disabled")}>
      <button type="button" role="switch" aria-checked={checked} disabled={disabled} className={cx("adm-switch", checked && "is-on")} onClick={() => onChange(!checked)}>
        <span className="adm-switch-dot" />
      </button>
      {(label || hint) && (
        <span className="adm-switch-txt" onClick={() => !disabled && onChange(!checked)}>
          {label && <span className="adm-switch-label">{label}</span>}
          {hint && <span className="adm-hint">{hint}</span>}
        </span>
      )}
    </span>
  );
}

export function Chips<T extends string | number>({ items, value, onChange }: { items: { id: T; label: ReactNode; count?: number | null }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="adm-chips" role="radiogroup">
      {items.map((c) => (
        <button key={String(c.id)} type="button" role="radio" aria-checked={c.id === value} className={cx("adm-chip", c.id === value && "is-on")} onClick={() => onChange(c.id)}>
          {c.label}
          {c.count != null && <span className="adm-chip-count">{c.count}</span>}
        </button>
      ))}
    </div>
  );
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
  loading?: boolean;
  icon?: Ikon;
};
export function Button({ variant = "secondary", size = "md", loading, icon: I, className, children, disabled, type = "button", ...p }: ButtonProps) {
  return (
    <button {...p} type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={cx("adm-btn", `is-${variant}`, size === "sm" && "is-sm", !children && "is-icon", className)}>
      {loading ? <LoaderCircle className="adm-ico-sm adm-spin" /> : I ? <I className="adm-ico-sm" /> : null}
      {children}
    </button>
  );
}

// ───────────── bildirim + onay ─────────────
type Tone = "ok" | "err";
type ToastFn = (text: string, tone?: Tone) => void;
type ToastItem = { id: number; text: string; tone: Tone };
export type ConfirmOptions = { title: string; text?: string; danger?: boolean; ok?: string; cancel?: string };
type ConfirmFn = (o: ConfirmOptions) => Promise<boolean>;
const ToastCtx = createContext<ToastFn | null>(null);
const ConfirmCtx = createContext<ConfirmFn | null>(null);

export function useToast(): { toast: ToastFn } {
  const t = useContext(ToastCtx);
  return { toast: t ?? ((text) => console.info("[google-ads]", text)) };
}
export function useConfirm(): { confirm: ConfirmFn } {
  const c = useContext(ConfirmCtx);
  return { confirm: c ?? (async (o) => window.confirm(o.text ? `${o.title}\n\n${o.text}` : o.title)) };
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const toast = useCallback<ToastFn>((text, tone = "ok") => {
    const id = ++seq.current;
    setItems((l) => [...l.slice(-3), { id, text, tone }]);
    setTimeout(() => setItems((l) => l.filter((x) => x.id !== id)), tone === "err" ? 6000 : 3200);
  }, []);
  const [ask, setAsk] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const confirm = useCallback<ConfirmFn>((o) => new Promise<boolean>((resolve) => setAsk({ ...o, resolve })), []);
  const answer = (v: boolean) => {
    ask?.resolve(v);
    setAsk(null);
  };
  return (
    <ToastCtx.Provider value={toast}>
      <ConfirmCtx.Provider value={confirm}>
        {children}
        <div className="adm-toasts" role="status" aria-live="polite">
          {items.map((t) => (
            <div key={t.id} className={cx("adm-toast", t.tone === "err" && "is-err")}>
              {t.tone === "err" ? <CircleAlert className="adm-ico" /> : <CheckCircle2 className="adm-ico" />}
              <span>{t.text}</span>
              <button type="button" className="adm-toast-x" aria-label="Kapat" onClick={() => setItems((l) => l.filter((x) => x.id !== t.id))}>
                <X className="adm-ico-sm" />
              </button>
            </div>
          ))}
        </div>
        <Modal
          open={!!ask}
          onClose={() => answer(false)}
          title={ask?.title ?? ""}
          footer={
            <>
              <Button variant="secondary" onClick={() => answer(false)}>
                {ask?.cancel ?? "Vazgeç"}
              </Button>
              <Button variant={ask?.danger ? "danger" : "primary"} onClick={() => answer(true)} autoFocus>
                {ask?.ok ?? (ask?.danger ? "Evet, sil" : "Onayla")}
              </Button>
            </>
          }
        >
          {ask?.text && <p className="adm-muted">{ask.text}</p>}
        </Modal>
      </ConfirmCtx.Provider>
    </ToastCtx.Provider>
  );
}
