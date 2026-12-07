"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import Icon from "@/components/ui/icon";

import { Layer } from "./layer";

export type ToastTone = "success" | "error" | "info";

interface ToastItem {
  id: number;
  tone: ToastTone;
  title: string;
  description?: string;
}

interface ToastApi {
  show: (toast: { tone?: ToastTone; title: string; description?: string; duration?: number }) => number;
  success: (title: string, description?: string) => number;
  error: (title: string, description?: string) => number;
  info: (title: string, description?: string) => number;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

const ICONS: Record<ToastTone, string> = {
  success: "check",
  error: "x",
  info: "bell",
};

/** AdminShell içinde zaten var; sayfalarda yalnızca useToast() kullan. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, number>());

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
    const timer = timers.current.get(id);
    if (timer) window.clearTimeout(timer);
    timers.current.delete(id);
  }, []);

  const show = useCallback<ToastApi["show"]>(
    ({ tone = "info", title, description, duration }) => {
      const id = nextId.current++;
      setItems((current) => [...current.slice(-3), { id, tone, title, description }]);
      const timeout = duration ?? (tone === "error" ? 7000 : 4000);
      timers.current.set(id, window.setTimeout(() => dismiss(id), timeout));
      return id;
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({
      show,
      dismiss,
      success: (title, description) => show({ tone: "success", title, description }),
      error: (title, description) => show({ tone: "error", title, description }),
      info: (title, description) => show({ tone: "info", title, description }),
    }),
    [dismiss, show],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <Layer>
        <div className="aui-toasts" role="region" aria-label="Bildirimler" aria-live="polite">
          {items.map((item) => (
            <div key={item.id} className={`aui-toast aui-toast--${item.tone}`} role={item.tone === "error" ? "alert" : "status"}>
              <span className="aui-toast__icon" aria-hidden="true">
                <Icon name={ICONS[item.tone]} size={14} />
              </span>
              <div>
                <strong>{item.title}</strong>
                {item.description && <p>{item.description}</p>}
              </div>
              <button type="button" aria-label="Bildirimi kapat" onClick={() => dismiss(item.id)}>
                <Icon name="x" size={14} />
              </button>
            </div>
          ))}
        </div>
      </Layer>
    </ToastContext.Provider>
  );
}

const fallback: ToastApi = {
  show: () => 0,
  success: () => 0,
  error: () => 0,
  info: () => 0,
  dismiss: () => {},
};

export function useToast(): ToastApi {
  return useContext(ToastContext) ?? fallback;
}
