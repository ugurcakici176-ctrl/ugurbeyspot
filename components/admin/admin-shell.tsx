"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import Icon from "@/components/ui/icon";
import { useAdminSession } from "@/hooks/use-admin-session";
import { ADMIN_LOGIN_ROUTE, logoutAdmin } from "@/lib/admin-auth";
import { ADMIN_ROLE_LABELS } from "@/lib/constants";

import { AdminBadgeProvider, sumBadges, useAdminBadges } from "./shell/badges";
import CommandPalette from "./shell/command-palette";
import {
  ADMIN_NAV_GROUPS,
  ADMIN_NAV_ITEMS,
  ADMIN_TAB_ITEMS,
  REQUEST_ROUTES,
  findActiveNavItem,
  getInitials,
  isRouteActive,
} from "./shell/nav";
import { useBodyScrollLock, useEscape, useFocusTrap, useStoredBoolean } from "./ui/hooks";
import { Layer } from "./ui/layer";
import { ToastProvider, useToast } from "./ui/toast";

const COLLAPSE_KEY = "ugurbey-admin-sidebar-collapsed";

export default function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <ToastProvider>
      <AdminBadgeProvider refreshKey={pathname}>
        <ShellFrame pathname={pathname}>{children}</ShellFrame>
      </AdminBadgeProvider>
    </ToastProvider>
  );
}

function formatBadge(value: number | undefined): string | null {
  if (!value) return null;
  return value > 99 ? "99+" : String(value);
}

