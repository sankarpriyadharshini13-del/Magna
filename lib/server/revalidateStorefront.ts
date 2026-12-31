import { revalidatePath, revalidateTag } from "next/cache";

/** Invalidates the cached product catalogue and every storefront page that displays or counts it. */
export function revalidateStorefrontProducts() {
  revalidateTag("public-products");
  revalidatePath("/");
  revalidatePath("/shop");
  revalidatePath("/distributors");
  revalidatePath("/export");
  revalidatePath("/products/[slug]", "page");
}

/** Invalidates cached storefront settings (page visibility, brochure) and affected pages. */
export function revalidateStorefrontSettings() {
  revalidateTag("public-settings");
  revalidatePath("/");
  revalidatePath("/shop");
  revalidatePath("/distributors");
  revalidatePath("/export");
  revalidatePath("/products/[slug]", "page");
}
