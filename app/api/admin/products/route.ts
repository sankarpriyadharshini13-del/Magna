import { revalidateTag } from "next/cache";
import { HttpError, dbError, handle, json, readJson } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/guard";
import { channelsOf, mapProduct, offerItemsOf, parseProduct, skuFor, slugify } from "@/lib/server/model";
import { PRODUCT_COLORS } from "@/lib/admin/defaults";
import { cleanPackSizes, packHasContent } from "@/lib/pack";
import type { ProductPage } from "@/types";

export const dynamic = "force-dynamic";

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
  if (input.offerItems.length && !existing) {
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
      if (!sourcePages.some((page) => input.channels.includes(page))) {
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

  if (!existing && sourceRows.length) {
    const changedSources: { id: string; original: Record<string, unknown> }[] = [];
    for (const source of sourceRows) {
      const id = String(source.id);
      const sourcePages = channelsOf(source);
      const remainingPages = sourcePages.filter((page) => !input.channels.includes(page));
      const update = remainingPages.length
        ? {
            show_ecommerce: remainingPages.includes("ecommerce"),
            show_distributors: remainingPages.includes("distributors"),
            show_export: remainingPages.includes("export"),
          }
        : { visible: false };
      const { error: hideError } = await client.from("products").update(update).eq("id", id);
      if (hideError) {
        const rollbackFailures: string[] = [];
        for (const changed of changedSources) {
          const { error: restoreError } = await client.from("products").update(changed.original).eq("id", changed.id);
          if (restoreError) rollbackFailures.push(`${changed.id}: ${restoreError.message}`);
        }
        const { error: deleteError } = await client.from("products").delete().eq("id", saved.id);
        if (deleteError) rollbackFailures.push(`offer ${String(saved.id)}: ${deleteError.message}`);
        revalidateTag("public-products");
        if (rollbackFailures.length) {
          throw new HttpError(
            500,
            `The combo couldn't be completed, and cleanup was incomplete. Verify these products in Admin: ${rollbackFailures.join("; ")}`,
            "OFFER_CLEANUP_FAILED",
          );
        }
        throw dbError(hideError);
      }
      changedSources.push({
        id,
        original: {
          visible: source.visible,
          show_ecommerce: source.show_ecommerce,
          show_distributors: source.show_distributors,
          show_export: source.show_export,
        },
      });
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
  revalidateTag("public-products");
  return json({ product: mapProduct(saved) }, existing ? 200 : 201);
});
