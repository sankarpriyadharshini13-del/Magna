import { HttpError, dbError, handle, json, readJson } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/guard";
import { notifyDelivered } from "@/lib/server/orders";

export const dynamic = "force-dynamic";

/** Marks Dispatched orders as Delivered, logs it on the timeline and emails each customer. */
export const POST = handle(async (req) => {
  const { client } = await requireAdmin(req);
  const numbers = (await readJson<{ numbers?: unknown }>(req)).numbers;
  if (!Array.isArray(numbers) || !numbers.length || numbers.length > 200 || !numbers.every((n) => Number.isInteger(n) && n > 0)) {
    throw new HttpError(400, "Choose between 1 and 200 orders.");
  }
  const { data, error } = await client
    .from("orders")
    .update({ status: "Delivered", delivered_at: new Date().toISOString() })
    .in("number", numbers as number[])
    .eq("status", "Dispatched")
    .select("number");
  if (error) throw dbError(error);
  const delivered = (data ?? []).map((r) => r.number as number);
  if (delivered.length) {
    const { error: evErr } = await client
      .from("order_events")
      .insert(delivered.map((n) => ({ order_number: n, label: "Delivered", note: "Delivery confirmation emailed" })));
    if (evErr) throw dbError(evErr);
    await notifyDelivered(client, delivered);
  }
  return json({ delivered: delivered.length, skipped: numbers.length - delivered.length });
});
