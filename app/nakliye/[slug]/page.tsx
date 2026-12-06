import type { Metadata } from "next";
import { notFound } from "next/navigation";

import MovingLanding, {
  movingLandingCopy,
  type MovingLandingVariant,
} from "@/components/moving/moving-landing";
import { KONYA_DISTRICTS, MOVING_SERVICES } from "@/lib/moving-data";
import { pageOpenGraph, pageTwitter } from "@/lib/seo";

const DISTRICT_SUFFIX = "-evden-eve-nakliyat";

function resolve(slug: string): MovingLandingVariant | null {
  const service = MOVING_SERVICES.find((item) => item.slug === slug);
  if (service) return { kind: "service", service };

  if (slug.endsWith(DISTRICT_SUFFIX)) {
    const district = KONYA_DISTRICTS.find((item) => `${item.slug}${DISTRICT_SUFFIX}` === slug);
    if (district) return { kind: "district", district };
  }
  return null;
}

export const dynamicParams = false;

export function generateStaticParams() {
  return [
    ...MOVING_SERVICES.map((item) => ({ slug: item.slug })),
    ...KONYA_DISTRICTS.map((item) => ({ slug: `${item.slug}${DISTRICT_SUFFIX}` })),
  ];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const variant = resolve(slug);
  if (!variant) return {};
  const copy = movingLandingCopy(variant);

  return {
    title: { absolute: copy.title },
    description: copy.description,
    keywords: copy.keywords,
    alternates: { canonical: copy.path },
    openGraph: pageOpenGraph({ url: copy.path, title: copy.title, description: copy.description }),
    twitter: pageTwitter({ title: copy.title, description: copy.description }),
  };
}

export default async function MovingDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const variant = resolve(slug);
  if (!variant) notFound();

  return <MovingLanding variant={variant} />;
}
