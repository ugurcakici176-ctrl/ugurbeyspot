import type { Metadata } from "next";
import QRCode from "qrcode";

import QrPoster, { type PosterFormat } from "@/components/qr/qr-poster";
import { buildQrTargetUrl, normalizeQrSource } from "@/lib/qr-links";

export const metadata: Metadata = {
  title: { absolute: "QR afişi | Uğurbey Spot" },
  robots: { index: false, follow: false },
};

const FORMATS: PosterFormat[] = ["a5", "masa", "sticker"];

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function QrPosterPage({
  searchParams,
}: {
  searchParams: Promise<{ k?: string | string[]; f?: string | string[] }>;
}) {
  const params = await searchParams;
  const source = normalizeQrSource(first(params.k)) || "kasa";
  const rawFormat = first(params.f) as PosterFormat | undefined;
  const format: PosterFormat = rawFormat && FORMATS.includes(rawFormat) ? rawFormat : "a5";
  const target = buildQrTargetUrl(source);

  // H düzeyi hata düzeltme: ortadaki logo kodun ~%30'unu kapatsa da okunur.
  const svg = await QRCode.toString(target, {
    type: "svg",
    errorCorrectionLevel: "H",
    margin: 0,
    color: { dark: "#181817", light: "#ffffff" },
  });

  return <QrPoster svg={svg} target={target} source={source} format={format} />;
}
