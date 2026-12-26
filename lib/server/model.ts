import "server-only";
import { defaultSettings, PRODUCT_COLORS } from "@/lib/admin/defaults";
import { EMAIL_TEMPLATE_KEYS, htmlToText } from "@/lib/admin/emailTemplates";
import { titleCase } from "@/lib/format";
import { TRACKING_STATUSES } from "@/lib/admin/types";
import { cleanPackSizes, emptyPack } from "@/lib/pack";
import { MAX_PRODUCT_PHOTOS, MAX_PRODUCT_VIDEOS } from "@/types";
import type { ProductChannel, ProductMedia, ProductOfferItem, ProductPage, ProductPack } from "@/types";
import type {
  AdminProduct,
  Customer,
  EmailTemplate,
  EmailTemplateKey,
  Invite,
  Member,
  Order,
  OrderChannel,
  OrderStatus,
  PayMethod,
  PaymentStatus,
  Refund,
  Settings,
  StockLogEntry,
} from "@/lib/admin/types";
import { HttpError, dbError } from "./http";
import { publicUrl } from "./supabase";

/* ------------------------------------------------------------- DB → app shapes */

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

export const BUCKET = "admin-assets";
export const storagePrefix = () => `${publicUrl.replace(/\/$/, "")}/storage/v1/object/public/${BUCKET}/`;

/**
 * The storefront pages a product appears on, from its per-page switches.
 * Before those columns existed, `channel` decided everything: ecommerce products fed the shop
 * and the distributor page, export products fed /export only.
 */
export function channelsOf(r: Row): ProductPage[] {
  if (r.show_ecommerce !== undefined || r.show_distributors !== undefined || r.show_export !== undefined) {
    const pages: ProductPage[] = [];
    if (r.show_ecommerce) pages.push("ecommerce");
    if (r.show_distributors) pages.push("distributors");
    if (r.show_export) pages.push("export");
    return pages;
  }
  return r.channel === "export" ? ["export"] : ["ecommerce", "distributors"];
}

function mediaOf(r: Row): ProductMedia[] {
  const saved: ProductMedia[] = [];
  if (Array.isArray(r.media)) {
    for (const item of r.media) {
      if (
        item &&
        typeof item === "object" &&
        !Array.isArray(item) &&
        typeof item.url === "string" &&
        item.url &&
        (item.type === "image" || item.type === "video")
      ) {
        saved.push({ type: item.type, url: item.url });
      }
    }
  }
  if (saved.length) return saved;
  // Rows saved before media order existed: every photo in its old order, then the video.
  const images: string[] = Array.isArray(r.images)
    ? r.images.filter((url: unknown): url is string => typeof url === "string" && !!url)
    : [];
  return [
    ...images.map((url) => ({ type: "image" as const, url })),
    ...(typeof r.video === "string" && r.video ? [{ type: "video" as const, url: r.video }] : []),
  ];
}

export function offerItemsOf(value: unknown): ProductOfferItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw): ProductOfferItem[] => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
    const item = raw as Row;
    if (
      typeof item.productId !== "string" ||
      typeof item.name !== "string" ||
      typeof item.quantity !== "number" ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 1 ||
      typeof item.packSize !== "string"
    ) {
      return [];
    }
    const stockMode = item.stockMode === "full" || item.stockMode === "custom" || item.stockMode === "none"
      ? item.stockMode
      : item.reserveStock === true ? "custom" : "none";
    return [{
      productId: item.productId,
      name: item.name,
      quantity: item.quantity,
      packSize: item.packSize,
      stockMode,
      reserveStock: stockMode === "full" || stockMode === "custom",
    }];
  });
}

export function mapProduct(r: Row): AdminProduct {
  // Before the pack migration runs, none of the pack_* columns exist — the form falls back to the built-in guide.
  const saved: ProductPack | null =
    r.pack_enabled === undefined && r.pack_ingredients === undefined && r.pack_how_to_use === undefined
      ? null
      : {
          enabled: r.pack_enabled ?? true,
          ingredients: r.pack_ingredients ?? "",
          benefits: r.pack_benefits ?? "",
          howToUse: r.pack_how_to_use ?? "",
          whoCanEat: r.pack_who_can_eat ?? "",
          whoShouldBeCareful: r.pack_who_should_be_careful ?? "",
          customized: r.pack_customized === true,
        };
  const packSizes = cleanPackSizes(r.pack_sizes, r.pack_size ?? "");
  const savedPackPrices = r.pack_prices && typeof r.pack_prices === "object" && !Array.isArray(r.pack_prices)
    ? (r.pack_prices as Record<string, { price?: number | null; originalPrice?: number | null }>)
    : {};
  const packPrices = Object.fromEntries(
    (packSizes.length ? packSizes : [""]).map((size) => {
      const savedPrice = savedPackPrices[size];
      return [
        size,
        savedPrice
          ? { price: savedPrice.price ?? null, originalPrice: savedPrice.originalPrice ?? null }
          : { price: r.price ?? null, originalPrice: r.original_price ?? null },
      ];
    }),
  );
  const primaryPrice = packPrices[packSizes[0] ?? ""] ?? { price: r.price ?? null, originalPrice: r.original_price ?? null };
  const media = mediaOf(r);
  const mediaImages = media.filter((item) => item.type === "image").map((item) => item.url);
  const mediaVideo = media.find((item) => item.type === "video")?.url ?? "";
  return {
    id: r.id,
    name: r.name,
    sku: r.sku ?? "",
    price: primaryPrice.price,
    originalPrice: primaryPrice.originalPrice,
    packPrices,
    stock: r.stock ?? 0,
    packSize: cleanPackSizes(r.pack_sizes, r.pack_size ?? "")[0] ?? "",
    packSizes: cleanPackSizes(r.pack_sizes, r.pack_size ?? ""),
    packStock: (r.pack_stock as Record<string, number>) ?? {},
    channel: r.channel === "export" ? "export" : "ecommerce",
    channels: channelsOf(r),
    sortOrder: r.sort_order ?? 0,
    category: r.category ?? "",
    offerItems: offerItemsOf(r.offer_items),
    tag: r.tag ?? "",
    description: r.description ?? "",
    barcode: r.barcode ?? "",
    visible: !!r.visible,
    images: mediaImages,
    media,
    video: mediaVideo,
    color: r.color ?? PRODUCT_COLORS[0],
    pack: saved ?? emptyPack(),
  };
}

