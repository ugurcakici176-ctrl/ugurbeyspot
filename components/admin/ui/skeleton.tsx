import type { CSSProperties } from "react";

export function Skeleton({
  width = "100%",
  height = 12,
  radius = 6,
  className,
  style,
}: {
  width?: number | string;
  height?: number | string;
  radius?: number | string;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <span
      aria-hidden="true"
      className={["aui-skeleton", className].filter(Boolean).join(" ")}
      style={{ width, height, borderRadius: radius, ...style }}
    />
  );
}

/** Birkaç satırlık metin iskeleti (son satır kısa). */
export function SkeletonText({ lines = 3, gap = 8 }: { lines?: number; gap?: number }) {
  return (
    <span className="aui-skeleton-text" style={{ gap }} aria-hidden="true">
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} width={index === lines - 1 ? "60%" : "100%"} />
      ))}
    </span>
  );
}

/** Liste satırı iskeleti: avatar + iki satır. */
export function SkeletonRows({ rows = 5, avatar = true }: { rows?: number; avatar?: boolean }) {
  return (
    <div className="aui-skeleton-rows" role="status" aria-label="Yükleniyor">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="aui-skeleton-row">
          {avatar && <Skeleton width={40} height={40} radius={10} />}
          <span>
            <Skeleton width={`${70 - (index % 3) * 12}%`} height={12} />
            <Skeleton width={`${40 + (index % 2) * 15}%`} height={10} />
          </span>
        </div>
      ))}
    </div>
  );
}
