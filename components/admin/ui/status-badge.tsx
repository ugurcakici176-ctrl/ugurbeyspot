import type { ReactNode } from "react";

import { getStatusMeta, type StatusKind, type StatusTone } from "./status";

export function StatusBadge({
  tone = "neutral",
  children,
  dot = true,
  size = "sm",
}: {
  tone?: StatusTone;
  children: ReactNode;
  dot?: boolean;
  size?: "sm" | "md";
}) {
  return (
    <span className={`aui-badge aui-badge--${tone} aui-badge--${size}${dot ? " aui-badge--dot" : ""}`}>
      {children}
    </span>
  );
}

/** <RequestStatusBadge kind="sell" status={item.status} /> */
export function RequestStatusBadge({
  kind,
  status,
  size,
}: {
  kind: StatusKind;
  status: string | undefined | null;
  size?: "sm" | "md";
}) {
  const meta = getStatusMeta(kind, status);
  return (
    <StatusBadge tone={meta.tone} size={size}>
      {meta.label}
    </StatusBadge>
  );
}

export default StatusBadge;