/**
 * Which part of the website an order came from. Rows saved before the channel column existed can be
 * recognised by their enquiry line item or, for trade sample requests, the destination channel in
 * the enquiry note.
 */
function orderChannel(r: Row): OrderChannel {
  if (r.channel === "distributors" || r.channel === "export" || r.channel === "ecommerce") return r.channel;
  const note = String(r.note ?? "");
  if (/^Trade sample request · Distributors ·/i.test(note)) return "distributors";
  if (/^Trade sample request · Export ·/i.test(note)) return "export";
  const item = String(r.order_items?.[0]?.name ?? "");
  if (/distributor/i.test(item)) return "distributors";
  if (/export/i.test(item)) return "export";
  return "ecommerce";
}

function enquiryItemsFromNote(note: string) {
  const lines = note.split(/\r?\n/);
  const productsLine = lines.find((line) => line.startsWith("Products interested:"));
  const sizesLine = lines.find((line) => line.startsWith("Pack sizes:"));
  const quantitiesLine = lines.find((line) => line.startsWith("Estimated quantity:"));
  if (!productsLine || !quantitiesLine) return [];
  const names = productsLine.replace("Products interested:", "").trim().split(", ").filter(Boolean);
  const sizes = sizesLine?.replace("Pack sizes:", "").trim().split(", ") ?? [];
  const quantities = quantitiesLine.replace("Estimated quantity:", "").trim().split("; ");
  if (!names.length || quantities.length < names.length) return [];
  return names.map((name, index) => {
    const match = quantities[index].replace(/,/g, "").match(/^\s*(\d+)/);
    const qty = Number(match?.[1]);
    return {
      name: name.trim(),
      packSize: sizes[index]?.trim() ?? "",
      qty: Number.isSafeInteger(qty) && qty > 0 ? qty : 1,
    };
  });
}

export function mapOrder(r: Row): Order {
  const events = [...(r.order_events ?? [])].sort((a: Row, b: Row) => a.at.localeCompare(b.at));
  const orderItems = r.order_items ?? [];
  let items = orderItems.map((i: Row) => ({
    productId: i.product_id ?? "",
    name: i.name,
    packSize: i.pack_size ?? "",
    qty: i.qty,
    price: i.price,
  }));
  const source = r.source === "admin" ? "admin" : r.source === "enquiry" ? "enquiry" : "online";
  if (source === "enquiry") {
    const fromNote = enquiryItemsFromNote(r.note ?? "");
    // Only the oldest enquiries kept their products in the note; their order_items are a single
    // “Distributor application” / “Export enquiry” placeholder. Anything with real saved items is
    // authoritative — otherwise an edited price or quantity in Admin → Orders would be hidden by
    // the stale note text in the order and on the invoice.
    const needsNote = items.length === 0 || (items.length === 1 && /enquiry/i.test(items[0].name));
    if (fromNote.length && needsNote) {
      items = fromNote.map((item, index) => {
        const saved = orderItems.find((line: Row) => line.name === item.name && (line.pack_size ?? "") === item.packSize) ?? orderItems[index];
        return {
          productId: saved?.product_id ?? "",
          name: item.name,
          packSize: item.packSize || saved?.pack_size || "",
          qty: item.qty,
          price: saved?.price ?? 0,
        };
      });
    }
  }
  return {
    number: Number(r.number),
    placedAt: r.placed_at,
    customerId: r.customer_id,
    items,
    shipping: r.shipping ?? 0,
    method: r.method as PayMethod,
    status: r.status as OrderStatus,
    address: r.address ?? "",
    timeline: events.map((e: Row) => ({ label: e.label, note: e.note ?? undefined, at: e.at })),
    payment: { id: r.payment_id ?? "", status: r.payment_status as PaymentStatus, refunded: r.payment_refunded ?? 0 },
    email: r.email ?? "",
    shipName: r.ship_name ?? "",
    shipPhone: r.ship_phone ?? "",
    location: { city: r.ship_city ?? "", state: r.ship_state ?? "", pincode: r.ship_pincode ?? "", country: r.ship_country ?? "" },
    deliveredAt: r.delivered_at ?? null,
    cancelReason: r.cancel_reason ?? "",
    kind: r.kind === "bulk" ? "bulk" : "normal",
    source,
    channel: orderChannel(r),
    businessName: r.business_name ?? "",
    gstNumber: r.gst_number ?? "",
    note: r.note ?? "",
    paymentMode: r.payment_mode ?? "online",
    amountPaid: r.amount_paid ?? 0,
    discount: r.discount ?? 0,
    deliveryCharge: r.delivery_charge ?? 0,
    showDeliveryCharge: r.show_delivery_charge === true,
    boxes: r.boxes ?? null,
    totalWeight: r.total_weight ?? "",
    tracking: {
      transporter: r.transporter ?? "",
      number: r.tracking_number ?? "",
      dispatchDate: r.dispatch_date ?? "",
      status: r.tracking_status ?? "",
      url: r.tracking_url ?? "",
    },
  };
}

