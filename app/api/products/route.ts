import { NextResponse } from "next/server";
import { getPublicProducts } from "@/lib/server/publicProducts";

/**
 * Public storefront catalogue. The rows themselves are cached (lib/server/publicProducts) and
 * invalidated via `revalidateTag("public-products")` on every admin product edit, so this route
 * must not be cached at the CDN/browser layer with stale-while-revalidate.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    { products: await getPublicProducts() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
