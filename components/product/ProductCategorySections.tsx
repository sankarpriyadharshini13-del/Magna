import ProductCard from "@/components/product/ProductCard";
import { groupProductsByCategory } from "@/lib/productCategories";
import type { Product, ProductPage } from "@/types";

export default function ProductCategorySections({
  products,
  page,
}: {
  products: Product[];
  page: ProductPage;
}) {
  let index = 0;
  return (
    <div className="mt-10 space-y-12">
      {groupProductsByCategory(products).map(({ category, products: categoryProducts }) => (
        <section key={category} aria-label={category}>
          <h2 className="mb-5 border-b border-forest/15 pb-3 font-display text-2xl font-semibold text-forest sm:text-3xl">
            {category}
          </h2>
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {categoryProducts.map((product) => {
              const priority = index < 4;
              index += 1;
              return (
                <li key={product.id}>
                  <ProductCard product={product} priority={priority} enquiryOnly={page !== "ecommerce"} page={page} />
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