export function mapCustomer(r: Row): Customer {
  return {
    id: r.id,
    name: titleCase(String(r.name ?? "")),
    phone: r.phone ?? "",
    email: r.email ?? "",
    area: r.area ? titleCase(String(r.area)) : undefined,
    city: titleCase(String(r.city ?? "")),
    state: titleCase(String(r.state ?? "")),
    since: r.since,
    notes: [...(r.customer_notes ?? [])]
      .sort((a: Row, b: Row) => b.at.localeCompare(a.at))
      .map((n: Row) => ({ id: n.id, text: n.text, at: n.at })),
  };
}

export const mapRefund = (r: Row): Refund => ({
  id: r.id,
  orderNumber: Number(r.order_number),
  amount: r.amount,
  reason: r.reason,
  note: r.note ?? "",
  at: r.at,
});

export const mapStockLog = (r: Row): StockLogEntry => ({ id: r.id, at: r.at, text: r.text, delta: r.delta });

export const mapMember = (r: Row): Member => ({
  userId: r.user_id,
  email: r.email,
  name: r.name ?? null,
  role: r.role,
  createdAt: r.created_at,
});

export function mapInvite(r: Row, now = Date.now()): Invite {
  const status: Invite["status"] = r.accepted_at
    ? "accepted"
    : r.revoked_at
      ? "revoked"
      : new Date(r.expires_at).getTime() < now
        ? "expired"
        : "pending";
  return { id: r.id, email: r.email, name: r.name ?? null, createdAt: r.created_at, expiresAt: r.expires_at, status };
}

/** Saved settings merged over the defaults so older rows keep working when new options appear. */
export function mergeSettings(saved: Row | null | undefined): Settings {
  const d = defaultSettings();
  const s = (saved ?? {}) as Partial<Settings>;
  const razorpay = { ...d.razorpay, ...(s.razorpay ?? {}) };
  const email = { ...d.email, ...(s.email ?? {}) } as Settings["email"];
  const emailjs = { ...d.email.emailjs, ...(email.emailjs ?? {}) };
  // Templates saved one-by-one: a key missing from the row falls back to the shipped default, and a
  // half-saved template keeps its default subject/body rather than sending an empty email.
  // Older rows stored HTML in `html`; that is turned into plain text so the editor always has copy it
  // can show, and the send keeps working after the switch to text bodies.
  const templates = { ...d.email.templates };
  const savedTemplates = (email.templates ?? {}) as Partial<Record<EmailTemplateKey, Partial<EmailTemplate>>>;
  for (const key of EMAIL_TEMPLATE_KEYS) {
    const t = savedTemplates[key];
    if (!t) continue;
    templates[key] = {
      enabled: t.enabled !== false,
      subject: (t.subject ?? "").trim() || d.email.templates[key].subject,
      text: (t.text ?? "").trim() || htmlToText(t.html ?? "") || d.email.templates[key].text,
    };
  }
  return {
    store: { ...d.store, ...(s.store ?? {}) },
    razorpay: {
      ...razorpay,
      hasKeySecret: Boolean(razorpay.keySecret),
      hasWebhookSecret: Boolean(razorpay.webhookSecret),
    },
    notifications: { ...d.notifications, ...(s.notifications ?? {}) },
    pages: { ...d.pages, ...(s.pages ?? {}) },
    invoice: { ...d.invoice, ...(s.invoice ?? {}) },
    exportBrochure: { ...d.exportBrochure, ...(s.exportBrochure ?? {}) },
    email: {
      ...email,
      emailjs: { ...emailjs, hasPrivateKey: Boolean(emailjs.privateKey) },
      reviewReminderDays: Number.isFinite(email.reviewReminderDays) ? email.reviewReminderDays : d.email.reviewReminderDays,
      abandonedCartHours: Number.isFinite(email.abandonedCartHours) ? email.abandonedCartHours : d.email.abandonedCartHours,
      templates,
    },
  };
}

/**
 * Settings as handed to the browser: the secrets (Razorpay key secret, webhook secret, EmailJS
 * private key) are blanked and replaced by `has*` flags, so the admin panel can say "saved" without
 * the values ever leaving the server.
 */
export function redactSettings(settings: Settings): Settings {
  return {
    ...settings,
    razorpay: {
      ...settings.razorpay,
      keySecret: "",
      webhookSecret: "",
      hasKeySecret: Boolean(settings.razorpay.keySecret),
      hasWebhookSecret: Boolean(settings.razorpay.webhookSecret),
    },
    email: {
      ...settings.email,
      emailjs: {
        ...settings.email.emailjs,
        privateKey: "",
        hasPrivateKey: Boolean(settings.email.emailjs.privateKey),
      },
    },
  };
}

/* ------------------------------------------------------------------ validation */

