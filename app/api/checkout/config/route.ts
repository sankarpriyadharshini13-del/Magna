import { json } from "@/lib/server/http";
import { loadSettings } from "@/lib/server/orders";
import { credentialsFrom, credentialsReady, providerFor } from "@/lib/server/payments";
import { serviceClient, serviceConfigured } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

/**
 * Public: tells the checkout which payment step to show and whether online ordering is available.
 * The settings row is read with the service key (it is never exposed to the browser) and only the
 * flags below leave the server — never the keys.
 *
 * `ready` is about the online (Razorpay / test) step; `cod` is independent of it, so a shop that only
 * collects cash on delivery can take orders before it has Razorpay keys.
 */
export async function GET() {
  const settings = serviceConfigured ? await loadSettings(serviceClient()) : null;
  const provider = providerFor(settings);
  const ready = serviceConfigured && (provider === "dummy" || credentialsReady(credentialsFrom(settings)));
  return json({ provider, ready, cod: !!settings?.razorpay.cod });
}
