"use client";

import Icon from "@/components/ui/icon";
import { useFavorites } from "@/hooks/use-favorites";
import { trackGa4Event } from "@/lib/analytics";
import type { Product } from "@/lib/types";

/**
 * Kalp butonu. variant="floating": ürün kartı görselinin köşesinde;
 * variant="inline": ürün sayfasında yazılı buton.
 */
export default function FavoriteButton({
  product,
  variant = "floating",
}: {
  product: Pick<Product, "id" | "slug" | "title" | "price" | "images">;
  variant?: "floating" | "inline";
}) {
  const { has, toggle } = useFavorites();
  const active = has(product.id);

  function handleClick(event: React.MouseEvent): void {
    // Kart bir bağlantının içinde olabilir: sayfaya gitmesin.
    event.preventDefault();
    event.stopPropagation();

    const image = [...product.images].sort((a, b) => a.sortOrder - b.sortOrder)[0];
    const added = toggle({
      productId: product.id,
      slug: product.slug,
      title: product.title,
      price: product.price,
      image: image?.url,
    });

    trackGa4Event(added ? "add_to_wishlist" : "remove_from_wishlist", {
      item_id: product.id,
      item_name: product.title,
      value: product.price,
      currency: "TRY",
    });
  }

  return (
    <button
      type="button"
      className={`favorite-button favorite-button--${variant}`}
      aria-pressed={active}
      aria-label={active ? "Favorilerden çıkar" : "Favorilere ekle"}
      title={active ? "Favorilerden çıkar" : "Favorilere ekle"}
      onClick={handleClick}
    >
      <Icon name="heart" size={variant === "inline" ? 19 : 18} />
      {variant === "inline" && <span>{active ? "Favorilerde" : "Favorilere ekle"}</span>}
    </button>
  );
}
