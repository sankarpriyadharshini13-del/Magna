import { HttpError, dbError, handle, json, readJson } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/guard";
import { revalidateStorefrontProducts } from "@/lib/server/revalidateStorefront";
import { channelsOf, mapProduct, offerItemsOf, parseProduct, skuFor, slugify } from "@/lib/server/model";
import { PRODUCT_COLORS } from "@/lib/admin/defaults";
import { cleanPackSizes, packHasContent } from "@/lib/pack";
import { availablePackStock } from "@/lib/stock";
import type { ProductOfferItem, ProductPage } from "@/types";

export const dynamic = "force-dynamic";

interface OfferStockChange {
  id: string;
  name: string;
  originalStock: number;
  nextStock: number;
  originalPackStock: unknown;
  nextPackStock: Record<string, number>;
  hasPackStock: boolean;
  originalVisibility: Record<string, unknown> | null;
  nextVisibility: Record<string, boolean> | null;
}

function offerStockChanges(
  sources: Record<string, unknown>[],
  previousItems: ProductOfferItem[],
  nextItems: ProductOfferItem[],
  ensureVisibleOn: ProductPage[] | null,
): { changes: OfferStockChange[]; resolvedItems: ProductOfferItem[] } {
  const reserved = (item: ProductOfferItem) => item.stockMode === "full" || item.stockMode === "custom";
  const resolvedItems = nextItems.map((item) => {
    if (item.stockMode !== "full") return item;
    const source = sources.find((candidate) => candidate.id === item.productId);
    if (!source) throw new HttpError(400, "A combo product no longer exists.");
    if (typeof source.stock !== "number" || !Number.isSafeInteger(source.stock)) {
      throw new HttpError(409, `Stock for ${String(source.name)} isn't a whole number. Fix it in Products & Stock before reserving units.`);
    }
    const previous = previousItems.find((candidate) => candidate.productId === item.productId && reserved(candidate));
    const sourcePackStock =
      source.pack_stock && typeof source.pack_stock === "object" && !Array.isArray(source.pack_stock)
        ? { ...(source.pack_stock as Record<string, number>) }
        : {};
    const restoredStock = source.stock + (previous?.quantity ?? 0);
    if (previous && Object.keys(sourcePackStock).length) {
      sourcePackStock[previous.packSize] = (sourcePackStock[previous.packSize] ?? 0) + previous.quantity;
    }
    const packSizes = cleanPackSizes(
      Array.isArray(source.pack_sizes) ? source.pack_sizes.filter((size): size is string => typeof size === "string") : null,
      typeof source.pack_size === "string" ? source.pack_size : "",
    );
    const fullQuantity = availablePackStock({
      stock: restoredStock,
      packStock: sourcePackStock,
      packSizes,
    }, item.packSize) ?? 0;
    if (fullQuantity < 1) {
      throw new HttpError(409, `${String(source.name)} (${item.packSize}) has no units available to take.`);
    }
    return { ...item, quantity: fullQuantity };
  });

  const deltas = new Map<string, Map<string, number>>();
  const addDelta = (item: ProductOfferItem, direction: 1 | -1) => {
    if (!reserved(item)) return;
    const sizes = deltas.get(item.productId) ?? new Map<string, number>();
    sizes.set(item.packSize, (sizes.get(item.packSize) ?? 0) + direction * item.quantity);
    deltas.set(item.productId, sizes);
  };
  previousItems.forEach((item) => addDelta(item, 1));
  resolvedItems.forEach((item) => addDelta(item, -1));

  const sourceIds = new Set([
    ...deltas.keys(),
    ...resolvedItems.map((item) => item.productId),
    ...(ensureVisibleOn ? sources.map((source) => String(source.id)) : []),
  ]);
  const changes = Array.from(sourceIds).flatMap((id) => {
    const source = sources.find((candidate) => candidate.id === id);
    if (!source) throw new HttpError(400, "A combo product no longer exists.");
    if (typeof source.stock !== "number" || !Number.isSafeInteger(source.stock)) {
      throw new HttpError(409, `Stock for ${String(source.name)} isn't a whole number. Fix it in Products & Stock before reserving units.`);
    }

    const sizeDeltas = deltas.get(id) ?? new Map<string, number>();
    const hasPackStock = Object.prototype.hasOwnProperty.call(source, "pack_stock");
    const originalPackStock = source.pack_stock;
    const packStock =
      originalPackStock && typeof originalPackStock === "object" && !Array.isArray(originalPackStock)
        ? { ...(originalPackStock as Record<string, number>) }
        : {};
    const hasPerPackStock = hasPackStock && Object.keys(packStock).length > 0;
    let stockDelta = 0;

    for (const [size, delta] of sizeDeltas) {
      stockDelta += delta;
      if (!hasPerPackStock) continue;
      const current = packStock[size] ?? 0;
      if (typeof current !== "number" || !Number.isSafeInteger(current)) {
        throw new HttpError(409, `Stock for ${String(source.name)} (${size}) isn't a whole number.`);
      }
      const next = current + delta;
      if (next < 0) {
        throw new HttpError(409, `Not enough ${String(source.name)} (${size}) in stock to reserve ${-delta} units.`);
      }
      if (next > 1_000_000) {
        throw new HttpError(400, `Stock for ${String(source.name)} (${size}) can't exceed 1,000,000 units.`);
      }
      packStock[size] = next;
    }

    const nextStock = source.stock + stockDelta;
    if (nextStock < 0) {
      throw new HttpError(409, `Not enough ${String(source.name)} in stock to reserve ${-stockDelta} units.`);
    }
    if (nextStock > 1_000_000) {
      throw new HttpError(400, `Stock for ${String(source.name)} can't exceed 1,000,000 units.`);
    }
    let originalVisibility: Record<string, unknown> | null = null;
    let nextVisibility: Record<string, boolean> | null = null;
    const fullMode = resolvedItems.some((item) => item.productId === id && item.stockMode === "full");
    if (fullMode) {
      const hasPageFlags = ["show_ecommerce", "show_distributors", "show_export"].some((key) => key in source);
      originalVisibility = { visible: source.visible };
      nextVisibility = { visible: false };
      if (hasPageFlags) {
        for (const page of ["ecommerce", "distributors", "export"] as const) {
          const key = `show_${page}`;
          originalVisibility[key] = source[key];
          nextVisibility[key] = false;
        }
      }
    } else if (ensureVisibleOn) {
      const hasPageFlags = ["show_ecommerce", "show_distributors", "show_export"].some((key) => key in source);
      originalVisibility = { visible: source.visible };
      nextVisibility = { visible: true };
      if (hasPageFlags) {
        for (const page of ["ecommerce", "distributors", "export"] as const) {
          const key = `show_${page}`;
          originalVisibility[key] = source[key];
          nextVisibility[key] = source[key] === true || ensureVisibleOn.includes(page);
        }
      }
    }
    const visibilityChanged = Boolean(
      originalVisibility &&
      nextVisibility &&
      Object.keys(nextVisibility).some((key) => originalVisibility![key] !== nextVisibility![key]),
    );
    const stockChanged =
      stockDelta !== 0 ||
      (hasPerPackStock && Array.from(sizeDeltas.values()).some((delta) => delta !== 0));
    if (!stockChanged && !visibilityChanged) return [];

    return [{
      id,
      name: String(source.name),
      originalStock: source.stock,
      nextStock,
      originalPackStock,
      nextPackStock: packStock,
      hasPackStock,
      originalVisibility,
      nextVisibility,
    }];
  });
  return { changes, resolvedItems };
}

