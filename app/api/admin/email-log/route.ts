import { dbError, handle, json } from "@/lib/server/http";
import { requireAdmin } from "@/lib/server/guard";
import { serviceClient, serviceConfigured } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

/**
 * The email activity log (Admin → Settings → Email activity).
 *
 * `email_log` is written by the server for every automated send and is service-only, so the admin
 * panel reads it through this route. A failed send keeps its error, which is what the Retry button
 * works from.
 */
export const GET = handle(async (req) => {
  await requireAdmin(req);
  if (!serviceConfigured) return json({ emails: [], missing: true });
  const db = serviceClient();
  const requested = Number(new URL(req.url).searchParams.get("limit") ?? 40);
  const limit = Math.min(200, Math.max(1, Number.isFinite(requested) ? requested : 40));
  const { data, error } = await db
    .from("email_log")
    .select("id, kind, ref, recipient, subject, status, error, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  // Before the email-automation migration runs there is simply nothing to show.
  if (error) {
    if (["PGRST205", "42P01", "PGRST200", "42703"].includes(error.code ?? "")) return json({ emails: [], missing: true });
    throw dbError(error);
  }
  return json({
    emails: (data ?? []).map((r) => ({
      id: r.id as string,
      kind: r.kind as string,
      ref: r.ref as string,
      recipient: r.recipient as string,
      subject: (r.subject as string) ?? "",
      status: r.status === "failed" ? "failed" : "sent",
      error: (r.error as string) ?? "",
      createdAt: r.created_at as string,
    })),
  });
});
