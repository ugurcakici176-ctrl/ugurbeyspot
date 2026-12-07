import type { Metadata } from "next";
import type {
  ReactNode,
} from "react";

import AdminLayoutClient from "@/components/admin/admin-layout-client";

import "./admin-tokens.css";
import "./admin.css";
import "./admin-ui.css";
import "./auth-final.css";
import "./global-settings-final.css";

export const metadata: Metadata = {
  title: {
    absolute: "Yönetim Paneli · Uğur Bey Spot",
    template: "%s · Uğur Bey Spot Yönetim",
  },
  robots: { index: false, follow: false },
};

export default function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <AdminLayoutClient>
      {children}
    </AdminLayoutClient>
  );
}
