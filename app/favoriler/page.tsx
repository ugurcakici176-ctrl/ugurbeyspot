import type { Metadata } from "next";

import FavoritesPageClient from "@/components/products/favorites-page-client";

export const metadata: Metadata = {
  title: "Favorilerim",
  description: "Beğendiğiniz ikinci el ürünleri tek listede takip edin.",
  robots: { index: false, follow: false },
};

export default function FavoritesPage() {
  return <FavoritesPageClient />;
}
