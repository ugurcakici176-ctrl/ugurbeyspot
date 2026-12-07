# Admin UI bileşenleri

Tüm yönetim sayfaları için ortak parçalar. Tek giriş:

```tsx
import { PageHeader, DataTable, FilterChips, Sheet, useToast, useConfirm } from "@/components/admin/ui";
```

Stiller: `app/admin/admin-tokens.css` (değişkenler `--a-*`), `app/admin/admin.css` (eski `admin-*` sınıfları, adları korunarak yeniden çizildi), `app/admin/admin-ui.css` (bu bileşenler, `aui-*`). Hepsi `app/admin/layout.tsx`'te yüklü.

## Kurallar

- Renk, boşluk, yarıçap, gölge için **yalnız token** kullan: `var(--a-ink)`, `var(--a-gold)`, `var(--a-s-4)`, `var(--a-r-md)`, `var(--a-fs-sm)`… Sabit hex ve inline style yazma.
- Telefonda form alanları en az 16px (`--a-fs-input`), dokunma hedefleri en az 44px (`--a-touch`). Eski `admin-*` sınıfları bunu kendisi yapar.
- 375px'te yatay kaydırma olmasın: `document.documentElement.scrollWidth === innerWidth`.
- Portal içerikleri (Sheet, Dialog, Toast) `.a-layer` içine gider; token'lar orada da geçerli. Kendi portalın gerekiyorsa `<Layer>` kullan.
- Efekt içinde senkron `setState`, render içinde `Date.now()`/`Math.random()` yok (React Compiler lint kuralları).
- Bildirimler `useToast()` ile, `alert()` ile değil. Onaylar `useConfirm()` ile, `window.confirm` ile değil.

## Bileşenler

| Bileşen | Ne işe yarar | Önemli prop'lar |
|---|---|---|
| `PageHeader` | Sayfa başlığı | `title`, `eyebrow?`, `description?`, `actions?`, `breadcrumbs?: {label, href?}[]`, `meta?` |
| `StatCard` / `StatGrid` | KPI kartı / ızgarası | `label`, `value`, `icon?`, `hint?`, `delta?: {value, direction: "up"\|"down"\|"flat", label?}`, `tone?: default\|gold\|success\|info\|danger\|ink`, `href?`, `loading?`. `StatGrid columns?` (yoksa otomatik) |
| `DataTable<T>` | Sıralanabilir tablo; telefonda kartlara döner | `columns: {key, header, cell, sortValue?, align?, width?, hideOnMobile?, mobileLabel?, primary?}[]`, `rows`, `getRowId`, `onRowClick?`, `rowActions?`, `toolbar?`, `footer?`, `loading?`, `empty?`, `initialSort?`, `selectedId?`, `caption?`, `bare?` |
| `FilterChips<V>` | Durum filtresi (sayılı) | `options: {value, label, count?, highlight?}[]`, `value`, `onChange`, `ariaLabel?` |
| `Segmented<V>` | 2–4 seçenekli geçiş | aynı `options` + `ariaLabel` (zorunlu), `size?`, `stretch?` |
| `Tabs<V>` / `TabPanel` | Sekmeler (ok tuşlarıyla gezilir) | `id`, `items: {value, label, icon?, count?}[]`, `value`, `onChange`, `variant?: line\|pill`; `TabPanel id value active` |
| `StatusBadge` | Renkli rozet | `tone`, `dot?`, `size?` |
| `RequestStatusBadge` | Durum kodundan rozet | `kind: quote\|sell\|moving\|message\|review\|alert\|product\|entity`, `status` |
| `getStatusMeta(kind, status)` | `{label, tone}` döner | Türkçe etiketler `status.ts`'de tek yerde; `OPEN_STATUSES[kind]` açık sayılan durumlar |
| `EmptyState` | Boş / hata durumu | `title`, `description?`, `icon?`, `action?`, `size?: compact`, `tone?: error` |
| `Skeleton`, `SkeletonText`, `SkeletonRows` | Yükleniyor | `width/height/radius`; `lines`; `rows, avatar` |
| `Sheet` | Masaüstünde sağdan çekmece, telefonda alttan sayfa | `open`, `onClose`, `title`, `description?`, `headerExtra?`, `footer?`, `size?: md\|lg\|xl`. Odak tuzağı, Esc, kaydırma kilidi dahil |
| `ConfirmDialog` / `useConfirm()` | Onay penceresi | `const {confirm, dialog} = useConfirm();` → `{dialog}`'u JSX'e koy, `if (await confirm({title, description?, confirmLabel?, tone: "danger"})) …` |
| `useToast()` | Bildirim | `toast.success(title, desc?)`, `.error`, `.info`, `.show({tone, title, description, duration})`, `.dismiss(id)`. Sağlayıcı `AdminShell`'de |
| `SearchInput` | Arama kutusu (Esc temizler) | `value`, `onChange(string)`, `shortcut?`, `size?` + input prop'ları; `ref` destekler |
| `usePaged(items, pageSize, resetKey)` + `LoadMore` | "Daha fazla göster" | `const paged = usePaged(rows, 20, filtreAnahtari); <LoadMore {...paged} />`; `resetKey` değişince başa döner |
| `Pagination` | Sayfa numaraları | `page`, `pageCount`, `onChange` |
| `Layer`, `useIsClient` | `.a-layer` portalı | |
| Kancalar | `useMediaQuery(q)`, `useIsCompact()` (≤1023px), `useStoredBoolean(key, default)`, `useFocusTrap(ref, active)`, `useBodyScrollLock(active)`, `useEscape(active, fn)`, `cx(...)` | hepsi `useSyncExternalStore` ya da efekt temizliğiyle, SSR güvenli |

