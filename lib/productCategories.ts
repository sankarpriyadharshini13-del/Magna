export interface ProductCategoryGroup<T> {
  category: string;
  products: T[];
}

const PRODUCT_CATEGORY_ALIASES: Record<string, string> = {
  "cold-pressed-oils": "COLD PRESSED OILS",
  "cold-pressed oils & natural powders": "COLD PRESSED OILS",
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
  const groups = groupProductsByCategory(products);
  const sparse = groups.filter((group) => group.products.length < 3);
  if (!sparse.length) return groups;

  const combined = (categories: ProductCategoryGroup<T>[]): ProductCategoryGroup<T> => ({
    category: categories.map((group) => group.category).join(" & "),
    products: categories.flatMap((group) => group.products),
  });

  if (sparse.length === 1) {
    const sparseIndex = groups.indexOf(sparse[0]);
    const neighborIndex = sparseIndex > 0 ? sparseIndex - 1 : sparseIndex + 1;
    if (groups[neighborIndex]) {
      const merged = combined([groups[Math.min(sparseIndex, neighborIndex)], groups[Math.max(sparseIndex, neighborIndex)]]);
      return groups.flatMap((group, index) => {
        if (index === Math.min(sparseIndex, neighborIndex)) return [merged];
        if (index === sparseIndex || index === neighborIndex) return [];
        return [group];
      });
    }
    return groups;
  }

  const firstSparseIndex = groups.indexOf(sparse[0]);
  const sparseGroup = combined(sparse);
  return groups.flatMap((group, index) => {
    if (index === firstSparseIndex) return [sparseGroup];
    if (sparse.includes(group)) return [];
    return [group];
  });
}
