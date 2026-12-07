import type { ReactNode } from "react";

import PageHeader, { type Breadcrumb } from "@/components/admin/ui/page-header";

/**
 * Geri uyum sarmalayıcısı. Yeni kodda doğrudan
 * `PageHeader` (components/admin/ui) kullan.
 */
export default function AdminPageHeading({
  eyebrow,
  title,
  description,
  actions,
  breadcrumbs,
  meta,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  breadcrumbs?: Breadcrumb[];
  meta?: ReactNode;
}) {
  return (
    <PageHeader
      eyebrow={eyebrow}
      title={title}
      description={description}
      actions={actions}
      breadcrumbs={breadcrumbs}
      meta={meta}
    />
  );
}