const bad = (message: string) => new HttpError(400, message);
const str = (v: unknown, field: string, max: number, opts: { required?: boolean } = {}) => {
  if (v === undefined || v === null) {
    if (opts.required) throw bad(`${field} is required.`);
    return "";
  }
  if (typeof v !== "string") throw bad(`${field} must be text.`);
  const t = v.trim();
  if (opts.required && !t) throw bad(`${field} is required.`);
  if (t.length > max) throw bad(`${field} must be at most ${max} characters.`);
  return t;
};
/** Like `str` but keeps surrounding whitespace and newlines (email template HTML). */
const rawText = (v: unknown, field: string, max: number) => {
  if (v === undefined || v === null) return "";
  if (typeof v !== "string") throw bad(`${field} must be text.`);
  if (v.length > max) throw bad(`${field} must be at most ${max.toLocaleString("en-IN")} characters.`);
  return v;
};
const int = (v: unknown, field: string, min: number, max: number) => {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) {
    throw bad(`${field} must be a whole number between ${min} and ${max}.`);
  }
  return v;
};

export const isAllowedImage = (u: unknown): u is string =>
  typeof u === "string" &&
  u.length < 600 &&
  ((u.startsWith("/images/") && !u.includes("..")) || u.startsWith(storagePrefix()));

export interface ProductInput {
  id?: string;
  name: string;
  price: number | null;
  originalPrice: number | null;
  packPrices: Record<string, { price: number | null; originalPrice: number | null }>;
  stock: number;
  packSize: string;
  packSizes: string[];
  packStock: Record<string, number>;
  channel: ProductChannel;
  /** Storefront pages the product appears on (at least one). */
  channels: ProductPage[];
  category: string;
  offerItems: ProductOfferItem[];
  tag: string;
  description: string;
  visible: boolean;
  images: string[];
  /** Ordered photos + video exactly as shown in the product-page slider. */
  media: ProductMedia[];
  /** First product video clip for compatibility; the ordered media list can contain more. */
  video: string;
  pack: ProductPack;
}

/** "Who can eat" / "Who should be careful": one point per line, trimmed and normalised. */
const packList = (v: unknown, field: string) => {
  if (v === undefined || v === null) return "";
  if (typeof v !== "string") throw bad(`${field} must be text.`);
  const points = v.split(/\r?\n/).map((p) => p.trim()).filter(Boolean);
  if (points.length > 15) throw bad(`${field} can have at most 15 points.`);
  if (points.some((p) => p.length > 240)) throw bad(`Each point under “${field}” must be at most 240 characters.`);
  return points.join("\n");
};

/** Validates the ordered media list, or rebuilds it from the older images + video fields. */
function parseMedia(body: Row, images: string[], video: string): ProductMedia[] {
  if (body.media === undefined || body.media === null || (Array.isArray(body.media) && body.media.length === 0)) {
    return [
      ...images.map((url) => ({ type: "image" as const, url })),
      ...(video ? [{ type: "video" as const, url: video }] : []),
    ];
  }
  if (!Array.isArray(body.media)) throw bad("Product media must be a list.");
  if (body.media.length > MAX_PRODUCT_PHOTOS + MAX_PRODUCT_VIDEOS) {
    throw bad(`A product can have at most ${MAX_PRODUCT_PHOTOS} photos and ${MAX_PRODUCT_VIDEOS} videos.`);
  }
  const media: ProductMedia[] = [];
  const seen = new Set<string>();
  for (const raw of body.media) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw bad("Each product media item must have a type and a URL.");
    const item = raw as Row;
    if (item.type !== "image" && item.type !== "video") throw bad("Product media must be photos or videos.");
    if (typeof item.url !== "string" || !isAllowedImage(item.url)) throw bad("One of the media files isn't from this store's uploads.");
    if (seen.has(item.url)) continue;
    seen.add(item.url);
    media.push({ type: item.type, url: item.url });
  }
  const imageCount = media.filter((item) => item.type === "image").length;
  const videoCount = media.filter((item) => item.type === "video").length;
  if (imageCount > MAX_PRODUCT_PHOTOS) throw bad(`A product can have at most ${MAX_PRODUCT_PHOTOS} photos.`);
  if (videoCount > MAX_PRODUCT_VIDEOS) throw bad(`A product can have at most ${MAX_PRODUCT_VIDEOS} videos.`);
  return media;
}

