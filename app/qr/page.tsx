import type { Metadata, Viewport } from "next";

import QrLanding from "@/components/qr/qr-landing";
import { normalizeQrSource } from "@/lib/qr-links";

export const metadata: Metadata = {
  title: { absolute: "Uğurbey Spot | Bizi değerlendirin" },
  description:
    "Uğurbey Spot'u Google'da değerlendirin, Instagram'da takip edin. Konya ikinci el eşya alım-satım.",
  alternates: { canonical: "/qr" },
  robots: { index: false, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#14130f",
};

export default async function QrPage({
  searchParams,
}: {
  searchParams: Promise<{ k?: string | string[] }>;
}) {
  const { k } = await searchParams;
  const source = normalizeQrSource(Array.isArray(k) ? k[0] : k);

  return <QrLanding source={source} />;
}
