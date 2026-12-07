"use client";

import { useRef, type KeyboardEvent } from "react";

export interface ChoiceOption<V extends string> {
  value: V;
  label: string;
  count?: number;
  /** Sayı rozetini vurgula (ör. "Yeni 3") */
  highlight?: boolean;
}

function moveFocus(
  event: KeyboardEvent<HTMLElement>,
  container: HTMLElement | null,
  selector: string,
) {
  if (!container) return null;
  const keys = ["ArrowRight", "ArrowLeft", "Home", "End"];
  if (!keys.includes(event.key)) return null;
  const items = Array.from(container.querySelectorAll<HTMLButtonElement>(selector));
  const index = items.indexOf(document.activeElement as HTMLButtonElement);
  let next = index;
  if (event.key === "ArrowRight") next = (index + 1) % items.length;
  if (event.key === "ArrowLeft") next = (index - 1 + items.length) % items.length;
  if (event.key === "Home") next = 0;
  if (event.key === "End") next = items.length - 1;
  event.preventDefault();
  items[next]?.focus();
  return items[next] ?? null;
}

/**
 * Yatay kaydırılabilir filtre çipleri (durum filtresi vb.).
 * Telefonda taşan kısım yana kayar; sayfa yatay kaymaz.
 */
export function FilterChips<V extends string>({
  options,
  value,
  onChange,
  ariaLabel = "Filtre",
}: {
  options: ChoiceOption<V>[];
  value: V;
  onChange: (value: V) => void;
  ariaLabel?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={ref}
      className="aui-chips"
      role="toolbar"
      aria-label={ariaLabel}
      onKeyDown={(event) => moveFocus(event, ref.current, "button")}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            className={`aui-chip${active ? " is-active" : ""}`}
            aria-pressed={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(option.value)}
          >
            {option.label}
            {typeof option.count === "number" && (
              <span className={`aui-chip__count${option.highlight && option.count > 0 ? " is-hot" : ""}`}>
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Segmentli seçici (2–4 seçenek; ör. Liste / Izgara). role=radiogroup */
export function Segmented<V extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = "md",
  stretch = false,
}: {
  options: ChoiceOption<V>[];
  value: V;
  onChange: (value: V) => void;
  ariaLabel: string;
  size?: "sm" | "md";
  stretch?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={ref}
      className={`aui-segmented aui-segmented--${size}${stretch ? " aui-segmented--stretch" : ""}`}
      role="radiogroup"
      aria-label={ariaLabel}
      onKeyDown={(event) => {
        const target = moveFocus(event, ref.current, "button");
        const next = target?.dataset.value as V | undefined;
        if (next) onChange(next);
      }}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            data-value={option.value}
            tabIndex={active ? 0 : -1}
            className={active ? "is-active" : undefined}
            onClick={() => onChange(option.value)}
          >
            {option.label}
            {typeof option.count === "number" && <span>{option.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export default FilterChips;
