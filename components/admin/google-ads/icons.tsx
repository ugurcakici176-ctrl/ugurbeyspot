// Admin › Google Ads simgeleri: projede lucide-react yok; aynı adlarla küçük, satır içi SVG simgeleri.
// Varsa components/ui/icon.tsx'teki çizimler kullanılır, diğerleri burada (24×24, 2px çizgi).
import type { ReactNode } from "react";

import Icon from "@/components/ui/icon";

export type IkonProps = { className?: string; "aria-hidden"?: boolean };
export type Ikon = (p: IkonProps) => ReactNode;

function svg(ad: string, cizim: ReactNode): Ikon {
  const Bilesen = ({ className }: IkonProps) => (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {cizim}
    </svg>
  );
  Bilesen.displayName = ad;
  return Bilesen;
}

function ortak(ad: string, isim: string): Ikon {
  const Bilesen = ({ className }: IkonProps) => <Icon name={isim} className={className} />;
  Bilesen.displayName = ad;
  return Bilesen;
}

// components/ui/icon.tsx'ten
export const ArrowUpRight = ortak("ArrowUpRight", "arrow-up-right");
export const ExternalLink = ortak("ExternalLink", "external-link");
export const Eye = ortak("Eye", "eye");
export const LogOut = ortak("LogOut", "log-out");
export const MapPin = ortak("MapPin", "map-pin");
export const Plus = ortak("Plus", "plus");
export const Search = ortak("Search", "search");
export const Sparkles = ortak("Sparkles", "sparkles");
export const Star = ortak("Star", "star");
export const Trash2 = ortak("Trash2", "trash");
export const Save = ortak("Save", "save");
export const Users = ortak("Users", "users");
export const ShieldCheck = ortak("ShieldCheck", "shield-check");
export const BadgePercent = ortak("BadgePercent", "badge-percent");
export const Clock = ortak("Clock", "clock");
export const ChevronDown = ortak("ChevronDown", "chevron-down");
export const X = ortak("X", "x");
export const Link2 = ortak("Link2", "link");
export const Inbox = ortak("Inbox", "inbox");
export const Settings2 = ortak("Settings2", "settings");

// burada çizilenler
export const ArrowDownRight = svg("ArrowDownRight", <path d="M7 7l10 10M17 8v9H8" />);
export const Activity = svg("Activity", <path d="M22 12h-4l-3 9L9 3l-3 9H2" />);
export const AlertTriangle = svg("AlertTriangle", <><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4M12 17h.01" /></>);
export const Ban = svg("Ban", <><circle cx="12" cy="12" r="9" /><path d="m5.6 5.6 12.8 12.8" /></>);
export const CheckCircle2 = svg("CheckCircle2", <><circle cx="12" cy="12" r="9" /><path d="m8.5 12 2.5 2.5 4.5-5" /></>);
export const CircleAlert = svg("CircleAlert", <><circle cx="12" cy="12" r="9" /><path d="M12 8v4M12 16h.01" /></>);
export const Coins = svg("Coins", <><circle cx="8" cy="8" r="6" /><path d="M18.1 10.4A6 6 0 1 1 10.3 18M7 6h1v4M16.7 13.9l.7.7-2.8 2.8" /></>);
export const Copy = svg("Copy", <><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" /></>);
export const FileSearch = svg("FileSearch", <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h5M14 2v6h6M20 8v3" /><circle cx="16" cy="17" r="3" /><path d="m21 22-2.8-2.8" /></>);
export const Flame = svg("Flame", <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3.2.3 1.6 1.4 2.7 2.5 2.7Z" />);
export const Globe = svg("Globe", <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>);
export const Hash = svg("Hash", <path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18" />);
export const Lightbulb = svg("Lightbulb", <><path d="M9 18h6M10 22h4" /><path d="M15 14c.2-1 .7-1.7 1.5-2.5A6 6 0 1 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" /></>);
export const LoaderCircle = svg("LoaderCircle", <path d="M21 12a9 9 0 1 1-6.2-8.6" />);
export const Monitor = svg("Monitor", <><rect x="2" y="3" width="20" height="14" rx="2" /><path d="M8 21h8M12 17v4" /></>);
export const MousePointerClick = svg("MousePointerClick", <path d="m9 9 5 12 1.8-5.2L21 14 9 9ZM7.2 2.2 8 5.1M5.1 8l-2.9-.8M14 4.1 12 6M6 12l-1.9 2" />);
export const Percent = svg("Percent", <><path d="M19 5 5 19" /><circle cx="6.5" cy="6.5" r="2.5" /><circle cx="17.5" cy="17.5" r="2.5" /></>);
export const Radio = svg("Radio", <><circle cx="12" cy="12" r="2" /><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4M19.1 4.9a10 10 0 0 1 0 14.2M4.9 19.1a10 10 0 0 1 0-14.2" /></>);
export const RefreshCw = svg("RefreshCw", <><path d="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5" /></>);
export const Smartphone = svg("Smartphone", <><rect x="5" y="2" width="14" height="20" rx="2" /><path d="M12 18h.01" /></>);
export const Tablet = svg("Tablet", <><rect x="4" y="2" width="16" height="20" rx="2" /><path d="M12 18h.01" /></>);
export const Target = svg("Target", <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>);
export const Timer = svg("Timer", <><path d="M10 2h4M12 14l3-3" /><circle cx="12" cy="14" r="8" /></>);
export const TrendingUp = svg("TrendingUp", <path d="m22 7-8.5 8.5-5-5L2 17M16 7h6v6" />);
export const Unlink = svg("Unlink", <path d="m18.8 13.2 1.7-1.7a5 5 0 0 0-7-7l-1.7 1.7M5.2 10.8l-1.7 1.7a5 5 0 0 0 7 7l1.7-1.7M8 2v3M2 8h3M16 22v-3M22 16h-3" />);
export const UserPlus = svg("UserPlus", <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M19 8v6M22 11h-6" /></>);
export const Wallet = svg("Wallet", <><path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" /><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" /></>);
export const Zap = svg("Zap", <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z" />);