export function parseProduct(body: Row): ProductInput {
  const name = str(body.name, "Product name", 120, { required: true });
  let price: number | null = null;
  if (body.price !== null && body.price !== undefined && body.price !== "") price = int(body.price, "Price", 0, 10_000_000);
  let originalPrice: number | null = null;
  if (body.originalPrice !== null && body.originalPrice !== undefined && body.originalPrice !== "")
    originalPrice = int(body.originalPrice, "Original price", 0, 10_000_000);
  const stock = int(body.stock ?? 0, "Stock", 0, 1_000_000);
  const rawSizes: unknown[] = Array.isArray(body.packSizes) ? body.packSizes : [body.packSize];
  if (rawSizes.length > 8) throw bad("A product can have at most 8 pack sizes.");
  if (rawSizes.some((s) => s !== undefined && s !== null && typeof s !== "string"))
    throw bad("Pack sizes must be text labels, e.g. 200 g.");
  if (rawSizes.some((s) => typeof s === "string" && s.trim().length > 40))
    throw bad("Each pack size must be at most 40 characters.");
  const packSizes = cleanPackSizes(rawSizes.filter((s): s is string => typeof s === "string"));
  const rawPackPrices = body.packPrices;
  if (rawPackPrices !== undefined && rawPackPrices !== null &&
      (typeof rawPackPrices !== "object" || Array.isArray(rawPackPrices))) {
    throw bad("Pack prices must map pack sizes to their selling and original prices.");
  }
  const packPrices: ProductInput["packPrices"] = {};
  for (const size of packSizes.length ? packSizes : [""]) {
    const saved = (rawPackPrices as Record<string, unknown> | undefined)?.[size];
    if (saved !== undefined && (saved === null || typeof saved !== "object" || Array.isArray(saved)))
      throw bad(`Prices for ${size || "pack"} must include selling and original price values.`);
    const values = saved as Row | undefined;
    const rawPrice = values && "price" in values ? values.price : price;
    const rawOriginal = values && "originalPrice" in values ? values.originalPrice : originalPrice;
    const packPrice = rawPrice === null || rawPrice === undefined || rawPrice === "" ? null : int(rawPrice, `Selling price for ${size || "pack"}`, 0, 10_000_000);
    const packOriginal = rawOriginal === null || rawOriginal === undefined || rawOriginal === "" ? null : int(rawOriginal, `Original price for ${size || "pack"}`, 0, 10_000_000);
    if (packOriginal != null && packPrice == null) throw bad(`Add a selling price for ${size || "pack"} along with its original price.`);
    if (packOriginal != null && packPrice != null && packOriginal < packPrice)
      throw bad(`Original price for ${size || "pack"} can't be lower than its selling price.`);
    packPrices[size] = { price: packPrice, originalPrice: packOriginal };
  }
  price = packPrices[packSizes[0] ?? ""]?.price ?? null;
  originalPrice = packPrices[packSizes[0] ?? ""]?.originalPrice ?? null;

  // Parse packStock: a JSON object mapping pack size to quantity
  const packStock: Record<string, number> = {};
  if (body.packStock !== undefined && body.packStock !== null) {
    if (typeof body.packStock !== "object" || body.packStock === null || Array.isArray(body.packStock)) {
      throw bad("Pack stock must be an object mapping pack sizes to quantities.");
    }
    for (const [key, value] of Object.entries(body.packStock)) {
      if (typeof key !== "string" || key.trim().length > 40) {
        throw bad("Pack size keys must be text labels of at most 40 characters.");
      }
      const qty = int(value, `Stock for ${key}`, 0, 1_000_000);
      packStock[key.trim()] = qty;
    }
  }
  // Which pages the product appears on. Old callers only sent `channel`, where ecommerce meant
  // the shop + distributor pages and export meant the export page only.
  if (body.channels !== undefined && !Array.isArray(body.channels)) throw bad("Choose which pages the product appears on.");
  const pages: ProductPage[] = Array.isArray(body.channels)
    ? Array.from(new Set(body.channels.filter((p: unknown): p is ProductPage => p === "ecommerce" || p === "distributors" || p === "export")))
    : body.channel === "export"
      ? ["export"]
      : ["ecommerce", "distributors"];
  if (!pages.length) throw bad("Choose at least one page for the product.");
  const category = str(body.category, "Product category", 100);
  if (body.offerItems !== undefined && !Array.isArray(body.offerItems)) throw bad("Combo products must be a list.");
  const rawOfferItems = Array.isArray(body.offerItems) ? body.offerItems : [];
  if (rawOfferItems.length > 20) throw bad("A combo can contain at most 20 products.");
  const offerItems: ProductOfferItem[] = rawOfferItems.map((raw: unknown, index: number) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw bad(`Combo product ${index + 1} isn't valid.`);
    const item = raw as Row;
    if (item.reserveStock !== undefined && typeof item.reserveStock !== "boolean") {
      throw bad(`Stock reservation for combo product ${index + 1} must be on or off.`);
    }
    if (item.stockMode !== undefined && !["full", "custom", "none"].includes(item.stockMode)) {
      throw bad(`Stock option for combo product ${index + 1} is invalid.`);
    }
    const stockMode = item.stockMode ?? (item.reserveStock === true ? "custom" : "none");
    return {
      productId: str(item.productId, `Combo product ${index + 1}`, 80, { required: true }),
      name: str(item.name, `Combo product ${index + 1} name`, 120, { required: true }),
      quantity: int(item.quantity, `Quantity for combo product ${index + 1}`, 1, 1000),
      packSize: str(item.packSize, `Pack size for combo product ${index + 1}`, 40),
      stockMode,
      reserveStock: stockMode === "full" || stockMode === "custom",
    };
  });
  if (offerItems.length === 1) throw bad("Add at least two products to make a combo.");
  if (new Set(offerItems.map((item) => item.productId)).size !== offerItems.length) {
    throw bad("Each product can only be added to a combo once.");
  }
  // `channel` keeps its old meaning for stock and checkout: "export" = never sold online.
  const channel: ProductChannel = pages.includes("ecommerce") ? "ecommerce" : "export";
  const images = body.images ?? [];
  if (!Array.isArray(images) || images.length > MAX_PRODUCT_PHOTOS) {
    throw bad(`A product can have at most ${MAX_PRODUCT_PHOTOS} photos.`);
  }
  if (!images.every(isAllowedImage)) throw bad("One of the photos isn't from this store's uploads.");
  const video = str(body.video, "Video", 600);
  if (video && !isAllowedImage(video)) throw bad("The video isn't from this store's uploads.");
  const media = parseMedia(body, images as string[], video);
  const mediaImages = media.filter((item) => item.type === "image").map((item) => item.url);
  const mediaVideo = media.find((item) => item.type === "video")?.url ?? "";
  if (typeof body.visible !== "boolean") throw bad("Visibility must be on or off.");
  if (body.visible && pages.includes("ecommerce") && Object.entries(packPrices).some(([, value]) => value.price == null))
    throw bad("Add a selling price for every pack size before making the product visible.");
  let id: string | undefined;
  if (body.id !== undefined && body.id !== null) {
    if (typeof body.id !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(body.id) || body.id.length > 80) throw bad("Invalid product id.");
    id = body.id;
  }
  return {
    id,
    name,
    price,
    originalPrice,
    packPrices,
    stock,
    packSize: packSizes[0] ?? "",
    packSizes,
    packStock,
    channel,
    channels: pages,
    category,
    offerItems,
    tag: str(body.tag, "Tag", 30),
    description: str(body.description, "Description", 2000),
    visible: body.visible,
    images: mediaImages,
    media,
    video: mediaVideo,
    pack: {
      // Switch on unless the admin turned it off; individual blank boxes simply hide that card.
      enabled: body.pack?.enabled !== false,
      ingredients: str(body.pack?.ingredients, "Ingredients", 600),
      benefits: str(body.pack?.benefits, "Benefits", 1200),
      howToUse: str(body.pack?.howToUse, "How to use", 2000),
      whoCanEat: packList(body.pack?.whoCanEat, "Who can eat"),
      whoShouldBeCareful: packList(body.pack?.whoShouldBeCareful, "Who should be careful"),
      // Set by the full product form so a cleared box stays cleared instead of falling back to the guide.
      customized: body.pack?.customized === true,
    },
  };
}

