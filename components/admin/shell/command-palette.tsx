"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import Icon from "@/components/ui/icon";
import { ROUTES } from "@/lib/constants";

import { useBodyScrollLock, useEscape, useFocusTrap } from "../ui/hooks";
import { Layer } from "../ui/layer";

import { ADMIN_NAV_GROUPS, ADMIN_NAV_ITEMS } from "./nav";

interface Command {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: string;
  keywords?: string;
  run: () => void;
}

function normalize(value: string): string {
  return value
    .toLocaleLowerCase("tr-TR")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ı/g, "i");
}

export default function CommandPalette({
  open,
  onClose,
  onLogout,
}: {
  open: boolean;
  onClose: () => void;
  onLogout: () => void;
}) {
  if (!open) return null;
  return <PaletteDialog onClose={onClose} onLogout={onLogout} />;
}

function PaletteDialog({ onClose, onLogout }: { onClose: () => void; onLogout: () => void }) {
  const router = useRouter();
  const [term, setTerm] = useState("");
  const [cursor, setCursor] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useFocusTrap(panelRef, true, inputRef);
  useBodyScrollLock(true);
  useEscape(true, onClose);

  const commands = useMemo<Command[]>(() => {
    const go = (href: string) => () => {
      onClose();
      router.push(href);
    };
    const openTab = (href: string) => () => {
      onClose();
      window.open(href, "_blank", "noopener,noreferrer");
    };

    const actions: Command[] = [
      { id: "new-product", group: "Hızlı işlemler", label: "Yeni ürün ekle", icon: "plus", keywords: "ürün ekle oluştur", run: go(ROUTES.adminNewProduct) },
      { id: "open-site", group: "Hızlı işlemler", label: "Siteyi yeni sekmede aç", icon: "external-link", keywords: "site önizle", run: openTab("/") },
      { id: "tv", group: "Hızlı işlemler", label: "Canlı ekranı aç (TV)", icon: "tv", keywords: "canlı ekran tv pano tam ekran", run: go("/admin/canli") },
      { id: "qr", group: "Hızlı işlemler", label: "QR afişini aç", icon: "star", keywords: "qr afiş yorum", run: openTab("/qr/afis") },
      { id: "logout", group: "Hızlı işlemler", label: "Güvenli çıkış", icon: "log-out", keywords: "çıkış logout", run: () => { onClose(); onLogout(); } },
    ];

    const pages: Command[] = ADMIN_NAV_GROUPS.flatMap((group) =>
      ADMIN_NAV_ITEMS.filter((item) => item.group === group.key && !item.external).map((item) => ({
        id: item.href,
        group: "Sayfalar",
        label: item.label,
        hint: item.description,
        icon: item.icon,
        keywords: `${item.keywords ?? ""} ${item.description}`,
        run: go(item.href),
      })),
    );

    return [...actions, ...pages];
  }, [onClose, onLogout, router]);

  const results = useMemo(() => {
    const needle = normalize(term.trim());
    if (!needle) return commands;
    return commands.filter((command) =>
      normalize(`${command.label} ${command.keywords ?? ""}`).includes(needle),
    );
  }, [commands, term]);

  const active = Math.min(cursor, Math.max(0, results.length - 1));

  function scrollIntoView(index: number) {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${index}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }

  return (
    <Layer>
      <div className="aui-dialog-root">
        <div className="aui-backdrop" aria-hidden="true" onClick={onClose} />
        <div ref={panelRef} className="acmd" role="dialog" aria-modal="true" aria-label="Komut paleti">
          <div className="acmd__input">
            <Icon name="search" size={18} />
            <input
              ref={inputRef}
              value={term}
              placeholder="Sayfa ya da işlem ara…"
              role="combobox"
              aria-expanded="true"
              aria-controls="acmd-list"
              aria-activedescendant={results[active] ? `acmd-${results[active].id}` : undefined}
              onChange={(event) => {
                setTerm(event.target.value);
                setCursor(0);
              }}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  const next = results.length ? (active + 1) % results.length : 0;
                  setCursor(next);
                  scrollIntoView(next);
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  const next = results.length ? (active - 1 + results.length) % results.length : 0;
                  setCursor(next);
                  scrollIntoView(next);
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  results[active]?.run();
                }
              }}
            />
            <kbd className="aui-kbd">Esc</kbd>
          </div>

          <div ref={listRef} className="acmd__list" id="acmd-list" role="listbox" aria-label="Sonuçlar">
            {results.length === 0 && <p className="acmd__empty">“{term}” için sonuç yok.</p>}
            {results.map((command, index) => {
              const header =
                index === 0 || results[index - 1].group !== command.group ? command.group : null;
              return (
                <div key={command.id}>
                  {header && <div className="acmd__group">{header.toLocaleUpperCase("tr-TR")}</div>}
                  <button
                    type="button"
                    id={`acmd-${command.id}`}
                    data-index={index}
                    role="option"
                    aria-selected={index === active}
                    className="acmd__item"
                    tabIndex={-1}
                    onMouseMove={() => {
                      if (index !== active) setCursor(index);
                    }}
                    onClick={() => command.run()}
                  >
                    <span className="acmd__item-icon">
                      <Icon name={command.icon} size={15} />
                    </span>
                    <span className="acmd__item-text">
                      <strong>{command.label}</strong>
                      {command.hint && <small>{command.hint}</small>}
                    </span>
                    {index === active && <Icon name="arrow-right" size={14} />}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="acmd__foot">
            <span><kbd className="aui-kbd">↑</kbd><kbd className="aui-kbd">↓</kbd> gezin</span>
            <span><kbd className="aui-kbd">↵</kbd> aç</span>
            <span><kbd className="aui-kbd">Esc</kbd> kapat</span>
          </div>
        </div>
      </div>
    </Layer>
  );
}
