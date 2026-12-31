import { HttpError, dbError, handle, json, readJson } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/guard";
import { mergeSettings } from "@/lib/server/model";
import { revalidateStorefrontProducts, revalidateStorefrontSettings } from "@/lib/server/revalidateStorefront";

export const dynamic = "force-dynamic";

/**
 * One-click page-wide switch from Admin → Products & Stock: hide (or show) every product on the
 * Ecommerce / Distributors / Export page and flip each of those products' `visible` flag in a
 * single bulk update so the toggle switches match immediately and stay fast.
 */
export const POST = handle(async (req) => {
  const { client } = await requireAdmin(req);
  const body = await readJson(req, 2_000);
  const page = body.page;
  if (page !== "ecommerce" && page !== "distributors" && page !== "export") {
    throw new HttpError(400, "Unknown page.");
  }
  if (typeof body.enabled !== "boolean") throw new HttpError(400, "Choose whether the page is shown.");

  const flag = page === "ecommerce" ? "show_ecommerce" : page === "distributors" ? "show_distributors" : "show_export";

  const [{ data, error }, bulkRes] = await Promise.all([
    client.from("app_settings").select("data").eq("id", 1).maybeSingle(),
    client.from("products").update({ visible: body.enabled }).eq(flag, true),
  ]);
  if (error) throw dbError(error);

  if (bulkRes.error) {
    if (["42703", "PGRST204"].includes(bulkRes.error.code ?? "")) {
      const { error: fallbackErr } = await client
        .from("products")
        .update({ visible: body.enabled })
        .eq("channel", page === "distributors" ? "ecommerce" : page);
      if (fallbackErr) throw dbError(fallbackErr);
    } else {
      throw dbError(bulkRes.error);
    }
  }

  const settings = mergeSettings(data?.data);
  settings.pages[page] = body.enabled;

  const { error: saveErr } = await client.from("app_settings").upsert({ id: 1, data: settings });
  if (saveErr) throw dbError(saveErr);
  revalidateStorefrontSettings();
  revalidateStorefrontProducts();
  return json({ settings });
});
