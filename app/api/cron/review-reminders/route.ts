import { requireCron } from "@/lib/server/cron";
import { handle, json } from "@/lib/server/http";
import { notifyReviewReminders } from "@/lib/server/orders";
import { serviceClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily: emails a review reminder for orders delivered `settings.email.reviewReminderDays` days ago.
 * See lib/server/cron.ts for the CRON_SECRET header. Safe to call repeatedly — `email_log` sends each
 * order's reminder once.
 */
const run = handle(async (req) => {
  await requireCron(req);
  const result = await notifyReviewReminders(serviceClient());
  return json(result);
});

export const GET = run;
export const POST = run;