export const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "product";

export function skuFor(name: string, packSize: string, current: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length || !packSize.trim()) return current;
  const code = words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[words.length - 1][0];
  const m = /([\d.]+)\s*(kg|g)?/i.exec(packSize);
  const size = m ? Math.round(parseFloat(m[1]) * (m[2]?.toLowerCase() === "kg" ? 1000 : 1)) : 0;
  return `MEB-${code.toUpperCase()}-${size || packSize.replace(/\W/g, "").toUpperCase()}`;
}

/** 12-digit barcodes step by 7 from the highest existing one, matching the printed label sheet. */
export function nextBarcode(existing: (string | null)[]) {
  const nums = existing.map((b) => Number(b)).filter((n) => Number.isFinite(n) && n > 0);
  return String((nums.length ? Math.max(...nums) : 890123450010) + 7);
}

export function parseSettings(body: Row, current?: Settings | null): Settings {
  const d = defaultSettings();
  const s = (body.settings ?? body) as Row;
  const store = (s.store ?? {}) as Row;
  const rz = (s.razorpay ?? {}) as Row;
  const nt = (s.notifications ?? {}) as Row;
  const pg = (s.pages ?? {}) as Row;
  const iv = (s.invoice ?? {}) as Row;
  const eb = (s.exportBrochure ?? {}) as Row;
  const em = (s.email ?? {}) as Row;
  const ej = (em.emailjs ?? {}) as Row;
  const email = str(store.email, "Store email", 200, { required: true });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad("Enter a valid store email address.");
  const numberFormat = str(iv.numberFormat, "Invoice number format", 20, { required: true });
  if (!/^[A-Za-z0-9\-_/]*0+$/.test(numberFormat)) throw bad("Invoice number format must end in zeros, e.g. MEB-0000.");
  const bool = (v: unknown, f: boolean) => (typeof v === "boolean" ? v : f);
  let logo: string | null = null;
  if (iv.logo !== null && iv.logo !== undefined) {
    if (!isAllowedImage(iv.logo)) throw bad("The logo isn't from this store's uploads.");
    logo = iv.logo;
  }
  let exportBrochure: Settings["exportBrochure"] = { url: null, fileName: "", uploadedAt: null };
  if (eb.url !== null && eb.url !== undefined && eb.url !== "") {
    if (!isAllowedImage(eb.url)) throw bad("The export brochure isn't from this store's uploads.");
    exportBrochure = {
      url: eb.url,
      fileName: str(eb.fileName, "Brochure file name", 200) || "magna-eco-bites-export-brochure.pdf",
      uploadedAt: typeof eb.uploadedAt === "string" && eb.uploadedAt.length <= 40 ? eb.uploadedAt : null,
    };
  }
  const mode = rz.mode === "Test" ? "Test" : "Live";

  // Secrets are never sent back to the browser, so a blank field means "keep what's saved".
  // `clearSecrets: ["razorpayKeySecret", …]` is the explicit way to wipe one.
  const cleared = new Set(
    (Array.isArray(s.clearSecrets) ? s.clearSecrets : []).filter((v: unknown): v is string => typeof v === "string"),
  );
  const secret = (value: unknown, field: string, existing: string, clearedKey: string) => {
    const typed = str(value, field, 200);
    if (typed) return typed;
    return cleared.has(clearedKey) ? "" : existing;
  };

  const keySecret = secret(rz.keySecret, "Razorpay key secret", current?.razorpay.keySecret ?? "", "razorpayKeySecret");
  const webhookSecret = secret(
    rz.webhookSecret,
    "Razorpay webhook secret",
    current?.razorpay.webhookSecret ?? "",
    "razorpayWebhookSecret",
  );
  const privateKey = secret(ej.privateKey, "EmailJS private key", current?.email.emailjs.privateKey ?? "", "emailjsPrivateKey");

  // Email templates: only keys the client sends are replaced; the typed message keeps its whitespace.
  const templates = { ...d.email.templates };
  const savedTemplates = (current?.email.templates ?? d.email.templates) as Record<EmailTemplateKey, EmailTemplate>;
  for (const key of EMAIL_TEMPLATE_KEYS) {
    templates[key] = { ...savedTemplates[key] };
  }
  const incoming = (em.templates ?? {}) as Row;
  for (const key of EMAIL_TEMPLATE_KEYS) {
    const t = incoming[key] as Row | undefined;
    if (!t || typeof t !== "object") continue;
    const subject = rawText(t.subject, "Email subject", 200).trim();
    const text = rawText(t.text, "Email message", 12_000).trim();
    templates[key] = {
      enabled: bool(t.enabled, true),
      subject: subject || d.email.templates[key].subject,
      text: text || d.email.templates[key].text,
    };
  }

  return {
    store: {
      name: str(store.name, "Store name", 120, { required: true }),
      owner: str(store.owner, "Owner", 120),
      address: str(store.address, "Address", 300),
      phone: str(store.phone, "Phone", 30),
      email,
      gstin: str(store.gstin, "GSTIN", 30),
      udyam: str(store.udyam, "Udyam number", 30),
    },
    razorpay: {
      mode,
      upi: bool(rz.upi, d.razorpay.upi),
      cards: bool(rz.cards, d.razorpay.cards),
      netbanking: bool(rz.netbanking, d.razorpay.netbanking),
      cod: bool(rz.cod, d.razorpay.cod),
      payoutAccount: str(rz.payoutAccount, "Payout account", 60),
      enabled: bool(rz.enabled, false),
      keyId: str(rz.keyId, "Razorpay key id", 120),
      keySecret,
      webhookSecret,
      hasKeySecret: Boolean(keySecret),
      hasWebhookSecret: Boolean(webhookSecret),
    },
    notifications: {
      newOrder: bool(nt.newOrder, true),
      lowStock: bool(nt.lowStock, true),
      orderEmail: bool(nt.orderEmail, true),
      whatsapp: bool(nt.whatsapp, false),
      reviewReminder: bool(nt.reviewReminder, true),
      abandonedCart: bool(nt.abandonedCart, true),
    },
    pages: {
      ecommerce: bool(pg.ecommerce, d.pages.ecommerce),
      distributors: bool(pg.distributors, d.pages.distributors),
      export: bool(pg.export, d.pages.export),
    },
    invoice: { footer: str(iv.footer, "Invoice footer", 400), numberFormat, logo },
    exportBrochure,
    email: {
      enabled: bool(em.enabled, false),
      emailjs: {
        serviceId: str(ej.serviceId, "EmailJS service ID", 120),
        templateId: str(ej.templateId, "EmailJS template ID", 120),
        publicKey: str(ej.publicKey, "EmailJS public key", 200),
        privateKey,
        hasPrivateKey: Boolean(privateKey),
        fromName: str(ej.fromName, "Sender name", 120) || d.email.emailjs.fromName,
      },
      reviewReminderDays: int(em.reviewReminderDays ?? d.email.reviewReminderDays, "Review reminder days", 1, 90),
      abandonedCartHours: int(em.abandonedCartHours ?? d.email.abandonedCartHours, "Abandoned cart hours", 1, 720),
      templates,
    },
  };
}

