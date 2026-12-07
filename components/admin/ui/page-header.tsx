import Link from "next/link";
import type { ReactNode } from "react";

export interface Breadcrumb {
  label: string;
  href?: string;
}

export interface PageHeaderProps {
  title: ReactNode;
  /** Başlığın üstündeki küçük etiket (ör. "MAĞAZA"). */
  eyebrow?: ReactNode;
  description?: ReactNode;
  /** Sağdaki düğmeler; telefonda başlığın altına tam genişlik iner. */
  actions?: ReactNode;
  breadcrumbs?: Breadcrumb[];
  /** Başlık altında rozet/sayaç satırı. */
  meta?: ReactNode;
  className?: string;
}

/**
 * Sayfa başlığı. Eski .admin-page-heading sınıfını kullanır,
 * yani AdminPageHeading ile aynı görünür.
 */
export default function PageHeader({
  title,
  eyebrow,
  description,
  actions,
  breadcrumbs,
  meta,
  className,
}: PageHeaderProps) {
  return (
    <header className={["admin-page-heading", className].filter(Boolean).join(" ")}>
      <div>
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav className="aui-crumbs" aria-label="Sayfa yolu">
            {breadcrumbs.map((crumb, index) => (
              <span key={`${crumb.label}-${index}`}>
                {crumb.href ? <Link href={crumb.href}>{crumb.label}</Link> : crumb.label}
                {index < breadcrumbs.length - 1 && <i aria-hidden="true">/</i>}
              </span>
            ))}
          </nav>
        )}
        {eyebrow && <span className="admin-page-heading__eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
        {meta && <div className="aui-page-meta">{meta}</div>}
      </div>

      {actions && <div className="admin-page-heading__actions">{actions}</div>}
    </header>
  );
}
