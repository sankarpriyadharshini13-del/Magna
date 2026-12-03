import { NextResponse } from "next/server";
import { getPublicProducts } from "@/lib/server/publicProducts";

/**
 * Public storefront catalogue. The rows themselves are cached (lib/server/publicProducts), so this
 * response is generated once per revalidation window and then served from the CDN instead of being
 * rebuilt on every poll — the storefront can keep itself fresh without slowing anything down.
 */
export const revalidate = 60;

export async function GET() {
  return NextResponse.json(
    { products: await getPublicProducts() },
    { headers: { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300" } },
  );
}