export { bad, int, str };

/* ------------------------------------------------------------ admin orders */

export type OrderPaymentMode = "paid" | "cod" | "pending" | "advance";

export interface OrderInput {
  kind: "normal" | "bulk";
  name: string;
  phone: string;
  email: string;
  business_name: string;
  gst_number: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  note: string;
  shipping: number;
  discount: number;
  delivery_charge: number;
  boxes: number | null;
  total_weight: string;
  transporter: string;
  tracking_number: string;
  dispatch_date: string;
  tracking_status: string;
  tracking_url: string;
  payment_mode: OrderPaymentMode;
  method: string;
  amount_paid: number;
  items: { product_id: string | null; name: string; pack_size: string; qty: number; price: number }[];
}

const MODES: OrderPaymentMode[] = ["paid", "cod", "pending", "advance"];
const METHODS = ["UPI", "Cash", "Card", "NetBanking", "Other"];

/** Body of "+ Add" / "Edit" order (Admin → Orders), checked before it reaches admin_save_order(). */
export function parseOrder(body: Row, editing: boolean): OrderInput {
  const kind = body.kind === "bulk" ? "bulk" : body.kind === "normal" ? "normal" : null;
  if (!kind) throw bad("Choose Normal or Bulk order.");
  const email = str(body.email, "Email", 160).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad("Enter a valid email address.");
  const phone = str(body.phone, "Phone", 20, { required: true });
  if (phone.replace(/\D/g, "").length < 10) throw bad("Enter a valid phone number (at least 10 digits).");
  const pincode = str(body.pincode, "Pincode", 6);
  if (pincode && !/^\d{6}$/.test(pincode)) throw bad("Pincode must be 6 digits.");
  const gst = str(body.gst_number, "GST number", 15).toUpperCase();
  if (gst && !/^[0-9A-Z]{15}$/.test(gst)) throw bad("GST number must be 15 letters and digits.");

  if (!Array.isArray(body.items) || body.items.length === 0) throw bad("Add at least one product.");
  if (body.items.length > 50) throw bad("An order can have at most 50 products.");
  const items = body.items.map((raw: unknown, i: number) => {
    const it = (raw ?? {}) as Row;
    const productId = it.product_id === null || it.product_id === undefined || it.product_id === "" ? null : it.product_id;
    if (productId !== null && (typeof productId !== "string" || productId.length > 80)) throw bad(`Product ${i + 1} isn't valid.`);
    if (productId === null && !editing) throw bad(`Choose a product for line ${i + 1}.`);
    return {
      product_id: productId as string | null,
      name: str(it.name, `Product ${i + 1} name`, 120, { required: productId === null }),
      pack_size: str(it.pack_size, `Product ${i + 1} pack`, 40),
      qty: int(it.qty, `Quantity of product ${i + 1}`, 1, 100_000),
      price: int(it.price, `Price of product ${i + 1}`, 0, 10_000_000),
    };
  });
  const shipping = int(body.shipping ?? 0, kind === "bulk" ? "Freight" : "Shipping", 0, 1_000_000);
  const discount = int(body.discount ?? 0, "Discount", 0, 10_000_000);
  const deliveryCharge = int(body.delivery_charge ?? 0, "Delivery charge", 0, 1_000_000);
  const total = shipping + deliveryCharge - discount + items.reduce((s: number, i: { qty: number; price: number }) => s + i.qty * i.price, 0);
  if (total < 0) throw bad("The discount can't be more than the order total.");

  // Parcels and manual tracking (bulk orders only).
  const boxes = body.boxes === null || body.boxes === undefined || body.boxes === "" ? null : int(body.boxes, "Boxes / parcels", 0, 10_000);
  const dispatchDate = str(body.dispatch_date, "Dispatch date", 10);
  if (dispatchDate && (!/^\d{4}-\d{2}-\d{2}$/.test(dispatchDate) || Number.isNaN(Date.parse(dispatchDate)))) throw bad("Choose a valid dispatch date.");
  const trackingStatus = str(body.tracking_status, "Tracking status", 30);
  if (trackingStatus && !(TRACKING_STATUSES as readonly string[]).includes(trackingStatus)) throw bad("Choose a tracking status from the list.");
  const trackingUrl = str(body.tracking_url, "Tracking link", 300);
  if (trackingUrl && !/^https?:\/\/[^\s]+\.[^\s]+/i.test(trackingUrl)) throw bad("The tracking link must start with https://");

  const mode = body.payment_mode as OrderPaymentMode;
  if (!MODES.includes(mode)) throw bad("Choose how the order is paid.");
  const method = mode === "cod" ? "Cash" : METHODS.includes(body.method) ? body.method : "Other";
  const amountPaid = mode === "advance" ? int(body.amount_paid, "Advance received", 1, 10_000_000) : 0;
  if (mode === "advance" && amountPaid >= total) throw bad("The advance must be less than the order total. Choose Fully paid instead.");

  return {
    kind,
    name: str(body.name, kind === "bulk" ? "Contact person" : "Customer name", 120, { required: true }),
    phone,
    email,
    business_name: kind === "bulk" ? str(body.business_name, "Business name", 120, { required: true }) : "",
    gst_number: kind === "bulk" ? gst : "",
    address: str(body.address, "Address", 300),
    city: str(body.city, "City", 80),
    state: str(body.state, "State", 80),
    pincode,
    note: str(body.note, "Note", 500),
    shipping,
    discount,
    delivery_charge: deliveryCharge,
    boxes: kind === "bulk" ? boxes : null,
    total_weight: kind === "bulk" ? str(body.total_weight, "Total weight", 20) : "",
    transporter: kind === "bulk" ? str(body.transporter, "Transporter", 80) : "",
    tracking_number: kind === "bulk" ? str(body.tracking_number, "Tracking / LR number", 60) : "",
    dispatch_date: kind === "bulk" ? dispatchDate : "",
    tracking_status: kind === "bulk" ? trackingStatus : "",
    tracking_url: kind === "bulk" ? trackingUrl : "",
    payment_mode: mode,
    method,
    amount_paid: amountPaid,
    items,
  };
}

/** Turns admin_save_order() errors into messages for the admin. */
export function orderSaveError(e: { code?: string; message?: string } | null): HttpError {
  const m = e?.message ?? "";
  if (m.startsWith("insufficient_stock:")) return new HttpError(409, `Not enough stock for ${m.slice(19)}. Lower the quantity or add stock in Products & Stock.`);
  if (m.startsWith("insufficient_pack_stock:"))
    return new HttpError(409, `Not enough stock for ${m.slice("insufficient_pack_stock:".length)}. Lower the quantity or add stock in Products & Stock.`);
  if (m.startsWith("unknown_product:")) return new HttpError(409, "One of the products no longer exists. Remove it and try again.");
  if (m.includes("order_not_found")) return new HttpError(404, "That order no longer exists.");
  if (m.includes("invalid_advance")) return new HttpError(400, "The advance must be more than ₹0 and less than the order total.");
  if (m.includes("invalid_discount")) return new HttpError(400, "The discount can't be more than the order total.");
  if (m.includes("not_admin")) return new HttpError(403, "You don't have permission to do that.");
  if (/(_required|invalid_)/.test(m)) return new HttpError(400, "Some of the order details are missing or not valid.");
  return dbError(e);
}
