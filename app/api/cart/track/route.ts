import { handle, json, readJson } from "@/lib/server/http";
import { bearer } from "@/lib/server/guard";
import { saveCartSnapshot } from "@/lib/server/carts";
import type { EmailLine } from "@/lib/server/email";
import { anonClient, serviceConfigured, serviceClient, supabaseConfigured } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const MAX_LINES = 30;

/**
 * Remembers a signed-in customer's cart so the abandoned-cart reminder has something to email about.
 * The cart itself still lives in the browser; this is only a snapshot.
 *
 * Public route: guests are simply ignored (there is nobody to email), and a failure never surfaces to
 * the shopper — the response is always `{ ok: true }`.
 */
export const POST = handle(async (req) => {
  if (!serviceConfigured) return json({ ok: true });
  const token = bearer(req);
  if (!token || !supabaseConfigured) return json({ ok: true, tracked: false });
  const { data } = await anonClient().auth.getUser(token);
  if (!data.user?.email) return json({ ok: true, tracked: false });

  const body = await readJson<{ items?: unknown }>(req, 8000);
  const raw = Array.isArray(body.items) ? body.items.slice(0, MAX_LINES) : [];
  const items: EmailLine[] = [];
  for (const entry of raw) {
    if (typeof entry !== "object" || entry === null) continue;
    const line = entry as Record<string, unknown>;
    const name = typeof line.name === "string" ? line.name.trim().slice(0, 120) : "";
    const qty = Number(line.qty);
    const price = Number(line.price);
    if (!name || !Number.isFinite(qty) || qty < 1 || !Number.isFinite(price) || price < 0) continue;
    items.push({
      name,
      packSize: typeof line.packSize === "string" ? line.packSize.trim().slice(0, 40) : "",
      qty: Math.min(Math.round(qty), 999),
      price: Math.round(price),
    });
  }

  const name = String(data.user.user_metadata?.full_name ?? data.user.user_metadata?.name ?? "").slice(0, 120);
  await saveCartSnapshot(serviceClient(), data.user.id, data.user.email, name, items);
  return json({ ok: true, tracked: items.length > 0, lines: items.length });
});
