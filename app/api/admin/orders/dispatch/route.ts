import { HttpError, dbError, handle, json, readJson } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/guard";
import { notifyOrderStatus } from "@/lib/server/orders";

export const dynamic = "force-dynamic";

/** Marks Packed orders as Dispatched. Delivered is only allowed after this step. */
export const POST = handle(async (req) => {
  const { client } = await requireAdmin(req);
  const numbers = (await readJson<{ numbers?: unknown }>(req)).numbers;
  if (!Array.isArray(numbers) || !numbers.length || numbers.length > 200 || !numbers.every((n) => Number.isInteger(n) && n > 0)) {
    throw new HttpError(400, "Choose between 1 and 200 orders.");
  }
  const { data, error } = await client
    .from("orders")
    .update({ status: "Dispatched" })
    .in("number", numbers as number[])
    .eq("status", "Packed")
    .select("number");
  if (error) throw dbError(error);
  const dispatched = (data ?? []).map((r) => r.number as number);
  if (dispatched.length) {
    const { error: evErr } = await client
      .from("order_events")
      .insert(dispatched.map((n) => ({ order_number: n, label: "Dispatched", note: "Handed to the courier" })));
    if (evErr) throw dbError(evErr);
    await notifyOrderStatus(client, dispatched, "dispatched");
  }
  return json({ dispatched: dispatched.length, skipped: numbers.length - dispatched.length });
});