## Örnek: talep listesi sayfası

```tsx
const [filter, setFilter] = useState<"all" | "new" | "closed">("all");
const [q, setQ] = useState("");
const [open, setOpen] = useState<Request | null>(null);
const toast = useToast();
const { confirm, dialog } = useConfirm();
const rows = items.filter(/* filtre + arama */);
const paged = usePaged(rows, 20, `${filter}|${q}`);

return (
  <>
    {dialog}
    <PageHeader eyebrow="TALEPLER" title="Satış talepleri" description="…" />
    <DataTable
      caption="Satış talepleri"
      rows={paged.items}
      getRowId={(r) => r.id}
      onRowClick={setOpen}
      selectedId={open?.id}
      loading={loading}
      toolbar={<>
        <SearchInput value={q} onChange={setQ} placeholder="İsim, telefon ara" />
        <FilterChips value={filter} onChange={setFilter} options={[
          { value: "all", label: "Tümü", count: items.length },
          { value: "new", label: "Yeni", count: newCount, highlight: true },
          { value: "closed", label: "Kapalı" },
        ]} />
      </>}
      columns={[
        { key: "name", header: "Müşteri", primary: true, cell: (r) => <strong>{r.name}</strong>, sortValue: (r) => r.name },
        { key: "status", header: "Durum", cell: (r) => <RequestStatusBadge kind="sell" status={r.status} /> },
        { key: "date", header: "Tarih", cell: (r) => formatDate(r.createdAt), sortValue: (r) => r.createdAt },
      ]}
      empty={<EmptyState title="Talep yok" description="Filtreyi değiştirmeyi dene." />}
      footer={<LoadMore {...paged} />}
    />
    <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ""}
      footer={<button className="admin-primary-button" onClick={save}>Kaydet</button>}>
      …detay formu (admin-field, admin-form-grid sınıfları)…
    </Sheet>
  </>
);
```

## Kabuk (shell)

- Menü tanımı: `components/admin/shell/nav.ts` (`ADMIN_NAV_GROUPS`, `ADMIN_NAV_ITEMS`, telefon alt çubuğu `ADMIN_TAB_ITEMS`). Yeni sayfa ekleyince buraya da ekle; ⌘K paleti ve breadcrumb otomatik alır.
- Rozetler: `components/admin/shell/badges.tsx`. `count()` sorguları, 60 sn'de bir ve sayfa değişince yenilenir. Bir talebin durumunu değiştirdikten sonra `useAdminBadges().refresh()` çağır.
- Sabit kaydet çubuğu: `admin-sticky-save` / `control-save-bar` telefonda alt çubuğun üstüne oturur.
