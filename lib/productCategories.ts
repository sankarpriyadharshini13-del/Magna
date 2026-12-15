export interface ProductCategoryGroup<T> {
  category: string;
  products: T[];
}

const PRODUCT_CATEGORY_ALIASES: Record<string, string> = {
  "cold-pressed-oils": "COLD-PRESSED OILS & NATURAL POWDERS",
  "cold pressed oils": "COLD-PRESSED OILS & NATURAL POWDERS",
  "cold-pressed oils & natural powders": "COLD-PRESSED OILS & NATURAL POWDERS",
  "natural powders": "COLD-PRESSED OILS & NATURAL POWDERS",
  spices: "SPICES, SEEDS & PULSES",
  malt: "MAKKANA & NATURAL HEALTH MALTS",
};

export function normalizeProductCategory(category: string) {
  const trimmed = category.trim();
  const key = trimmed.toLocaleLowerCase().replace(/\s*-\s*/g, "-");
  return PRODUCT_CATEGORY_ALIASES[key] ?? trimmed;
}

/** Groups by the admin-entered category while keeping product and category order stable. */
export function groupProductsByCategory<T extends { category?: string | null }>(products: T[]): ProductCategoryGroup<T>[] {
  const groups = new Map<string, ProductCategoryGroup<T>>();
  for (const product of products) {
    const category = normalizeProductCategory(product.category?.trim() || "Uncategorized");
    const key = category.toLocaleLowerCase();
    const group = groups.get(key);
    if (group) group.products.push(product);
    else groups.set(key, { category, products: [product] });
  }
  return Array.from(groups.values());
}

export function groupProductsForBrochure<T extends { category?: string | null }>(products: T[]): ProductCategoryGroup<T>[] {
  return groupProductsByCategory(products);
}
