import type { Metadata } from "next";

import MovingLanding, { movingLandingCopy } from "@/components/moving/moving-landing";
import { pageOpenGraph, pageTwitter } from "@/lib/seo";

const copy = movingLandingCopy({ kind: "hub" });

export const metadata: Metadata = {
  title: { absolute: copy.title },
  description: copy.description,
  keywords: copy.keywords,
  alternates: { canonical: copy.path },
  openGraph: pageOpenGraph({ url: copy.path, title: copy.title, description: copy.description }),
  twitter: pageTwitter({ title: copy.title, description: copy.description }),
};

export default function MovingHubPage() {
  return <MovingLanding variant={{ kind: "hub" }} />;
}
