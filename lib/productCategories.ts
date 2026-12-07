export interface ProductCategoryGroup<T> {
  category: string;
  products: T[];
}

/** Groups by the admin-entered category while keeping product and category order stable. */
export function groupProductsByCategory<T extends { category?: string | null }>(products: T[]): ProductCategoryGroup<T>[] {
  const groups = new Map<string, ProductCategoryGroup<T>>();
  for (const product of products) {
    const category = product.category?.trim() || "Uncategorized";
    const key = category.toLocaleLowerCase();
    const group = groups.get(key);
    if (group) group.products.push(product);
    else groups.set(key, { category, products: [product] });
  }
  return Array.from(groups.values());
}
