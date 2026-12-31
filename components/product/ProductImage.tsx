import Image from "next/image";
import type { Product } from "@/types";
import { LeafIcon } from "@/components/ui/Icons";

export default function ProductImage({
  product,
  sizes,
  priority = false,
  fit = "cover",
}: {
  product: Product;
  sizes: string;
  priority?: boolean;
  /** "contain" shows the whole photo without cropping (used by the product-page slider). */
  fit?: "cover" | "contain";
}) {
  if (!product.image) {
    return (
      <div role="img" aria-label={`${product.name}, photo coming soon`} className="grid h-full w-full place-items-center bg-gradient-to-br from-sand to-husk/50 p-6 text-center">
        <div>
          <LeafIcon className="mx-auto text-leaf/60" width={30} height={30} />
          <p className="type-card-title mt-3 text-forest">{product.name}</p>
          <p className="mt-1 text-xs uppercase tracking-[0.18em] text-ink/50">Product photo coming soon</p>
        </div>
      </div>
    );
  }
  return (
    <Image
      src={product.image}
      alt={product.imageAlt}
      fill
      sizes={sizes}
      quality={80}
      priority={priority}
      className={`${fit === "contain" ? "object-contain" : "object-cover"} transition-transform duration-700 ${fit === "cover" ? "group-hover:scale-[1.03]" : ""}`}
    />
  );
}
