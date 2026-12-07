"use client";

import { useRef, type ReactNode } from "react";

import Icon from "@/components/ui/icon";

export interface TabItem<V extends string> {
  value: V;
  label: string;
  icon?: string;
  count?: number;
}

/**
 * Erişilebilir sekmeler (WAI-ARIA tabs, ok tuşlarıyla gezinme).
 *   <Tabs id="ayarlar" items={...} value={tab} onChange={setTab} />
 *   <TabPanel id="ayarlar" value="genel" active={tab}>…</TabPanel>
 */
export function Tabs<V extends string>({
  id,
  items,
  value,
  onChange,
  ariaLabel,
  variant = "line",
}: {
  id: string;
  items: TabItem<V>[];
  value: V;
  onChange: (value: V) => void;
  ariaLabel?: string;
  variant?: "line" | "pill";
}) {
  const ref = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={ref}
      role="tablist"
      aria-label={ariaLabel}
      className={`aui-tabs aui-tabs--${variant}`}
      onKeyDown={(event) => {
        const keys = ["ArrowRight", "ArrowLeft", "Home", "End"];
        if (!keys.includes(event.key)) return;
        event.preventDefault();
        const index = items.findIndex((item) => item.value === value);
        let next = index;
        if (event.key === "ArrowRight") next = (index + 1) % items.length;
        if (event.key === "ArrowLeft") next = (index - 1 + items.length) % items.length;
        if (event.key === "Home") next = 0;
        if (event.key === "End") next = items.length - 1;
        onChange(items[next].value);
        ref.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
      }}
    >
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            id={`${id}-tab-${item.value}`}
            aria-selected={active}
            aria-controls={`${id}-panel-${item.value}`}
            tabIndex={active ? 0 : -1}
            className={active ? "is-active" : undefined}
            onClick={() => onChange(item.value)}
          >
            {item.icon && <Icon name={item.icon} size={16} />}
            <span>{item.label}</span>
            {typeof item.count === "number" && <em>{item.count}</em>}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel<V extends string>({
  id,
  value,
  active,
  children,
}: {
  id: string;
  value: V;
  active: V;
  children: ReactNode;
}) {
  if (value !== active) return null;
  return (
    <div
      role="tabpanel"
      id={`${id}-panel-${value}`}
      aria-labelledby={`${id}-tab-${value}`}
      tabIndex={0}
      className="aui-tabpanel"
    >
      {children}
    </div>
  );
}

export default Tabs;
