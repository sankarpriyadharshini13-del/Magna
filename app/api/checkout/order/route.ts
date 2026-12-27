import { HttpError, dbError, handle, json, readJson } from "@/lib/server/http";
import { requireUser } from "@/lib/server/guard";
import { channelsOf, str } from "@/lib/server/model";
import { orderLabel } from "@/lib/admin/format";
import { cleanPackSizes } from "@/lib/pack";
import { availablePackStock, availableStock } from "@/lib/stock";
import { loadSettings, notifyOrderPlaced } from "@/lib/server/orders";
import { revalidateStorefrontProducts } from "@/lib/server/revalidateStorefront";
import { randomUUID } from "node:crypto";
import { credentialsFrom, credentialsReady, providerFor } from "@/lib/server/payments";
import { createOrder } from "@/lib/server/razorpay";
import { serviceClient, serviceConfigured } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const MAX_LINES = 20;
const MAX_QTY = 20;

/**
 * Step 1 of checkout: validates the cart against the database (price, visibility, stock), creates a
 * payment order for the server-computed total (Razorpay, or a simulated one in test mode) and
 * remembers the cart until the payment step completes.
 */
export const POST = handle(async (req) => {
  const { user } = await requireUser(req);
  if (!serviceConfigured) {
    throw new HttpError(503, "Online payment isn't set up yet. Please order by email for now.", "payments_not_configured");
  }
  const sb = serviceClient();
  const settings = await loadSettings(sb);
  if (settings.pages.ecommerce === false) {
    throw new HttpError(403, "Our online shop is currently unavailable. Please check back soon.");
  }
  const provider = providerFor(settings);
  const credentials = credentialsFrom(settings);
  const dummy = provider === "dummy";
  if (!user.email) throw new HttpError(400, "Your account needs an email address to place an order.");

  const body = await readJson(req, 20_000);
  /** Cash on delivery needs no gateway, so it stays available even before Razorpay is set up. */
  const wantsCod = body.paymentMethod === "cod";
  if (wantsCod && !settings.razorpay.cod) {
    throw new HttpError(400, "Cash on delivery isn't available right now. Please pay online instead.");
  }
  if (!wantsCod && !dummy && !credentialsReady(credentials)) {
    throw new HttpError(503, "Online payment isn't set up yet. Please order by email for now.", "payments_not_configured");
  }

  const name = str(body.name, "Name", 80, { required: true });
  const phoneDigits = String(body.phone ?? "").replace(/\D/g, "").slice(-10);
  if (phoneDigits.length !== 10) throw new HttpError(400, "Enter a valid 10-digit mobile number.");
  const address = str(body.address, "Address", 200, { required: true });
  const country = str(body.country, "Country", 80) || "India";
  const city = str(body.city, "City", 60, { required: true });
  const state = str(body.state, "State", 60, { required: true });
  const pincode = String(body.pincode ?? "").trim();
  if (country.toLowerCase() === "india") {
    if (!/^[1-9]\d{5}$/.test(pincode)) throw new HttpError(400, "Enter a valid 6-digit PIN code.");
  } else if (!/^[A-Za-z0-9][A-Za-z0-9 -]{1,11}$/.test(pincode)) {
    throw new HttpError(400, "Enter a valid postal code.");
  }

  const raw = Array.isArray(body.items) ? body.items : [];
  if (!raw.length) throw new HttpError(400, "Your cart is empty.");
  if (raw.length > MAX_LINES) throw new HttpError(400, "Too many different items in one order.");
  /** One entry per product + pack size, so the same product can be ordered in two sizes. */
  const wanted = new Map<string, { productId: string; packSize: string; qty: number }>();
  /** Units per product across every size — stock and the per-order limit are shared. */
  const totals = new Map<string, number>();
  for (const it of raw as { productId?: unknown; quantity?: unknown; packSize?: unknown }[]) {
    const id = typeof it.productId === "string" ? it.productId : "";
    const qty = Number(it.quantity);
    const packSize = typeof it.packSize === "string" ? it.packSize.trim().slice(0, 40) : "";
    if (!id || !Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) throw new HttpError(400, "One of the cart items isn't valid.");
    const key = `${id}\u0000${packSize}`;
    const line = wanted.get(key);
    if (line) line.qty += qty;
    else wanted.set(key, { productId: id, packSize, qty });
    totals.set(id, (totals.get(id) ?? 0) + qty);
  }
  if (Array.from(totals.values()).some((qty) => qty > MAX_QTY))
    throw new HttpError(400, `You can order up to ${MAX_QTY} units of one product online.`);

  const select = (cols: string) =>
    sb.from("products").select(cols).in("id", Array.from(totals.keys()));
  // Fall back gracefully if optional migration columns aren't applied yet.
  let res = await select("id, name, pack_size, pack_sizes, pack_prices, pack_stock, channel, show_ecommerce, show_distributors, show_export, price, stock, visible");
  if (res.error && ["42703", "PGRST204"].includes(res.error.code ?? "")) {
    res = await select("id, name, pack_size, pack_sizes, pack_prices, pack_stock, channel, price, stock, visible");
  }
  if (res.error && ["42703", "PGRST204"].includes(res.error.code ?? "")) {
    res = await select("id, name, pack_size, price, stock, visible");
  }
  const { data: rawRows, error } = res;
  if (error) throw dbError(error);
  const rows = rawRows as unknown as {
    id: string;
    name: string;
    pack_size: string | null;
    pack_sizes?: string[] | null;
    pack_prices?: Record<string, { price?: number | null; originalPrice?: number | null }> | null;
    pack_stock?: Record<string, number> | null;
    channel?: string | null;
    show_ecommerce?: boolean;
    show_distributors?: boolean;
    show_export?: boolean;
    price: number | null;
    stock: number;
    visible: boolean;
  }[] | null;

  for (const [id, qty] of totals) {
    const p = rows?.find((r) => r.id === id);
    if (!p || !p.visible) throw new HttpError(409, "An item in your cart is no longer available. Please remove it and try again.");
    if (!channelsOf(p).includes("ecommerce")) {
      throw new HttpError(409, `${p.name} is not available for online checkout. Remove it from the cart to continue.`);
    }
    const stock = availableStock({
      stock: p.stock,
      packStock: p.pack_stock,
      packSizes: cleanPackSizes(p.pack_sizes, p.pack_size ?? ""),
    }) ?? 0;
    if (stock < qty) throw new HttpError(409, stock > 0 ? `Only ${stock} × ${p.name} left in stock.` : `${p.name} is out of stock.`);
  }

  const items = Array.from(wanted.values()).map((line) => {
    const p = rows!.find((r) => r.id === line.productId)!;
    const sizes = cleanPackSizes(p.pack_sizes, p.pack_size ?? "");
    if (line.packSize && sizes.length && !sizes.includes(line.packSize))
      throw new HttpError(409, `The ${line.packSize} pack of ${p.name} is no longer available. Remove it from the cart and choose again.`);
    const packSize = line.packSize || sizes[0] || "";
    const packStock = availablePackStock({
      stock: p.stock,
      packStock: p.pack_stock,
      packSizes: sizes,
    }, packSize) ?? 0;
    if (line.qty > packStock) {
      throw new HttpError(409, packStock > 0
        ? `Only ${packStock} × ${p.name} (${packSize}) left in stock.`
        : `${p.name} (${packSize}) is out of stock.`);
    }
    const packPrice = p.pack_prices?.[packSize];
    const price = packPrice ? packPrice.price ?? null : p.price;
    if (price == null) throw new HttpError(409, `${p.name} ${packSize} doesn't have a price yet. Remove it from the cart to continue.`);
    return {
      product_id: p.id,
      name: p.name,
      pack_size: packSize,
      qty: line.qty,
      price,
    };
  });
  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
  const shipping = 0;
  const amount = subtotal + shipping;
  if (amount < 1) throw new HttpError(400, "The order total must be at least ₹1.");

  const paise = Math.round(amount * 100);

  const insertPending = async (checkoutId: string) => {
    const baseRow = {
      razorpay_order_id: checkoutId,
      user_id: user.id,
      email: user.email,
      name,
      phone: phoneDigits,
      address,
      city,
      state,
      pincode,
      items,
      subtotal,
      shipping,
      amount,
    };
    let ins = await sb.from("pending_checkouts").insert({ ...baseRow, country });
    if (ins.error && ["42703", "PGRST204"].includes(ins.error.code ?? "")) {
      ins = await sb.from("pending_checkouts").insert(baseRow);
    }
    if (ins.error) throw dbError(ins.error);
  };

  if (wantsCod) {
    // Cash on delivery: remember the cart, place the order straight away and leave the money to be
    // collected on the doorstep. No gateway order is created, so nothing is charged online.
    const checkoutId = `cod_${randomUUID()}`;
    await insertPending(checkoutId);
    // finalize_checkout records every order as paid (that is what it was built for), so the new order
    // is switched to "cash on delivery · payment pending" right after: stock, totals and the timeline
    // are already correct, only the payment state has to be told the truth.
    const { data: result, error: fErr } = await sb.rpc("finalize_checkout", {
      p_razorpay_order_id: checkoutId,
      p_payment_id: "",
      p_method: "Cash",
      p_gateway: "Cash on delivery",
    });
    if (fErr) throw dbError(fErr, "Your order couldn't be saved. Please try again or order by email.");
    const orderNumber = Number((result as { order_number: number }).order_number);
    let mRes = await sb
      .from("orders")
      .update({ payment_mode: "cod", payment_status: "pending", method: "Cash", ship_country: country })
      .eq("number", orderNumber);
    if (mRes.error && ["42703", "PGRST204"].includes(mRes.error.code ?? "")) {
      mRes = await sb
        .from("orders")
        .update({ payment_mode: "cod", payment_status: "pending", method: "Cash" })
        .eq("number", orderNumber);
    }
    if (mRes.error) {
      throw dbError(mRes.error, `Order #${orderNumber} was saved but couldn't be marked as cash on delivery. Please contact us with this order number.`);
    }
    await sb
      .from("order_events")
      .update({ label: "Order placed", note: "Cash on delivery · pay on delivery" })
      .eq("order_number", orderNumber)
      .eq("label", "Order placed & paid");
    revalidateStorefrontProducts();
    await notifyOrderPlaced(sb, orderNumber);
    return json({ provider: "cod", orderNumber, label: orderLabel(orderNumber, settings.invoice.numberFormat), amount });
  }

  const gatewayOrderId = dummy
    ? `dummy_${randomUUID()}`
    : (await createOrder(credentials, paise, `mb_${Date.now()}`, { email: user.email, user_id: user.id })).id;
  await insertPending(gatewayOrderId);

  return json({
    provider,
    keyId: dummy ? null : credentials.keyId,
    orderId: gatewayOrderId,
    amount: paise,
    currency: "INR",
    storeName: settings.store.name,
    logo: settings.invoice.logo,
    prefill: { name, email: user.email, contact: phoneDigits },
    methods: { upi: settings.razorpay.upi, card: settings.razorpay.cards, netbanking: settings.razorpay.netbanking },
  });
});
