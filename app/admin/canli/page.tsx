import type { Metadata } from "next";

import TvRoute from "@/components/admin/tv/tv-route";

export const metadata: Metadata = {
  title: "Canlı ekran",
  robots: { index: false, follow: false },
};

export default function AdminLiveScreenPage() {
  return <TvRoute />;
}
