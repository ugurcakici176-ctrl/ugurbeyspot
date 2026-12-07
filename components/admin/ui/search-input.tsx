"use client";

import { forwardRef, type InputHTMLAttributes } from "react";

import Icon from "@/components/ui/icon";

export interface SearchInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "size"> {
  value: string;
  onChange: (value: string) => void;
  /** Sağda gösterilecek kısayol ipucu, ör. "/" */
  shortcut?: string;
  size?: "sm" | "md";
}

/** Arama kutusu: büyüteç ikonu, temizle (×) düğmesi, Escape ile temizler. */
const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput(
  { value, onChange, placeholder = "Ara…", shortcut, size = "md", className, onKeyDown, ...rest },
  ref,
) {
  return (
    <label className={["aui-search", `aui-search--${size}`, className].filter(Boolean).join(" ")}>
      <Icon name="search" size={16} aria-hidden="true" />
      <input
        ref={ref}
        type="search"
        value={value}
        placeholder={placeholder}
        aria-label={rest["aria-label"] ?? placeholder}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && value) {
            event.stopPropagation();
            onChange("");
          }
          onKeyDown?.(event);
        }}
        {...rest}
      />
      {value ? (
        <button type="button" className="aui-search__clear" aria-label="Aramayı temizle" onClick={() => onChange("")}>
          <Icon name="x" size={14} />
        </button>
      ) : (
        shortcut && <kbd className="aui-kbd">{shortcut}</kbd>
      )}
    </label>
  );
});

export default SearchInput;