async function updateOfferStock(
  client: Awaited<ReturnType<typeof requireAdmin>>["client"],
  change: OfferStockChange,
  reverse = false,
): Promise<HttpError | null> {
  const fromStock = reverse ? change.nextStock : change.originalStock;
  const toStock = reverse ? change.originalStock : change.nextStock;
  const fromPackStock = reverse ? change.nextPackStock : change.originalPackStock;
  const toPackStock = reverse ? change.originalPackStock : change.nextPackStock;
  const fromVisibility = reverse ? change.nextVisibility : change.originalVisibility;
  const toVisibility = reverse ? change.originalVisibility : change.nextVisibility;
  const update: Record<string, unknown> = { stock: toStock };
  if (change.hasPackStock) update.pack_stock = toPackStock;
  if (toVisibility) Object.assign(update, toVisibility);

  let query = client.from("products").update(update).eq("id", change.id).eq("stock", fromStock);
  if (change.hasPackStock) query = query.eq("pack_stock", JSON.stringify(fromPackStock));
  if (fromVisibility) {
    for (const [key, value] of Object.entries(fromVisibility)) query = query.eq(key, value);
  }
  const { data, error } = await query.select("id").maybeSingle();
  if (error) return dbError(error);
  if (!data) return new HttpError(409, `Stock for ${change.name} changed while saving. Please try again.`);
  return null;
}