function ShellFrame({ pathname, children }: { pathname: string; children: ReactNode }) {
  const router = useRouter();
  const toast = useToast();
  const { session } = useAdminSession();
  const { counts } = useAdminBadges();

  const [collapsed, setCollapsed] = useStoredBoolean(COLLAPSE_KEY, false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const activeItem = findActiveNavItem(pathname);
  const subPage =
    activeItem && pathname !== activeItem.href
      ? pathname.endsWith("/yeni")
        ? "Yeni"
        : "Düzenle"
      : null;

  const adminName = session?.admin.displayName || "Yönetici";
  const adminEmail = session?.admin.email || "";
  const adminRole = session ? ADMIN_ROLE_LABELS[session.admin.role] ?? "Yönetici" : "Yönetici";
  const initials = getInitials(adminName);

  // ⌘K / Ctrl+K → komut paleti
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleLogout = useCallback(async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logoutAdmin();
      router.replace(ADMIN_LOGIN_ROUTE);
      router.refresh();
    } catch (error) {
      console.error("Admin logout error:", error);
      toast.error("Çıkış yapılamadı", "Bağlantınızı kontrol edip tekrar deneyin.");
      setLoggingOut(false);
    }
  }, [loggingOut, router, toast]);

  const closePalette = useCallback(() => setPaletteOpen(false), []);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  return (
    <div className="admin-app" data-collapsed={collapsed ? "true" : "false"}>
      {/* ---------- Masaüstü kenar çubuğu ---------- */}
      <aside className="admin-sidebar" aria-label="Yönetim paneli menüsü">
        <div className="admin-brand">
          <Link href="/admin" className="admin-brand__link" aria-label="Genel bakışa dön">
            <span className="admin-brand__mark">UB</span>
            <span className="admin-brand__text">
              <strong>Uğur Bey Spot</strong>
              <small>Yönetim paneli</small>
            </span>
          </Link>
          <button
            type="button"
            className="admin-sidebar__collapse admin-sidebar__collapse--inline"
            aria-label="Kenar çubuğunu daralt"
            title="Daralt"
            onClick={() => setCollapsed(true)}
          >
            <Icon name="panel-left" size={17} />
          </button>
        </div>

        <button
          type="button"
          className="admin-sidebar__search"
          onClick={() => setPaletteOpen(true)}
          aria-label="Ara veya komut çalıştır (⌘K)"
          title="Ara (⌘K)"
        >
          <Icon name="search" size={15} />
          <span>Ara…</span>
          <kbd>⌘K</kbd>
        </button>

        <nav className="admin-nav" aria-label="Yönetim menüsü">
          {ADMIN_NAV_GROUPS.map((group) => {
            const items = ADMIN_NAV_ITEMS.filter((item) => item.group === group.key);
            if (items.length === 0) return null;
            return (
              <div className="admin-nav__group" key={group.key}>
                <span className="admin-nav__label">{group.label}</span>
                <div className="admin-nav__items">
                  {items.map((item) => {
                    const active = !item.external && item === activeItem;
                    const badge = item.badge ? formatBadge(counts[item.badge]) : null;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={active ? "is-active" : undefined}
                        aria-current={active ? "page" : undefined}
                        title={collapsed ? item.label : undefined}
                        target={item.external ? "_blank" : undefined}
                        rel={item.external ? "noopener noreferrer" : undefined}
                      >
                        <span className="admin-nav__icon">
                          <Icon name={item.icon} size={17} />
                        </span>
                        <span className="admin-nav__content">{item.label}</span>
                        {badge && (
                          <span className="admin-nav__badge" aria-label={`${badge} yeni`}>
                            {badge}
                          </span>
                        )}
                        {item.external && (
                          <Icon name="arrow-up-right" size={13} className="admin-nav__external" />
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="admin-sidebar__footer">
          <div className="admin-user">
            <span className="admin-user__avatar" aria-hidden="true">
              {initials}
            </span>
            <div className="admin-user__identity">
              <strong>{adminName}</strong>
              <small>{adminEmail || adminRole}</small>
            </div>
          </div>
          {collapsed ? (
            <button
              type="button"
              className="admin-sidebar__collapse"
              aria-label="Kenar çubuğunu genişlet"
              title="Genişlet"
              onClick={() => setCollapsed(false)}
            >
              <Icon name="chevron-right" size={17} />
            </button>
          ) : (
            <button
              type="button"
              className="admin-logout"
              disabled={loggingOut}
              aria-label="Güvenli çıkış"
              title="Güvenli çıkış"
              onClick={() => void handleLogout()}
            >
              <Icon name="log-out" size={17} />
            </button>
          )}
        </div>
      </aside>

      {/* ---------- Ana alan ---------- */}
      <div className="admin-main">
        <header className="admin-topbar">
          <span className="admin-topbar__mobile-brand" aria-hidden="true">
            UB
          </span>
          <nav className="admin-topbar__crumbs" aria-label="Konum">
            <Link href="/admin">Panel</Link>
            {activeItem && activeItem.href !== "/admin" && (
              <>
                <span className="admin-topbar__sep" aria-hidden="true">/</span>
                {subPage ? (
                  <>
                    <Link href={activeItem.href}>{activeItem.label}</Link>
                    <span className="admin-topbar__sep" aria-hidden="true">/</span>
                    <strong aria-current="page">
                      <span className="admin-topbar__mobile-parent">{activeItem.label} · </span>
                      {subPage}
                    </strong>
                  </>
                ) : (
                  <strong aria-current="page">{activeItem.label}</strong>
                )}
              </>
            )}
            {(!activeItem || activeItem.href === "/admin") && (
              <>
                <span className="admin-topbar__sep" aria-hidden="true">/</span>
                <strong aria-current="page">{activeItem?.label ?? "Yönetim"}</strong>
              </>
            )}
          </nav>

          <div className="admin-topbar__actions">
            <button type="button" className="admin-topbar__search" onClick={() => setPaletteOpen(true)}>
              <Icon name="search" size={15} />
              <span>Sayfa ya da işlem ara</span>
              <kbd className="admin-kbd">⌘K</kbd>
            </button>
            <button
              type="button"
              className="admin-topbar__icon admin-topbar__icon--search"
              aria-label="Ara"
              onClick={() => setPaletteOpen(true)}
            >
              <Icon name="search" size={19} />
            </button>
            <a href="/" target="_blank" rel="noopener noreferrer" className="admin-view-site" aria-label="Siteyi yeni sekmede aç">
              <Icon name="external-link" size={16} />
              <span className="admin-view-site__label">Siteyi aç</span>
            </a>
            <UserMenu
              name={adminName}
              email={adminEmail}
              role={adminRole}
              initials={initials}
              loggingOut={loggingOut}
              onLogout={() => void handleLogout()}
              onOpenPalette={() => setPaletteOpen(true)}
            />
          </div>
        </header>

        <main className="admin-content" id="admin-main">
          <div className="admin-content__page" key={pathname}>
            {children}
          </div>
        </main>

        <footer className="admin-footer">
          <span>Uğur Bey Spot · Yönetim paneli</span>
          <span>
            <kbd className="aui-kbd">⌘K</kbd> ile hızlı gezinme
          </span>
        </footer>
      </div>

      {/* ---------- Telefon: alt sekme çubuğu ---------- */}
      <nav className="admin-tabbar" aria-label="Hızlı gezinme">
        {ADMIN_TAB_ITEMS.map((tab) => {
          const active =
            isRouteActive(pathname, tab.href) ||
            (tab.label === "Talepler" && REQUEST_ROUTES.some((route) => isRouteActive(pathname, route)));
          const badge = formatBadge(sumBadges(counts, tab.badges));
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`admin-tabbar__item${active ? " is-active" : ""}`}
              aria-current={active ? "page" : undefined}
            >
              <span className="admin-tabbar__icon">
                <Icon name={tab.icon} size={20} />
                {badge && <span className="admin-tabbar__badge">{badge}</span>}
              </span>
              <span>{tab.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          className={`admin-tabbar__item${menuOpen ? " is-active" : ""}`}
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(true)}
        >
          <span className="admin-tabbar__icon">
            <Icon name="menu" size={20} />
            {formatBadge(sumBadges(counts, ["reviews"])) && <span className="admin-tabbar__badge">{formatBadge(sumBadges(counts, ["reviews"]))}</span>}
          </span>
          <span>Menü</span>
        </button>
      </nav>

      <MobileMenu
        open={menuOpen}
        onClose={closeMenu}
        pathname={pathname}
        counts={counts}
        name={adminName}
        email={adminEmail}
        initials={initials}
        loggingOut={loggingOut}
        onLogout={() => void handleLogout()}
        onSearch={() => {
          setMenuOpen(false);
          setPaletteOpen(true);
        }}
      />

      <CommandPalette open={paletteOpen} onClose={closePalette} onLogout={() => void handleLogout()} />
    </div>
  );
}

/* ---------------------------------------------------------
   Kullanıcı menüsü (üst çubuk)
--------------------------------------------------------- */
function UserMenu({
  name,
  email,
  role,
  initials,
  loggingOut,
  onLogout,
  onOpenPalette,
}: {
  name: string;
  email: string;
  role: string;
  initials: string;
  loggingOut: boolean;
  onLogout: () => void;
  onOpenPalette: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="admin-usermenu" ref={ref}>
      <button
        type="button"
        className="admin-usermenu__trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Hesap menüsü: ${name}`}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="admin-usermenu__avatar">{initials}</span>
      </button>
      {open && (
        <div className="admin-usermenu__panel" role="menu">
          <div className="admin-usermenu__head">
            <strong>{name}</strong>
            <small>{email || role}</small>
          </div>
          <button
            type="button"
            role="menuitem"
            className="admin-usermenu__item"
            onClick={() => {
              setOpen(false);
              onOpenPalette();
            }}
          >
            <Icon name="search" size={16} /> Hızlı arama
          </button>
          <a role="menuitem" className="admin-usermenu__item" href="/" target="_blank" rel="noopener noreferrer">
            <Icon name="external-link" size={16} /> Siteyi aç
          </a>
          <Link role="menuitem" className="admin-usermenu__item" href="/admin/ayarlar" onClick={() => setOpen(false)}>
            <Icon name="settings" size={16} /> Site ayarları
          </Link>
          <button
            type="button"
            role="menuitem"
            className="admin-usermenu__item admin-usermenu__item--danger"
            disabled={loggingOut}
            onClick={onLogout}
          >
            <Icon name="log-out" size={16} /> {loggingOut ? "Çıkış yapılıyor…" : "Güvenli çıkış"}
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------
   Telefon: tam ekran menü (tüm gezinme)
--------------------------------------------------------- */
function MobileMenu({
  open,
  onClose,
  pathname,
  counts,
  name,
  email,
  initials,
  loggingOut,
  onLogout,
  onSearch,
}: {
  open: boolean;
  onClose: () => void;
  pathname: string;
  counts: ReturnType<typeof useAdminBadges>["counts"];
  name: string;
  email: string;
  initials: string;
  loggingOut: boolean;
  onLogout: () => void;
  onSearch: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, open);
  useBodyScrollLock(open);
  useEscape(open, onClose);

  if (!open) return null;

  const activeItem = findActiveNavItem(pathname);

  return (
    <Layer>
      <div ref={ref} className="amenu" role="dialog" aria-modal="true" aria-label="Menü" tabIndex={-1}>
        <div className="amenu__head">
          <div className="amenu__user">
            <span className="admin-usermenu__avatar" aria-hidden="true">
              {initials}
            </span>
            <div>
              <strong>{name}</strong>
              <small>{email}</small>
            </div>
          </div>
          <button type="button" className="admin-icon-button" aria-label="Menüyü kapat" onClick={onClose}>
            <Icon name="x" size={18} />
          </button>
        </div>

        <div className="amenu__body">
          <button type="button" className="amenu__search" onClick={onSearch}>
            <Icon name="search" size={17} /> Sayfa ya da işlem ara
          </button>

          {ADMIN_NAV_GROUPS.map((group) => {
            const items = ADMIN_NAV_ITEMS.filter((item) => item.group === group.key);
            if (items.length === 0) return null;
            return (
              <section className="amenu__group" key={group.key}>
                <span className="amenu__label">{group.label}</span>
                <div className="amenu__items">
                  {items.map((item) => {
                    const active = item === activeItem;
                    const badge = item.badge ? formatBadge(counts[item.badge]) : null;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={active ? "is-active" : undefined}
                        aria-current={active ? "page" : undefined}
                        target={item.external ? "_blank" : undefined}
                        rel={item.external ? "noopener noreferrer" : undefined}
                        onClick={onClose}
                      >
                        <span className="amenu__icon">
                          <Icon name={item.icon} size={17} />
                        </span>
                        <span>
                          {item.label}
                          <small>{item.description}</small>
                        </span>
                        {badge && <span className="admin-nav__badge">{badge}</span>}
                        <Icon
                          name={item.external ? "arrow-up-right" : "chevron-right"}
                          size={16}
                          className="amenu__chev"
                        />
                      </Link>
                    );
                  })}
                </div>
              </section>
            );
          })}

          <button type="button" className="amenu__logout" disabled={loggingOut} onClick={onLogout}>
            <Icon name="log-out" size={18} /> {loggingOut ? "Çıkış yapılıyor…" : "Güvenli çıkış"}
          </button>
        </div>
      </div>
    </Layer>
  );
}
