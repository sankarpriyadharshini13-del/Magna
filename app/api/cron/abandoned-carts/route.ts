import { requireCron } from "@/lib/server/cron";
import { handle, json } from "@/lib/server/http";
import { notifyAbandonedCarts } from "@/lib/server/carts";
import { serviceClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Hourly: reminds signed-in customers whose cart has been untouched for
 * `settings.email.abandonedCartHours` hours. Each snapshot is reminded once (`reminded_at`), and an
 * order placed in the meantime removes the snapshot entirely.
 */
const run = handle(async (req) => {
  await requireCron(req);
  const result = await notifyAbandonedCarts(serviceClient());
  return json(result);
});

export const GET = run;
export const POST = run;