async function rollbackOfferStock(
  client: Awaited<ReturnType<typeof requireAdmin>>["client"],
  changed: OfferStockChange[],
) {
  const failures: string[] = [];
  for (const change of changed.slice().reverse()) {
    const error = await updateOfferStock(client, change, true);
    if (error) failures.push(`${change.name}: ${error.message}`);
  }
  return failures;
}

/** Create (no id) or update (with id) a product. Validated here, saved to the database. */
export const POST = handle(async (req) => {
  const { client } = await requireAdmin(req);
  const input = parseProduct(await readJson(req));

  let existing: Record<string, unknown> | null = null;
  if (input.id) {
    const { data, error } = await client.from("products").select("*").eq("id", input.id).maybeSingle();
    if (error) throw dbError(error);
    if (!data) throw new HttpError(404, "That product no longer exists.");
    existing = data;
  }

  const savedOfferItems = offerItemsOf(existing?.offer_items);
  if (existing && (savedOfferItems.length > 0) !== (input.offerItems.length > 0)) {
    throw new HttpError(400, "An existing product can't be changed into or out of a combo offer. Create a new Offer instead.");
  }
  if (existing && savedOfferItems.length > 0) {
    const savedIds = savedOfferItems.map((item) => item.productId).sort();
    const inputIds = input.offerItems.map((item) => item.productId).sort();
    if (savedIds.length !== inputIds.length || savedIds.some((sourceId, index) => sourceId !== inputIds[index])) {
      throw new HttpError(400, "The products in a saved combo can't be changed. Create a new Offer to use different products.");
    }
    const savedPages = channelsOf(existing);
    if (savedPages.length !== input.channels.length || savedPages.some((page) => !input.channels.includes(page))) {
      throw new HttpError(400, "The pages for a saved combo can't be changed. Create a new Offer to use different pages.");
    }
  }

  let sourceRows: Record<string, unknown>[] = [];
  let offerItems = input.offerItems;
  if (input.offerItems.length) {
    const sourceIds = input.offerItems.map((item) => item.productId);
    const { data: sources, error: sourceError } = await client.from("products").select("*").in("id", sourceIds);
    if (sourceError) throw dbError(sourceError);
    sourceRows = (sources ?? []) as Record<string, unknown>[];
    if (sourceRows.length !== sourceIds.length) throw new HttpError(400, "One or more selected combo products no longer exist.");

    offerItems = input.offerItems.map((item) => {
      const source = sourceRows.find((candidate) => candidate.id === item.productId);
      if (!source) throw new HttpError(400, "One or more selected combo products no longer exist.");
      if (Array.isArray(source.offer_items) && source.offer_items.length) {
        throw new HttpError(400, "A combo offer can't be used as a component in another combo.");
      }
      const sourcePages = channelsOf(source);
      if (!existing && !sourcePages.some((page) => input.channels.includes(page))) {
        throw new HttpError(400, `${String(source.name)} isn't shown on any page selected for this combo.`);
      }
      const sourceSizes = cleanPackSizes(
        Array.isArray(source.pack_sizes) ? source.pack_sizes.filter((size): size is string => typeof size === "string") : null,
        typeof source.pack_size === "string" ? source.pack_size : "",
      );
      if (sourceSizes.length && !sourceSizes.includes(item.packSize)) {
        throw new HttpError(400, `Choose an available pack size for ${String(source.name)}.`);
      }
      return { ...item, name: String(source.name) };
    });
  }
  const stockPlan = offerStockChanges(sourceRows, savedOfferItems, offerItems, existing ? input.channels : null);
  const stockChanges = stockPlan.changes;
  offerItems = stockPlan.resolvedItems;

  const { data: all, error: allErr } = await client.from("products").select("id");
  if (allErr) throw dbError(allErr);
  const known = (all ?? []) as { id: string }[];

  let id = input.id;
  if (!id) {
    const base = slugify(input.name);
    const taken = new Set(known.map((p) => p.id));
    id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  }

  const row: Record<string, unknown> = {
    id,
    name: input.name,
    sku: skuFor(input.name, input.packSize, (existing?.sku as string) ?? ""),
    price: input.price,
    original_price: input.originalPrice,
    pack_prices: input.packPrices,
    stock: input.stock,
    pack_size: input.packSize,
    pack_sizes: input.packSizes,
    pack_stock: input.packStock,
    channel: input.channel,
    show_ecommerce: input.channels.includes("ecommerce"),
    show_distributors: input.channels.includes("distributors"),
    show_export: input.channels.includes("export"),
    category: input.category,
    offer_items: offerItems,
    tag: input.tag,
    description: input.description,
    visible: input.visible,
    images: input.images,
    media: input.media,
    video: input.video,
    pack_enabled: input.pack.enabled,
    pack_ingredients: input.pack.ingredients,
    pack_benefits: input.pack.benefits,
    pack_how_to_use: input.pack.howToUse,
    pack_who_can_eat: input.pack.whoCanEat,
    pack_who_should_be_careful: input.pack.whoShouldBeCareful,
    // Sticky once set: quick actions (show/hide) never clear the admin's own copy.
    pack_customized: Boolean(existing?.pack_customized) || input.pack.customized === true,
  };

  /** Columns that arrived with their own migration. If one is missing, save the rest without it. */
  const OPTIONAL_COLUMNS = [
    "original_price",
    "pack_prices",
    "pack_sizes",
    "channel",
    "show_ecommerce",
    "show_distributors",
    "show_export",
    "pack_enabled",
    "pack_ingredients",
    "pack_benefits",
    "pack_how_to_use",
    "pack_who_can_eat",
    "pack_who_should_be_careful",
    "pack_customized",
    "pack_stock",
    "video",
    "media",
    "category",
    "offer_items",
  ];
  const packContent = packHasContent(input.pack);

  let saved: Record<string, unknown> | null = null;
  for (let attempt = 0; attempt < 3 && !saved; attempt++) {
    const q = existing
      ? client
          .from("products")
          .update({
            ...row,
            // The storefront page falls back to `description` once the original long text is superseded.
            long_description: existing.description === input.description ? existing.long_description : "",
          })
          .eq("id", id)
      : client.from("products").insert({ ...row, color: PRODUCT_COLORS[known.length % PRODUCT_COLORS.length] });
    const { data, error } = await q.select("*").single();
    if (!error) {
      saved = data;
      break;
    }
    // A migration hasn't been applied yet: drop the missing optional columns and try again.
    if (["PGRST204", "42703"].includes(error.code ?? "")) {
      const named = OPTIONAL_COLUMNS.filter((c) => c in row && (error.message ?? "").includes(c));
      const missing = named.length ? named : OPTIONAL_COLUMNS.filter((c) => c in row);
      if (missing.length) {
        if (missing.includes("category"))
          throw new HttpError(503, "To save product categories, run supabase/migrations/20261205000000_product_category.sql in the Supabase SQL Editor first.", "SCHEMA_MISSING");
        if (missing.includes("offer_items") && input.offerItems.length)
          throw new HttpError(503, "To save combo offers, run supabase/migrations/20261208000000_product_offer_items.sql in the Supabase SQL Editor first.", "SCHEMA_MISSING");
        if (missing.includes("original_price") && input.originalPrice != null)
          throw new HttpError(503, "To save an original price, run supabase/migrations/20261029000000_original_price.sql in the Supabase SQL Editor first.", "SCHEMA_MISSING");
        if (missing.includes("pack_prices") && Object.values(input.packPrices).some((prices) => prices.price != null || prices.originalPrice != null))
          throw new HttpError(503, "To save prices by pack size, run supabase/migrations/20261127000000_product_pack_prices.sql in the Supabase SQL Editor first.", "SCHEMA_MISSING");
        if (missing.includes("pack_sizes") && input.packSizes.length > 1)
          throw new HttpError(503, "To save more than one pack size, run supabase/migrations/20261123000000_product_channels_pack_sizes.sql in the Supabase SQL Editor first.", "SCHEMA_MISSING");
        if (missing.includes("pack_stock") && Object.keys(input.packStock).length > 0)
          throw new HttpError(503, "To save pack size quantities, run supabase/migrations/20261126000000_pack_size_quantities.sql in the Supabase SQL Editor first.", "SCHEMA_MISSING");
        if (missing.includes("video") && input.video)
          throw new HttpError(503, "To save a product video, run supabase/migrations/20261130000000_product_video.sql in the Supabase SQL Editor first.", "SCHEMA_MISSING");
        if (missing.includes("media")) {
          // The fallback order is photos first, then the video. Only a custom order needs the new column.
          const fallback = [
            ...input.images.map((url) => ({ type: "image" as const, url })),
            ...(input.video ? [{ type: "video" as const, url: input.video }] : []),
          ];
          const customOrder =
            input.media.length !== fallback.length ||
            input.media.some((item, index) => item.type !== fallback[index]?.type || item.url !== fallback[index]?.url);
          if (customOrder)
            throw new HttpError(503, "To save the photo/video order, run supabase/migrations/20261130020000_product_media_order.sql in the Supabase SQL Editor first.", "SCHEMA_MISSING");
        }
        if (missing.includes("channel") && input.channel === "export")
          throw new HttpError(503, "To add a product to the Export catalogue, run supabase/migrations/20261123000000_product_channels_pack_sizes.sql in the Supabase SQL Editor first.", "SCHEMA_MISSING");
        if (missing.some((c) => c.startsWith("show_")))
          throw new HttpError(503, "To choose which pages a product appears on, run supabase/migrations/20261128010000_product_page_flags.sql in the Supabase SQL Editor first.", "SCHEMA_MISSING");
        if (missing.includes("pack_how_to_use") && input.pack.howToUse.trim())
          throw new HttpError(503, "To save product-specific usage instructions, run supabase/migrations/20261208010000_product_pack_how_to_use.sql in the Supabase SQL Editor first.", "SCHEMA_MISSING");
        // The pack columns are missing: saving the block's copy needs the SQL first.
        if (missing.some((c) => c.startsWith("pack_") && c !== "pack_customized" && c !== "pack_how_to_use") && packContent)
          throw new HttpError(503, "To save the Know your pack section, run supabase/migrations/20261120000000_product_pack_info.sql and supabase/migrations/20261120010000_product_pack_customized.sql in the Supabase SQL Editor first.", "SCHEMA_MISSING");
        for (const c of missing) delete row[c];
        attempt--;
        continue;
      }
    }
    throw dbError(error);
  }
  if (!saved) throw new HttpError(500, "The product couldn't be saved.");
  const savedProduct = saved;

  const rollbackFailedReservation = async (cause: HttpError, changed: OfferStockChange[]) => {
    const rollbackFailures = await rollbackOfferStock(client, changed);
    if (existing) {
      const restore: Record<string, unknown> = {};
      for (const key of Object.keys(row)) {
        if (key !== "id" && key in existing) restore[key] = existing[key];
      }
      if ("long_description" in existing) restore.long_description = existing.long_description;
      const { error: restoreError } = await client
        .from("products")
        .update(restore)
        .eq("id", savedProduct.id);
      if (restoreError) rollbackFailures.push(`offer ${String(savedProduct.id)}: ${restoreError.message}`);
    } else {
      const { error: deleteError } = await client.from("products").delete().eq("id", savedProduct.id);
      if (deleteError) rollbackFailures.push(`offer ${String(savedProduct.id)}: ${deleteError.message}`);
    }
    revalidateStorefrontProducts();
    if (rollbackFailures.length) {
      throw new HttpError(
        500,
        `The combo stock change failed, and cleanup was incomplete. Verify these products in Admin: ${rollbackFailures.join("; ")}`,
        "OFFER_CLEANUP_FAILED",
      );
    }
    throw cause;
  };

  const changedStock: OfferStockChange[] = [];
  for (const change of stockChanges) {
    const stockError = await updateOfferStock(client, change);
    if (stockError) await rollbackFailedReservation(stockError, changedStock);
    changedStock.push(change);
  }
  for (const change of changedStock) {
    const delta = change.nextStock - change.originalStock;
    if (delta !== 0) {
      const { error: logError } = await client.from("stock_log").insert({
        text: `Combo stock reservation · ${savedProduct.name}`,
        delta,
        product_id: change.id,
      });
      if (logError) console.error("[products] combo stock log failed", logError.message);
    }
  }

  const before = (existing?.stock as number | undefined) ?? 0;
  if ((saved.stock as number) !== before) {
    await client.from("stock_log").insert({
      text: `${existing ? "Stock adjusted" : "Opening stock"} · ${saved.name}`,
      delta: (saved.stock as number) - before,
      product_id: saved.id,
    });
  }
  revalidateStorefrontProducts();
  return json({ product: mapProduct(savedProduct) }, existing ? 200 : 201);
});
