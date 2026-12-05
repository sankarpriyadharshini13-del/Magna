import { getAccessToken } from "./auth";

/**
 * CART TRACKING — a server-side copy of the cart, for the abandoned-cart reminder.
 *
 * The cart itself is browser-only (localStorage). When a signed-in customer's cart changes we post a
 * snapshot to `/api/cart/track`, debounced so a burst of quantity taps is one request. Guests are
 * skipped (there is no address to email) and every failure is ignored: tracking is a nicety, never a
 * reason for the shop to misbehave.
 */

export interface TrackedLine {
  name: string;
  packSize: string;
  qty: number;
  price: number;
}

const DEBOUNCE_MS = 2_500;
let timer: ReturnType<typeof setTimeout> | undefined;
let lastSent = "";

async function post(body: string) {
  try {
    const token = await getAccessToken();
    if (!token) return;
    await fetch("/api/cart/track", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body,
      // Survives the navigation that happens when the customer closes the tab or signs out.
      keepalive: true,
    });
  } catch {
    // Optional feature: ignore offline / blocked requests.
  }
}

/** Saves the cart after a short pause. Sending an empty list clears the stored snapshot. */
export function trackCart(lines: TrackedLine[]) {
  const body = JSON.stringify({ items: lines });
  if (body === lastSent) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    lastSent = body;
    void post(body);
  }, DEBOUNCE_MS);
}
