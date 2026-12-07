import type { ReactNode } from "react";

import Icon from "@/components/ui/icon";

export interface EmptyStateProps {
  title: string;
  description?: ReactNode;
  icon?: string;
  /** Düğme(ler) */
  action?: ReactNode;
  /** compact: panel içi küçük sürüm */
  size?: "default" | "compact";
  tone?: "default" | "error";
}

export default function EmptyState({
  title,
  description,
  icon = "inbox",
  action,
  size = "default",
  tone = "default",
}: EmptyStateProps) {
  return (
    <div
      className={`aui-empty aui-empty--${size} aui-empty--${tone}`}
      role={tone === "error" ? "alert" : undefined}
    >
      <span className="aui-empty__icon" aria-hidden="true">
        <Icon name={icon} size={size === "compact" ? 18 : 22} />
      </span>
      <strong>{title}</strong>
      {description && <p>{description}</p>}
      {action && <div className="aui-empty__action">{action}</div>}
    </div>
  );
}
