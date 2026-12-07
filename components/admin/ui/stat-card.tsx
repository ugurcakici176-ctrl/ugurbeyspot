import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import Icon from "@/components/ui/icon";

import { Skeleton } from "./skeleton";

export type StatTone = "default" | "gold" | "success" | "info" | "danger" | "ink";

export interface StatCardProps {
  label: string;
  value: ReactNode;
  /** components/ui/icon adı */
  icon?: string;
  /** Değerin altındaki açıklama */
  hint?: ReactNode;
  /** +%12 gibi değişim; pozitif → yeşil, negatif → kırmızı */
  delta?: { value: string; direction: "up" | "down" | "flat"; label?: string };
  tone?: StatTone;
  href?: string;
  loading?: boolean;
  /** Sağ alt köşeye küçük grafik vb. */
  children?: ReactNode;
}

export default function StatCard({
  label,
  value,
  icon,
  hint,
  delta,
  tone = "default",
  href,
  loading,
  children,
}: StatCardProps) {
  const body = (
    <>
      <div className="aui-stat__top">
        <span className="aui-stat__label">{label}</span>
        {icon && (
          <span className="aui-stat__icon" aria-hidden="true">
            <Icon name={icon} size={16} />
          </span>
        )}
      </div>
      {loading ? (
        <Skeleton width="56%" height={30} radius={8} />
      ) : (
        <strong className="aui-stat__value">{value}</strong>
      )}
      <div className="aui-stat__foot">
        {delta && !loading && (
          <span className={`aui-stat__delta aui-stat__delta--${delta.direction}`}>
            {delta.direction === "up" ? "↑" : delta.direction === "down" ? "↓" : "→"} {delta.value}
            {delta.label && <em>{delta.label}</em>}
          </span>
        )}
        {hint && <small>{loading ? <Skeleton width={90} height={10} /> : hint}</small>}
      </div>
      {children}
    </>
  );

  const className = `aui-stat aui-stat--${tone}${href ? " aui-stat--link" : ""}`;

  return href ? (
    <Link href={href} className={className}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

export function StatGrid({ children, columns }: { children: ReactNode; columns?: number }) {
  return (
    <div
      className="aui-stat-grid"
      style={columns ? ({ "--aui-cols": columns } as CSSProperties) : undefined}
    >
      {children}
    </div>
  );
}
