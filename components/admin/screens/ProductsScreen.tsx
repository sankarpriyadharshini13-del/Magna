"use client";

import { useEffect, useRef, useState } from "react";
import { downloadXlsx } from "@/lib/admin/excel";
import { fmtDateTime, fmtTime, initials } from "@/lib/admin/format";
import { compressImage } from "@/lib/admin/image";
import { LOW_STOCK, productOrder, productStatus } from "@/lib/admin/logic";
import { PRODUCT_COLORS } from "@/lib/admin/defaults";
import { useAdminData } from "@/lib/admin/store";
import type { AdminProduct } from "@/lib/admin/types";
import { cleanPackSizes } from "@/lib/pack";
import { normalizeProductCategory } from "@/lib/productCategories";
import { availablePackStock, availableStock } from "@/lib/stock";
import { formatInr } from "@/lib/format";
import { MAX_PRODUCT_PHOTOS, MAX_PRODUCT_VIDEOS } from "@/types";
import type { ProductMedia, ProductOfferItem, ProductPage } from "@/types";
import SelectDropdown from "@/components/ui/SelectDropdown";
import { Badge, ConfirmModal, Modal, Toggle, Topbar } from "../ui";
import ProductPreviewCard from "./ProductPreviewCard";

const MAX_PACK_SIZES = 8;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
const MAX_PARALLEL_MEDIA_UPLOADS = 3;

type VisibilityFilter = "all" | "live" | "hidden";
type StockFilter = "all" | "in" | "low" | "out";

const PAGES: { id: ProductPage; title: string; blurb: string }[] = [
  {
    id: "ecommerce",
    title: "Ecommerce",
    blurb: "The shop, sold online with stock and prices.",
  },
  {
    id: "distributors",
    title: "Distributors",
    blurb: "The distributor enquiry catalogue on /distributors.",
  },
  {
    id: "export",
    title: "Export",
    blurb: "The export enquiry catalogue on /export, with no online checkout.",
  },
];

interface Draft {
  name: string;
  packPrices: Record<string, { price: string; originalPrice: string }>;
  /** Pages the product is shown on. One, two or all three. */
  pages: ProductPage[];
  /** Every pack size the product is sold in; the first one is the default on the shop. */
  packSizes: string[];
  /** Stock quantity per pack size, e.g. {"200 g": "50", "500 g": "30"}. */
  packStock: Record<string, string>;
  category: string;
  offerItems: ProductOfferItem[];
  tag: string;
  description: string;
  /** "Know your pack" block — optional, shown on the product page when switched on. */
  packEnabled: boolean;
  packIngredients: string;
  packBenefits: string;
  packHowToUse: string;
  packWhoCanEat: string;
  packWhoShouldBeCareful: string;
  visible: boolean;
  /** Ordered photos + video exactly as they appear in the product-page slider. */
  media: ProductMedia[];
}

interface OfferComponentDraft {
  name: string;
  packSizes: string[];
  quantity: string;
}

interface OfferStockPrompt {
  index: number;
  productId: string;
  packSize: string;
  mode: "custom" | null;
  customQuantity: string;
}

const toDraft = (p: AdminProduct | null): Draft => {
  // The form shows exactly what is saved for the product — nothing is pre-filled from bundled copy.
  const saved = p?.pack;
  const offerSize = p?.offerItems?.[0]?.packSize ?? "";
  const sizes = p
    ? offerSize
      ? [offerSize]
      : (p.packSizes.length ? p.packSizes : [p.packSize].filter(Boolean))
    : [];
  // Initialize packStock from product data or empty object
  const packStock: Record<string, string> = {};
  if (p?.packStock) {
    for (const [size, qty] of Object.entries(p.packStock)) {
      packStock[size] = String(qty);
    }
    if (offerSize && p.packStock[""] !== undefined && p.packStock[offerSize] === undefined) {
      packStock[offerSize] = String(p.packStock[""]);
    }
  }
  const packPrices: Draft["packPrices"] = {};
  for (const size of sizes.length ? sizes : [""]) {
    const savedPrice = p?.packPrices?.[size] ?? p?.packPrices?.[""] ?? { price: p?.price ?? null, originalPrice: p?.originalPrice ?? null };
    packPrices[size] = {
      price: savedPrice.price != null ? String(savedPrice.price) : "",
      originalPrice: savedPrice.originalPrice != null ? String(savedPrice.originalPrice) : "",
    };
  }
  return {
    name: p?.name ?? "",
    packPrices,
    pages: p?.channels?.length ? p.channels : p?.channel === "export" ? ["export"] : ["ecommerce", "distributors"],
    packSizes: sizes.length ? sizes : [""],
    packStock,
    category: p ? normalizeProductCategory(p.category) : "",
    offerItems: p?.offerItems ?? [],
    tag: p?.tag ?? "",
    description: p?.description ?? "",
    // New products start with the block off; existing ones keep whatever was saved.
    packEnabled: saved?.enabled ?? false,
    packIngredients: saved?.ingredients ?? "",
    packBenefits: saved?.benefits ?? "",
    packHowToUse: saved?.howToUse ?? "",
    packWhoCanEat: saved?.whoCanEat ?? "",
    packWhoShouldBeCareful: saved?.whoShouldBeCareful ?? "",
    visible: p?.visible ?? false,
    media: p?.media?.length
      ? p.media
      : [
          ...(p?.images ?? []).map((url) => ({ type: "image" as const, url })),
          ...(p?.video ? [{ type: "video" as const, url: p.video }] : []),
        ],
  };
};

/** Every word typed must appear somewhere on the product (name, SKU, barcode, tag, description or pack). */
function matchesProduct(p: AdminProduct, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = [
    p.name,
    p.sku,
    p.barcode,
    p.category,
    p.tag,
    p.description,
    p.packSize,
    ...p.packSizes,
    ...Object.keys(p.packPrices ?? {}),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  const compact = haystack.replace(/\s+/g, "");
  return q.split(/\s+/).every((token) => haystack.includes(token) || compact.includes(token.replace(/\s+/g, "")));
}

export default function ProductsScreen() {
  const { data, mutate, patchData, uploadImage, uploadVideo, toast, lastSync } = useAdminData();
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({ done: 0, total: 0 });
  /** null = no panel; "new" = Add new product; otherwise the product being edited. */
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** Which catalogue landing box is open. */
  const [channel, setChannel] = useState<ProductPage>("ecommerce");
  const [query, setQuery] = useState("");
  const [visibility, setVisibility] = useState<VisibilityFilter>("live");
  const [stockFilter, setStockFilter] = useState<StockFilter>("all");
  const [offerMode, setOfferMode] = useState(false);
  const [newOfferComponent, setNewOfferComponent] = useState<OfferComponentDraft | null>(null);
  const [newOfferComponentSaving, setNewOfferComponentSaving] = useState(false);
  const [offerStockPrompt, setOfferStockPrompt] = useState<OfferStockPrompt | null>(null);
  const isNew = selectedId === "new";
  const product = data.products.find((p) => p.id === selectedId) ?? null;
  const isOffer = offerMode || Boolean(product?.offerItems.length);
  const lockedOfferComponents = !isNew && Boolean(product?.offerItems.length);

  const [draft, setDraft] = useState<Draft>(() => toDraft(product));
  const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>({});
  const [position, setPosition] = useState("");
  const [modal, setModal] = useState<null | "remove" | "preview">(null);
  /** Product waiting for the "Hide or remove permanently?" popup when unchecking its last page. */
  const [lastPageTarget, setLastPageTarget] = useState<{
    product: AdminProduct;
    page: ProductPage;
    choosingPages?: boolean;
    selectedPages?: ProductPage[];
  } | null>(null);
  const [over, setOver] = useState(false);
  const [mediaDraggingIndex, setMediaDraggingIndex] = useState<number | null>(null);
  const [mediaDragOverIndex, setMediaDragOverIndex] = useState<number | null>(null);
  /** Product id being dragged and the row it is currently hovering over. */
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  /** Optimistic order while the drag-and-drop reorder is being saved. */
  const [orderPreview, setOrderPreview] = useState<string[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  /** Opens the Edit product panel for a product and brings it into view. */
  const openEdit = (id: string) => {
    const editing = data.products.find((p) => p.id === id) ?? null;
    setSelectedId(id);
    setOfferMode(Boolean(editing?.offerItems.length));
    setNewOfferComponent(null);
    setDraft(toDraft(editing));
    if (editing) {
      const pages = editing.channels.length ? editing.channels : (["ecommerce"] as ProductPage[]);
      const target = pages.includes(channel) ? channel : pages[0];
      setChannel(target);
      const pos = data.products.filter((p) => p.channels.includes(target)).sort(productOrder).findIndex((p) => p.id === id) + 1;
      setPosition(String(pos));
    }
    setErrors({});
    requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  };
  const closePanel = () => {
    setSelectedId(null);
    setOfferMode(false);
    setNewOfferComponent(null);
    setNewOfferComponentSaving(false);
  };

  const startNew = (target: ProductPage = channel, asOffer = false) => {
    setSelectedId("new");
    setOfferMode(asOffer);
    setNewOfferComponent(null);
    setDraft({
      ...toDraft(null),
      pages: [target],
      offerItems: asOffer ? [{ productId: "", name: "", quantity: 1, packSize: "" }] : [],
    });
    setChannel(target);
    setErrors({});
    setPosition("");
    requestAnimationFrame(() => {
      panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      document.getElementById("pf-name")?.focus();
    });
  };

  const componentProducts = data.products.filter((candidate) =>
    candidate.offerItems.length === 0 &&
    (candidate.visible || draft.offerItems.some((item) => item.productId === candidate.id)),
  );
  const offerAvailability = draft.offerItems.map((item) => {
    const selected = data.products.find((candidate) => candidate.id === item.productId);
    const available = selected ? availablePackStock(selected, item.packSize) ?? 0 : 0;
    return {
      item,
      selected,
      available,
    };
  });
  const promptProduct = offerStockPrompt
    ? data.products.find((candidate) => candidate.id === offerStockPrompt.productId) ?? null
    : null;
  const promptAvailable = promptProduct
    ? availablePackStock(promptProduct, offerStockPrompt?.packSize ?? promptProduct.packSize) ?? 0
    : 0;

  const applyOfferStockChoice = (mode: "full" | "custom", customQuantity?: number) => {
    if (!offerStockPrompt) return;
    const selected = data.products.find((candidate) => candidate.id === offerStockPrompt.productId);
    if (!selected) return;
    const available = availablePackStock(selected, offerStockPrompt.packSize) ?? 0;
    const quantity = mode === "full" ? available : customQuantity;
    if (!quantity || !Number.isInteger(quantity) || quantity < 1 || quantity > available) {
      toast(`Enter a whole number from 1 to ${available}.`, "error");
      return;
    }
    const next = [...draft.offerItems];
    next[offerStockPrompt.index] = {
      ...next[offerStockPrompt.index],
      quantity,
      stockMode: mode,
      reserveStock: true,
    };
    set("offerItems", next);
    setOfferStockPrompt(null);
  };

  const openOfferStockPrompt = (index: number, productId: string) => {
    const selected = data.products.find((candidate) => candidate.id === productId);
    if (!selected) return;
    const packSize = selected.packSizes.find(Boolean) ?? selected.packSize ?? "";
    setOfferStockPrompt({ index, productId, packSize, mode: null, customQuantity: "1" });
  };
  const startNewOfferComponent = () => {
    if (busy || !isOffer || draft.offerItems.length >= 20) return;
    setNewOfferComponent({
      name: "",
      packSizes: [""],
      quantity: "1",
    });
  };
  const updateNewOfferComponent = (updates: Partial<OfferComponentDraft>) =>
    setNewOfferComponent((current) => current && ({ ...current, ...updates }));

  const addNewOfferComponent = async () => {
    if (!newOfferComponent || newOfferComponentSaving || !isOffer) return;
    const name = newOfferComponent.name.trim();
    const enteredPackSizes = newOfferComponent.packSizes.map((size) => size.trim()).filter(Boolean);
    const packSizes = cleanPackSizes(enteredPackSizes);
    const quantity = Number(newOfferComponent.quantity);
    const packSize = packSizes[0];

    if (!name) return toast("Enter the new combo product name.", "error");
    if (!packSizes.length) return toast("Add at least one pack size for this combo product.", "error");
    if (packSizes.length !== enteredPackSizes.length) return toast("Pack sizes must be unique and there can be at most 8.", "error");
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) {
      return toast("Combo quantity must be a whole number between 1 and 1,000.", "error");
    }

    const packPrices = Object.fromEntries(packSizes.map((size) => [size, { price: null, originalPrice: null }]));
    setNewOfferComponentSaving(true);
    const result = await mutate<{ product: AdminProduct }>(
      "/api/admin/products",
      "POST",
      {
        name,
        category: "",
        offerItems: [],
        price: null,
        originalPrice: null,
        packPrices,
        stock: 0,
        packSize: packSizes[0],
        packSizes,
        packStock: {},
        channels: draft.pages,
        tag: "",
        description: "",
        pack: {
          enabled: false,
          ingredients: "",
          benefits: "",
          howToUse: "",
          whoCanEat: "",
          whoShouldBeCareful: "",
          customized: true,
        },
        visible: false,
        images: [],
        video: "",
        media: [],
      },
      (data) => `“${data.product.name}” was added as a hidden combo product.`,
    );
    setNewOfferComponentSaving(false);
    if (!result.ok || !result.data) return;

    const saved = result.data.product;
    setDraft((current) => ({
      ...current,
      offerItems: [
        ...current.offerItems,
        { productId: saved.id, name: saved.name, quantity, packSize, stockMode: "none", reserveStock: false },
      ],
    }));
    setNewOfferComponent(null);
  };

  // The panel refreshes its data every 60 s in the background. The draft is only filled when a
  // product is opened (or after a save), so typing and the Know your pack switch survive refreshes.

  const listed = data.products.filter((p) => p.channels.includes(channel)).sort(productOrder);
  const live = listed.filter((p) => p.visible);
  const drafts = listed.length - live.length;
  // Only products sold online carry stock alerts and stock KPIs.
  const shop = data.products.filter((p) => p.visible && p.channels.includes("ecommerce"));
  const stockOf = (p: AdminProduct) => availableStock(p) ?? 0;
  const low = shop.filter((p) => stockOf(p) > 0 && stockOf(p) <= LOW_STOCK);
  const out = shop.filter((p) => stockOf(p) <= 0);
  const units = shop.reduce((s, p) => s + stockOf(p), 0);
  const alerts = shop.filter((p) => stockOf(p) <= LOW_STOCK);
  const activeChannel = PAGES.find((c) => c.id === channel) ?? PAGES[0];

  /** Optimistic drag order, so a dropped row moves immediately while the save runs. */
  const orderedListed = orderPreview
    ? [...listed].sort((a, b) => {
        const ai = orderPreview.indexOf(a.id);
        const bi = orderPreview.indexOf(b.id);
        return (ai === -1 ? Number.MAX_SAFE_INTEGER : ai) - (bi === -1 ? Number.MAX_SAFE_INTEGER : bi);
      })
    : listed;

  // Once the refreshed data matches the optimistic order, drop the preview.
  useEffect(() => {
    if (!orderPreview) return;
    if (listed.length === orderPreview.length && listed.every((p, i) => p.id === orderPreview[i])) {
      setOrderPreview(null);
    }
  }, [listed, orderPreview]);

  /** Catalogue rows after the search box and the visibility / stock filters. */
  const filtered = orderedListed.filter((p) => {
    if (!matchesProduct(p, query)) return false;
    if (visibility === "live" && !p.visible) return false;
    if (visibility === "hidden" && p.visible) return false;
    if (stockFilter !== "all") {
      // Export / distributor-only items are enquiry-only, so they have no shop stock state.
      if (!p.channels.includes("ecommerce")) return false;
      const stock = stockOf(p);
      if (stockFilter === "out" && stock > 0) return false;
      if (stockFilter === "low" && !(stock > 0 && stock <= LOW_STOCK)) return false;
      if (stockFilter === "in" && stock <= LOW_STOCK) return false;
    }
    return true;
  });
  /** Display position inside the whole catalogue, so filtered rows keep their real position. */
  const positions = new Map(orderedListed.map((p, index) => [p.id, index + 1]));
  const filtering = Boolean(query.trim()) || visibility !== "all" || stockFilter !== "all";
  const clearProductFilters = () => {
    setQuery("");
    setVisibility("all");
    setStockFilter("all");
  };

  /** Drag-and-drop row reorder: the dragged row takes the target row's position. */
  const reorderProducts = async (draggedId: string, targetId: string) => {
    if (!draggedId || draggedId === targetId) return;
    const next = [...orderedListed];
    const from = next.findIndex((p) => p.id === draggedId);
    const to = next.findIndex((p) => p.id === targetId);
    if (from < 0 || to < 0) return;
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    const ids = next.map((p) => p.id);
    setOrderPreview(ids);
    const res = await mutate("/api/admin/products/reorder", "POST", { channel, ids }, "Product order updated.");
    if (!res.ok) setOrderPreview(null);
  };

  /** Page-wide switch: turns every product on this page off or on in one fast step. */
  const pageShown = data.settings.pages?.[channel] !== false;
  const setPageVisibility = async (enabled: boolean) => {
    const previousPage = data.settings.pages?.[channel] !== false;
    const previousVisibility = new Map(
      data.products.filter((p) => p.channels.includes(channel)).map((p) => [p.id, p.visible]),
    );
    const editedOnChannel = Boolean(selectedId && previousVisibility.has(selectedId));
    const previousDraftVisible = draft.visible;

    patchData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        pages: {
          ...prev.settings.pages,
          [channel]: enabled,
        },
      },
      products: prev.products.map((item) =>
        item.channels.includes(channel) ? { ...item, visible: enabled } : item,
      ),
    }));
    if (editedOnChannel) {
      setDraft((d) => ({ ...d, visible: enabled }));
    }

    const res = await mutate(
      "/api/admin/settings/pages",
      "POST",
      { page: channel, enabled },
      enabled
        ? `All ${activeChannel.title} products are now enabled.`
        : `All ${activeChannel.title} products are now disabled.`,
    );
    if (!res.ok) {
      patchData((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          pages: {
            ...prev.settings.pages,
            [channel]: previousPage,
          },
        },
        products: prev.products.map((item) =>
          previousVisibility.has(item.id)
            ? { ...item, visible: previousVisibility.get(item.id) ?? item.visible }
            : item,
        ),
      }));
      if (editedOnChannel) {
        setDraft((d) => ({ ...d, visible: previousDraftVisible }));
      }
    }
  };

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setDraft((d) => ({ ...d, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const syncOfferPackSize = (items: ProductOfferItem[]) => {
    if (!isOffer) return;
    const size = items.find((item) => item.productId)?.packSize ?? "";
    if (!size || size === draft.packSizes.find(Boolean)) return;
    const oldSize = draft.packSizes.find(Boolean) ?? "";
    set("packSizes", [size]);
    set("packStock", {
      [size]: draft.packStock[size] ?? draft.packStock[oldSize] ?? "",
    });
    set("packPrices", {
      [size]: draft.packPrices[size] ?? draft.packPrices[oldSize] ?? { price: "", originalPrice: "" },
    });
  };

  const countImages = (items: ProductMedia[]) => items.filter((item) => item.type === "image").length;
  const countVideos = (items: ProductMedia[]) => items.filter((item) => item.type === "video").length;

  /** Move a photo/video one place earlier or later — this is the slider order on the product page. */
  const moveMedia = (index: number, direction: -1 | 1) => {
    const next = [...draft.media];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    set("media", next);
  };

  const reorderMedia = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex < 0 || fromIndex >= draft.media.length || toIndex < 0 || toIndex >= draft.media.length) return;
    const next = [...draft.media];
    const [item] = next.splice(fromIndex, 1);
    if (!item) return;
    next.splice(toIndex, 0, item);
    set("media", next);
  };

  const addMediaFiles = async (files: FileList | File[]) => {
    if (uploading) return toast("Wait for the current media upload to finish.", "error");
    const photoCount = countImages(draft.media);
    const videoCount = countVideos(draft.media);
    let queuedPhotos = 0;
    let queuedVideos = 0;
    let skippedPhotos = 0;
    let skippedVideos = 0;
    let oversizedVideos = 0;
    let unsupportedFiles = 0;
    const queue: Array<{ file: File; type: ProductMedia["type"] }> = [];

    for (const file of Array.from(files)) {
      const isVideo = file.type.startsWith("video/") || /\.(mp4|m4v|webm|ogv|ogg|mov)$/i.test(file.name);
      if (file.type.startsWith("image/")) {
        if (photoCount + queuedPhotos >= MAX_PRODUCT_PHOTOS) skippedPhotos += 1;
        else {
          queue.push({ file, type: "image" });
          queuedPhotos += 1;
        }
      } else if (isVideo) {
        if (file.size > MAX_VIDEO_BYTES) oversizedVideos += 1;
        else if (videoCount + queuedVideos >= MAX_PRODUCT_VIDEOS) skippedVideos += 1;
        else {
          queue.push({ file, type: "video" });
          queuedVideos += 1;
        }
      } else {
        unsupportedFiles += 1;
      }
    }

    const issues = [
      skippedPhotos || skippedVideos
        ? `A product can have up to ${MAX_PRODUCT_PHOTOS} photos and ${MAX_PRODUCT_VIDEOS} videos; extra files were skipped.`
        : "",
      oversizedVideos ? `${oversizedVideos} video${oversizedVideos === 1 ? " was" : "s were"} over 25 MB and skipped.` : "",
      unsupportedFiles ? `${unsupportedFiles} unsupported file${unsupportedFiles === 1 ? " was" : "s were"} skipped.` : "",
    ].filter(Boolean);
    if (issues.length) toast(issues.join(" "), "error");
    if (!queue.length) return;

    const uploaded: Array<ProductMedia | undefined> = new Array(queue.length);
    let nextIndex = 0;
    let completed = 0;
    const uploadNext = async () => {
      while (nextIndex < queue.length) {
        const index = nextIndex++;
        const { file, type } = queue[index];
        try {
          const result = type === "image"
            ? await uploadImage(await compressImage(file), "product")
            : await uploadVideo(file);
          if (!result.ok) continue;
          if (!result.data?.url) {
            toast(`The upload for ${file.name} did not return a file URL.`, "error");
            continue;
          }
          uploaded[index] = { type, url: result.data.url };
        } catch (error) {
          toast(error instanceof Error ? error.message : `The upload for ${file.name} failed.`, "error");
        } finally {
          completed += 1;
          setUploadProgress({ done: completed, total: queue.length });
        }
      }
    };

    setUploadProgress({ done: 0, total: queue.length });
    setUploading(true);
    try {
      const workers = Math.min(MAX_PARALLEL_MEDIA_UPLOADS, queue.length);
      await Promise.all(Array.from({ length: workers }, () => uploadNext()));
    } finally {
      setUploading(false);
    }

    const added = uploaded.filter((item): item is ProductMedia => item !== undefined);
    if (added.length) setDraft((current) => ({ ...current, media: [...current.media, ...added] }));
  };

  /** Product fields the API expects, built from a stored product (used by the quick visibility toggle). */
  const payloadOf = (p: AdminProduct, visible = p.visible) => ({
    id: p.id,
    name: p.name,
    price: p.price,
    originalPrice: p.originalPrice,
    packPrices: p.packPrices,
    stock: p.stock,
    packSize: p.packSize,
    packSizes: p.packSizes,
    packStock: p.packStock,
    channels: p.channels,
    category: normalizeProductCategory(p.category),
    offerItems: p.offerItems,
    tag: p.tag,
    description: p.description,
    pack: p.pack,
    visible,
    images: p.images,
    media: p.media,
    video: p.video,
  });

  const toggleVisible = async (p: AdminProduct, visible: boolean, channels = p.channels) => {
    if (visible && channels.length === 0) {
      setLastPageTarget({
        product: p,
        page: channel,
        choosingPages: true,
        selectedPages: [],
      });
      return;
    }
    const previous = p.visible;
    const previousChannels = p.channels;
    patchData((prev) => ({
      ...prev,
      products: prev.products.map((item) => (item.id === p.id ? { ...item, visible, channels } : item)),
    }));
    if (selectedId === p.id) {
      setDraft((d) => ({ ...d, visible, pages: channels }));
    }
    const res = await mutate(
      "/api/admin/products",
      "POST",
      { ...payloadOf(p, visible), channels },
      visible
        ? `${p.name} is now live on ${channels.map(pageTitle).join(", ")}.`
        : `${p.name} is now hidden from every page.`,
    );
    if (!res.ok) {
      patchData((prev) => ({
        ...prev,
        products: prev.products.map((item) =>
          item.id === p.id ? { ...item, visible: previous, channels: previousChannels } : item,
        ),
      }));
      if (selectedId === p.id) {
        setDraft((d) => ({ ...d, visible: previous, pages: previousChannels }));
      }
    }
  };

  const pageTitle = (page: ProductPage) => PAGES.find((entry) => entry.id === page)?.title ?? page;

  const savePageAssignment = async (p: AdminProduct, page: ProductPage, show: boolean, category = p.category) => {
    const pages = show ? Array.from(new Set([...p.channels, page])) : p.channels.filter((current) => current !== page);
    if (!pages.length) {
      setLastPageTarget({ product: p, page });
      return;
    }
    const previousChannels = p.channels;
    const previousCategory = p.category;
    patchData((prev) => ({
      ...prev,
      products: prev.products.map((item) => (item.id === p.id ? { ...item, channels: pages, category } : item)),
    }));
    const res = await mutate(
      "/api/admin/products",
      "POST",
      { ...payloadOf(p), channels: pages, category },
      show ? `${p.name} now shows on ${pageTitle(page)}.` : `${p.name} is hidden from ${pageTitle(page)}.`,
    );
    if (!res.ok) {
      patchData((prev) => ({
        ...prev,
        products: prev.products.map((item) =>
          item.id === p.id ? { ...item, channels: previousChannels, category: previousCategory } : item,
        ),
      }));
    }
  };

  /** Per-page switch in the table: the master "Visible on website" toggle still hides it everywhere. */
  const togglePage = (p: AdminProduct, page: ProductPage, show: boolean) =>
    savePageAssignment(p, page, show);

  const save = async () => {
    if (busy || uploading) return;
    const errs: typeof errors = {};
    if (!draft.name.trim()) errs.name = "Product name is required.";
    if (!draft.pages.length) errs.pages = "Choose at least one page for this product.";
    if (isOffer) {
      if (draft.offerItems.length < 2) errs.offerItems = "Add at least two products to make a combo.";
      if (draft.offerItems.some((item) => !item.productId)) errs.offerItems = "Choose a product for every combo item.";
      if (new Set(draft.offerItems.map((item) => item.productId)).size !== draft.offerItems.length) {
        errs.offerItems = "Each product can only be added to a combo once.";
      }
      if (draft.offerItems.some((item) => !Number.isInteger(item.quantity) || item.quantity < 1)) {
        errs.offerItems = "Each combo quantity must be at least one.";
      }
      if (draft.offerItems.some((item) => item.productId && item.stockMode !== "full" && item.stockMode !== "custom" && item.stockMode !== "none")) {
        errs.offerItems = "Choose Full or Custom units for every existing product.";
      }
      const sourceWithoutPageMatch = draft.offerItems
        .map((item) => data.products.find((candidate) => candidate.id === item.productId))
        .find((candidate) => candidate && !candidate.channels.some((page) => draft.pages.includes(page)));
      if (!lockedOfferComponents && sourceWithoutPageMatch && !errs.offerItems) {
        errs.offerItems = `${sourceWithoutPageMatch.name} isn't listed on any selected offer page. Add one of its pages above or choose another product.`;
      }
    }
    if (draft.packSizes.some((s) => s.trim().length > 40)) errs.packSizes = "Each pack size must be 40 characters or fewer.";
    const packSizes = cleanPackSizes(draft.packSizes);
    const packPrices: Record<string, { price: number | null; originalPrice: number | null }> = {};
    const pricingSizes = packSizes.length ? packSizes : [""];
    for (const size of pricingSizes) {
      const rawSize = draft.packSizes.find((candidate) => candidate.trim() === size) ?? size;
      const values = draft.packPrices[rawSize] ?? { price: "", originalPrice: "" };
      let price: number | null = null;
      if (values.price.trim()) {
        price = Number(values.price);
        if (!Number.isInteger(price) || price < 0) errs.packPrices = `Selling price for "${size || "pack"}" must be a whole number of rupees.`;
      } else if (draft.visible && draft.pages.includes("ecommerce")) {
        errs.packPrices = `Add a selling price for "${size || "pack"}" before making this product visible.`;
      }
      let originalPrice: number | null = null;
      if (values.originalPrice.trim()) {
        originalPrice = Number(values.originalPrice);
        if (!Number.isInteger(originalPrice) || originalPrice < 0) errs.packPrices = `Original price for "${size || "pack"}" must be a whole number of rupees.`;
        else if (price == null && !errs.packPrices) errs.packPrices = `Add the selling price for "${size || "pack"}" too.`;
        else if (price != null && originalPrice < price) errs.packPrices = `Original price for "${size || "pack"}" can't be lower than its selling price.`;
      }
      packPrices[size] = { price, originalPrice };
    }
    const primaryPrice = packPrices[packSizes[0] ?? ""] ?? { price: null, originalPrice: null };

    // Validate packStock quantities
    const packStock: Record<string, number> = {};
    for (const [size, qtyStr] of Object.entries(draft.packStock)) {
      if (!packSizes.includes(size)) continue;
      if (qtyStr.trim() !== "") {
        const qty = Number(qtyStr);
        if (!Number.isInteger(qty) || qty < 0) {
          errs.packStock = `Invalid quantity for "${size}". Use a whole number, 0 or more.`;
        } else {
          packStock[size] = qty;
        }
      }
    }
    const savedPackStock = product?.packStock ?? {};
    const packStockChanged =
      !product ||
      Object.keys(packStock).length !== Object.keys(savedPackStock).length ||
      Object.entries(packStock).some(([size, quantity]) => savedPackStock[size] !== quantity);
    const stock = packStockChanged
      ? Object.values(packStock).reduce((total, quantity) => total + quantity, 0)
      : product ? availableStock(product) ?? 0 : 0;
    if (!Number.isInteger(stock) || stock < 0 || stock > 1_000_000) {
      errs.packStock = "Total stock across pack sizes must be 1,000,000 or fewer.";
    }

    setErrors(errs);
    if (Object.keys(errs).length) return toast("Please fix the highlighted fields.", "error");

    setBusy(true);
    const res = await mutate<{ product: AdminProduct }>(
      "/api/admin/products",
      "POST",
      {
        id: product?.id,
        name: draft.name.trim(),
        category: normalizeProductCategory(draft.category),
        offerItems: isOffer ? draft.offerItems : [],
        price: primaryPrice.price,
        originalPrice: primaryPrice.originalPrice,
        packPrices,
        stock,
        packSize: packSizes[0] ?? "",
        packSizes,
        packStock,
        channels: draft.pages,
        tag: draft.tag.trim(),
        description: draft.description.trim(),
        pack: {
          enabled: draft.packEnabled,
          ingredients: draft.packIngredients.trim(),
          benefits: draft.packBenefits.trim(),
          howToUse: draft.packHowToUse.trim(),
          whoCanEat: draft.packWhoCanEat.trim(),
          whoShouldBeCareful: draft.packWhoShouldBeCareful.trim(),
          // Saving the form makes this the admin's own copy: cleared boxes stay cleared.
          customized: true,
        },
        visible: draft.visible,
        images: draft.media.filter((item) => item.type === "image").map((item) => item.url),
        video: draft.media.find((item) => item.type === "video")?.url ?? "",
        media: draft.media,
      },
      (r) => {
        if (isNew) {
          if (isOffer) {
            return r.product.visible
              ? `Combo offer “${r.product.name}” is live.`
              : `Combo offer “${r.product.name}” was added.`;
          }
          return r.product.visible
            ? `“${r.product.name}” is now live on the website.`
            : `“${r.product.name}” was added. Switch on “Visible on website” when it's ready.`;
        }
        return `Saved. “${r.product.name}” is up to date.`;
      },
    );
    setBusy(false);
    if (res.ok && isNew && res.data) {
      const saved = res.data.product;
      setSelectedId(saved.id);
      // A new product is appended at the end of its catalogue (sort_order 0).
      setPosition(String(data.products.filter((p) => p.channels.includes(saved.channels[0] ?? channel)).length + 1));
    }

    // Reposition the product when the admin typed a different display position.
    if (res.ok && !isNew && product) {
      const targetPos = parseInt(position, 10);
      if (Number.isInteger(targetPos) && targetPos >= 1) {
        const targetPage = channel;
        const ordered = data.products.filter((p) => p.channels.includes(targetPage)).sort(productOrder);
        const currentPos = ordered.findIndex((p) => p.id === product.id) + 1;
        if (currentPos !== targetPos) {
          const others = ordered.filter((p) => p.id !== product.id);
          const newIndex = Math.min(Math.max(targetPos - 1, 0), others.length);
          others.splice(newIndex, 0, product);
          await mutate("/api/admin/products/reorder", "POST", { channel: targetPage, ids: others.map((p) => p.id) }, "Product position updated.");
        }
      }
    }
  };

  const sku = product?.sku ?? "";
  const tint = product?.color ?? PRODUCT_COLORS[data.products.length % PRODUCT_COLORS.length];
  const status = product ? (product.visible ? { label: "Live on site", tone: "green" as const } : { label: "Hidden", tone: "gray" as const }) : { label: isOffer ? "New offer" : "New product", tone: "blue" as const };
  /** Stock is tracked for anything that isn't export-only (export items are quoted by enquiry). */
  const draftStock = draft.pages.some((page) => page !== "export");
  const previewSize = draft.packSizes.find((size) => size.trim()) ?? "";
  const previewPrices = draft.packPrices[previewSize] ?? { price: "", originalPrice: "" };
  /** Catalogue cards always use the first photo, wherever it sits in the slider order. */
  const firstImage = draft.media.find((item) => item.type === "image")?.url ?? "";
  const firstImageIndex = draft.media.findIndex((item) => item.type === "image");

  const sizesLabel = (p: AdminProduct) => p.packSizes.filter(Boolean).join(" · ") || p.packSize || "No pack size";

  const subtitle = (p: AdminProduct) =>
    !p.visible ? "Draft · hidden from all pages" : [p.offerItems.length ? "Combo offer" : "", sizesLabel(p), p.tag].filter(Boolean).join(" · ") || "—";

  /**
   * Builds export rows for the catalogue currently on screen, one row per pack size, so a product
   * sold in 200 g and 500 g fills two rows with each pack's own price and stock.
   */
  const productExportRows = () => [
    [
      "Product", "SKU", "Pages", "Visible on website", "Status", "Position",
      "Pack size", "Selling price (INR)", "Original price (INR)", "Stock for this pack",
      "Total stock", "Category", "Tag", "Description",
    ],
    ...filtered.flatMap((p) => {
      const sizes = p.packSizes.filter(Boolean);
      const packSizes = sizes.length ? sizes : [p.packSize || ""];
      const tracked = p.channels.some((page) => page !== "export");
      const totalStock = tracked ? availableStock(p) : null;
      const cleanDescription = (p.description || "").replace(/\\?\r?\n+/g, " ").replace(/\s{2,}/g, " ").trim();
      return packSizes.map((size) => {
        const prices = p.packPrices?.[size] ?? { price: p.price, originalPrice: p.originalPrice };
        const packStock = p.packStock ?? {};
        const stockForPack = Object.prototype.hasOwnProperty.call(packStock, size) ? availablePackStock(p, size) ?? "" : "";
        return [
          p.name,
          p.sku,
          p.channels.map(pageTitle).join(" · "),
          p.visible ? "Yes" : "No",
          productStatus(p).label,
          positions.get(p.id) ?? "",
          size,
          prices.price ?? "",
          prices.originalPrice ?? "",
          stockForPack,
          totalStock ?? "",
          p.category,
          p.tag,
          cleanDescription,
        ];
      });
    }),
  ];

  const exportExcel = () =>
    downloadXlsx(`products-${channel}`, `Products (${channel})`, productExportRows(), { wrapCols: [13] });

  const tileStyle = (p: AdminProduct): React.CSSProperties =>
    p.images[0] ? { backgroundImage: `url(${p.images[0]})` } : { background: p.color };

  const recent = data.stockLog.slice(0, 5);

  return (
    <>
      <Topbar
        title={channel === "export" ? "Export Products" : channel === "distributors" ? "Distributor Products" : "Products & Stock"}
        subtitle={
          channel === "export"
            ? "Manage export products, pack sizes and prices"
            : channel === "distributors"
              ? "Manage the products shown on the distributor page"
              : "Add, edit or hide products. Changes are saved instantly."
        }
      >
        <input
          className="adm-search"
          placeholder="Search name, category, SKU, pack…"
          aria-label="Search products"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button
          type="button"
          className="adm-btn lg"
          onClick={exportExcel}
          disabled={!filtered.length}
          title="Download this catalogue as an Excel workbook (.xlsx)"
        >
          Export Excel
        </button>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="adm-btn lg" onClick={() => startNew(channel, true)}>+ Offer</button>
          <button type="button" className="adm-btn pri lg" onClick={() => startNew()}>+ Add new product</button>
        </div>
      </Topbar>

      <div className="adm-kpis p-kpis">
        <div className="adm-kpi"><div className="l">Products</div><div className="v">{listed.length}</div><div className="d">{live.length} live · {drafts} draft</div></div>
        {channel !== "export" && (
          <>
            <div className="adm-kpi"><div className="l">Total shop units in stock</div><div className="v">{units}</div><div className="d">across {shop.length} shop items</div></div>
            <div className="adm-kpi"><div className="l">Low stock</div><div className="v">{low.length}</div><div className={`d ${low.length ? "warn" : ""}`}>{low.length ? "Reorder soon" : "All good"}</div></div>
            <div className="adm-kpi"><div className="l">Out of stock</div><div className="v">{out.length}</div><div className={`d ${out.length ? "bad" : ""}`}>{out.length ? "Restock now" : "All good"}</div></div>
          </>
        )}
      </div>

      <div className={`p-wrap ${selectedId ? "open" : "closed"}`}>
        <div className="p-col">
          <section className="adm-card" aria-label="Product catalogues">
            <div className="adm-card-h">
              <h2>Catalogues</h2>
              <span>Choose a product list</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
              {PAGES.map((c) => {
                const active = c.id === channel;
                const count = data.products.filter((p) => p.channels.includes(c.id)).length;
                const liveCount = data.products.filter((p) => p.channels.includes(c.id) && p.visible).length;
                const pageOn = data.settings.pages?.[c.id] !== false;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setChannel(c.id);
                      // Stock filters only apply to shop items, so clear one that would blank the Export list.
                      if (c.id === "export") setStockFilter("all");
                    }}
                    aria-pressed={active}
                    style={{
                      textAlign: "left",
                      padding: "16px 18px",
                      borderRadius: 14,
                      border: `1.5px solid ${active ? "var(--forest, #3b5a3a)" : "rgba(59,90,58,.16)"}`,
                      background: "var(--card, #fff)",
                      cursor: "pointer",
                    }}
                  >
                    <span style={{ display: "block", fontSize: 15, fontWeight: 700, color: "var(--ink)" }}>{c.title}</span>
                    <span style={{ display: "block", marginTop: 2, fontSize: 24, fontWeight: 700, color: active ? "var(--forest, #3b5a3a)" : "var(--ink)" }}>{count}</span>
                    <span style={{ display: "block", fontSize: 12, color: "var(--muted)", lineHeight: 1.45 }}>
                      {c.blurb}
                      <br />
                      {pageOn ? `${liveCount} live on the website` : "Hidden. Page-wide switch is off."}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="adm-card">
            <div className="adm-card-h">
              <h2>{activeChannel.title}</h2>
              <span>
                {filtering
                  ? `${filtered.length} of ${listed.length} product${listed.length === 1 ? "" : "s"}`
                  : `${listed.length} product${listed.length === 1 ? "" : "s"}`}
              </span>
            </div>

            {/* One-click page-wide switch: hide every product on this page, or bring them all back. */}
            <div className="adm-box plain" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap", marginTop: 0 }}>
              <div style={{ minWidth: 240 }}>
                <b style={{ fontSize: 13.5, color: "var(--ink)" }}>Show products on {activeChannel.title}</b>
                <p className="adm-muted" style={{ margin: "2px 0 0", fontSize: 12, lineHeight: 1.45 }}>
                  One click hides every product on this page. Each product&apos;s own page choices are kept, so switching
                  it back on restores them.
                </p>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Badge tone={pageShown ? "green" : "gray"}>{pageShown ? "Page live" : "Page hidden"}</Badge>
                <button type="button" className={`adm-btn sm ${pageShown ? "dng" : "pri"}`} onClick={() => setPageVisibility(!pageShown)}>
                  {pageShown ? "Disable all products" : "Enable all products"}
                </button>
              </div>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", margin: "0 0 12px" }}>
              <div className="adm-chips" role="tablist" aria-label="Filter products by visibility" style={{ margin: 0 }}>
                <button type="button" role="tab" aria-selected={visibility === "all"} className={`adm-chip${visibility === "all" ? " on" : ""}`} onClick={() => setVisibility("all")}>
                  All <em>{listed.length}</em>
                </button>
                <button type="button" role="tab" aria-selected={visibility === "live"} className={`adm-chip${visibility === "live" ? " on" : ""}`} onClick={() => setVisibility("live")}>
                  Live <em>{live.length}</em>
                </button>
                <button type="button" role="tab" aria-selected={visibility === "hidden"} className={`adm-chip${visibility === "hidden" ? " on" : ""}`} onClick={() => setVisibility("hidden")}>
                  Hidden <em>{drafts}</em>
                </button>
              </div>
              {channel !== "export" && (
                <SelectDropdown
                  variant="admin-sm"
                  style={{ width: 168 }}
                  ariaLabel="Filter products by stock"
                  value={stockFilter}
                  options={[
                    { value: "all", label: "Any stock level" },
                    { value: "in", label: "In stock" },
                    { value: "low", label: `Low stock (≤ ${LOW_STOCK})` },
                    { value: "out", label: "Out of stock" },
                  ]}
                  onChange={(v) => setStockFilter(v as StockFilter)}
                />
              )}
              {filtering && (
                <button type="button" className="adm-btn sm" onClick={clearProductFilters}>Clear filters</button>
              )}
              <span className="adm-muted" style={{ marginLeft: "auto" }}>
                {filtered.length} of {listed.length} shown · drag <span className="p-drag-inline">⠿</span> to reorder
              </span>
            </div>
            <div className="adm-scroll">
              <table className="adm-table adm-table-readable">
                <thead>
                  <tr>
                    <th style={{ width: 66 }}>Order</th><th>Product</th><th className="p-sku">SKU</th><th>Price</th>
                    {channel !== "export" && <th>Stock</th>}
                    <th>Pages</th><th>Status</th><th>All pages</th><th />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p, rowIndex) => {
                    const st = productStatus(p);
                    const tipBelow = rowIndex === 0 && filtered.length > 1;
                    return (
                      <tr
                        key={p.id}
                        className={`click${selectedId === p.id ? " sel" : ""}${draggingId === p.id ? " dragging" : ""}${dragOverId === p.id && draggingId !== p.id ? " drag-over" : ""}`}
                        style={{ height: 56 }}
                        onClick={() => openEdit(p.id)}
                        onDragOver={(e) => {
                          if (!draggingId && !e.dataTransfer.types.includes("text/plain")) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = "move";
                          if (dragOverId !== p.id) setDragOverId(p.id);
                        }}
                        onDragLeave={(e) => {
                          const next = e.relatedTarget as Node | null;
                          if (!next || !e.currentTarget.contains(next)) {
                            setDragOverId((id) => (id === p.id ? null : id));
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const dragged = e.dataTransfer.getData("text/plain") || draggingId;
                          setDragOverId(null);
                          setDraggingId(null);
                          if (dragged) void reorderProducts(dragged, p.id);
                        }}
                      >
                        <td className="p-order">
                          <span className="p-drag" draggable
                            role="button"
                            tabIndex={0}
                            aria-label={`Drag ${p.name} to change its position`}
                            title="Drag to reorder"
                            onClick={(e) => e.stopPropagation()}
                            onDragStart={(e) => {
                              e.dataTransfer.effectAllowed = "move";
                              e.dataTransfer.setData("text/plain", p.id);
                              setDraggingId(p.id);
                              setDragOverId(null);
                            }}
                            onDragEnd={() => { setDraggingId(null); setDragOverId(null); }}
                            onKeyDown={(e) => {
                              if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
                              e.preventDefault();
                              e.stopPropagation();
                              const index = orderedListed.findIndex((item) => item.id === p.id);
                              const target = orderedListed[index + (e.key === "ArrowUp" ? -1 : 1)];
                              if (target) void reorderProducts(p.id, target.id);
                            }}
                          >
                            ⠿
                          </span>
                          <span className="p-order-n">{positions.get(p.id) ?? ""}</span>
                        </td>
                        <td>
                          <div className="p-cell">
                            <div className="p-tile" style={tileStyle(p)}>{p.images[0] ? "" : p.name === "Coming Soon" ? "?" : initials(p.name)}</div>
                            <div><b>{p.name}</b><span>{subtitle(p)}</span></div>
                          </div>
                        </td>
                        <td className="p-sku" style={{ color: "var(--muted)" }}>{p.sku || "—"}</td>
                        <td className="b">
                          {(p.packSizes.length ? p.packSizes : [p.packSize]).map((size) => {
                            const prices = p.packPrices[size] ?? { price: p.price, originalPrice: p.originalPrice };
                            return (
                              <div key={size || "pack"} style={{ marginBottom: 3 }}>
                                {size && <span style={{ fontSize: 11, fontWeight: 400 }}>{size}: </span>}
                                {prices.price != null ? formatInr(prices.price) : "—"}
                                {prices.price != null && prices.originalPrice != null && prices.originalPrice > prices.price && (
                                  <s style={{ display: "block", fontWeight: 400, fontSize: 11.5, color: "var(--muted)" }}>{formatInr(prices.originalPrice)}</s>
                                )}
                              </div>
                            );
                          })}
                        </td>
                        {channel !== "export" && (
                          <td>
                            <>
                              {stockOf(p)} units
                              <div className={`adm-meter${stockOf(p) <= LOW_STOCK ? " low" : ""}`}><i style={{ width: `${Math.min(100, stockOf(p))}%` }} /></div>
                            </>
                          </td>
                        )}
                        <td onClick={(e) => e.stopPropagation()} style={{ whiteSpace: "nowrap" }}>
                          <div style={{ display: "inline-flex", gap: 4 }}>
                            {PAGES.map((page) => {
                              const assigned = p.channels.includes(page.id);
                              const activeOnPage = p.visible && assigned;
                              const tip = p.offerItems.length
                                ? "Create a new offer to change its pages"
                                : assigned && !p.visible
                                  ? `Hidden on ${page.title} · click to make live or remove`
                                  : `${assigned ? "Hide" : "Show"} ${p.name} on ${page.title}`;
                              return (
                                <button
                                  key={page.id}
                                  type="button"
                                  aria-pressed={activeOnPage}
                                  aria-label={tip}
                                  data-tip={tip}
                                  data-tip-pos={tipBelow ? "bottom" : "top"}
                                  className="adm-tip-btn"
                                  onClick={() => togglePage(p, page.id, !assigned)}
                                  disabled={p.offerItems.length > 0}
                                  style={{
                                    padding: "4px 8px",
                                    borderRadius: 999,
                                    fontSize: 11,
                                    fontWeight: 600,
                                    cursor: p.offerItems.length > 0 ? "not-allowed" : "pointer",
                                    border: `1px solid ${activeOnPage ? "rgba(59,90,58,.45)" : "rgba(0,0,0,.12)"}`,
                                    background: activeOnPage ? "rgba(59,90,58,.1)" : "transparent",
                                    color: activeOnPage ? "var(--forest, #3b5a3a)" : "var(--muted)",
                                  }}
                                >
                                  {page.id === "ecommerce" ? "Shop" : page.id === "distributors" ? "Dist." : "Export"}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                        <td><Badge tone={st.tone}>{st.label}</Badge></td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <Toggle checked={p.visible} label={`Show ${p.name} on every page`} onChange={(v) => toggleVisible(p, v)} />
                        </td>
                        <td onClick={(e) => e.stopPropagation()} style={{ whiteSpace: "nowrap" }}>
                          <button className="adm-btn sm" onClick={() => openEdit(p.id)}>Edit</button>
                        </td>
                      </tr>
                    );
                  })}
                  {!filtered.length && (
                    <tr>
                      <td colSpan={channel === "export" ? 8 : 9}>
                        <div className="adm-empty">
                          {listed.length
                            ? "No products match your search or filters."
                            : `No ${activeChannel.title} products yet. Click “+ Add new product”.`}
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginTop: 12 }}>
              <span className="adm-muted">Add a product to {activeChannel.title}.</span>
              <button type="button" className="adm-btn pri sm" onClick={() => startNew()}>+ Add new product</button>
            </div>
          </section>

          {channel !== "export" && <section className="adm-card">
            <div className="adm-card-h">
              <h2>Low-stock alerts</h2>
              <span className="p-live" title="Stock refreshes automatically every minute and after every sale">
                <i aria-hidden="true" />Live{lastSync ? ` · updated ${fmtTime(lastSync)}` : ""}
              </span>
            </div>
            <p className="adm-muted" style={{ margin: "-4px 0 8px" }}>Stock drops automatically with every purchase. You&apos;re emailed when a product reaches {LOW_STOCK} units or fewer.</p>
            {alerts.length ? [...alerts].sort((a, b) => stockOf(a) - stockOf(b)).map((p) => (
              <div className="p-alert" key={p.id}>
                <span><b style={{ color: "var(--ink)" }}>{p.name} {sizesLabel(p)}</b>. {stockOf(p) <= 0 ? <span className="out">out of stock</span> : `${stockOf(p)} left`}</span>
                <button className="adm-btn pri sm" onClick={() => openEdit(p.id)}>Update pack stock</button>
              </div>
            )) : <div className="adm-empty" style={{ padding: "10px 0" }}>Everything is well stocked.</div>}
          </section>}
          {channel !== "export" && <section className="adm-card">
            <div className="adm-card-h"><h2>Recent stock changes</h2><span>automatic + manual</span></div>
            {recent.map((l) => (
              <div className="p-log" key={l.id}>
                <span>{l.text}</span>
                <span className={l.delta > 0 ? "plus" : "minus"}>{l.delta > 0 ? "+" : "−"}{Math.abs(l.delta)} · {fmtDateTime(l.at)}</span>
              </div>
            ))}
            {!recent.length && <div className="adm-empty" style={{ padding: "10px 0" }}>No stock changes yet.</div>}
          </section>}
        </div>

        {selectedId && (
        <section ref={panelRef} className="adm-card" aria-label={isNew ? (isOffer ? "New combo offer" : "New product") : (isOffer ? "Edit combo offer" : "Edit product")} style={{ minHeight: 700, display: "flex", flexDirection: "column" }}>
          <div className="adm-card-h">
            <h2>
              {isNew
                ? isOffer ? "New combo offer" : "New product"
                : isOffer ? "Edit combo offer" : "Edit product"}
            </h2>
            <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <Badge tone={status.tone}>{status.label}</Badge>
              <button type="button" className="adm-x" aria-label="Close product panel" onClick={closePanel}>×</button>
            </span>
          </div>

          <div className="p-up">
            <div
              className="p-big"
              style={firstImage ? { backgroundImage: `url(${firstImage})` } : { background: `linear-gradient(135deg, ${tint}22, ${tint}55)`, color: tint }}
            >
              {firstImage ? "" : initials(draft.name || "?")}
            </div>
            <div
              className={`p-drop${over ? " over" : ""}`}
              role="button"
              tabIndex={0}
              aria-disabled={uploading}
              onClick={() => !uploading && fileRef.current?.click()}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && !uploading && fileRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setOver(true); }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => { e.preventDefault(); setOver(false); addMediaFiles(e.dataTransfer.files); }}
            >
              <div>
                <b>{uploading ? `Uploading media ${uploadProgress.done}/${uploadProgress.total}…` : "Upload photos & videos"}</b>
                Up to {MAX_PRODUCT_PHOTOS} photos and {MAX_PRODUCT_VIDEOS} videos · {countImages(draft.media)} photos, {countVideos(draft.media)} videos added
                <span className="p-drop-help">Drag files here or click to browse. Videos: up to 25 MB each. First photo is used in the catalogue.</span>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*,video/mp4,video/webm,video/ogg,video/quicktime,video/*"
                multiple
                hidden
                disabled={uploading}
                onChange={(e) => { if (e.target.files) addMediaFiles(e.target.files); e.target.value = ""; }}
              />
            </div>
          </div>

          {draft.media.length > 0 && (
            <div className="p-media" aria-label="Product media order">
              <div className="p-media-h">
                <b>Media order</b>
                <span>Drag to arrange, or use the arrow buttons. The first photo is used in the catalogue; this order appears on the product page.</span>
              </div>
              <div className="p-media-grid">
                {draft.media.map((item, i) => {
                  const videoNumber = item.type === "video"
                    ? draft.media.slice(0, i + 1).filter((media) => media.type === "video").length
                    : 0;
                  const isDragging = mediaDraggingIndex === i;
                  const isDragTarget = mediaDragOverIndex === i && mediaDraggingIndex !== i;
                  return (
                    <div
                      className={`p-media-item${i === firstImageIndex ? " first" : ""}${isDragging ? " dragging" : ""}${isDragTarget ? " drag-over" : ""}`}
                      key={`${item.type}-${item.url}`}
                      draggable={!uploading}
                      onDragStart={(e) => {
                        setMediaDraggingIndex(i);
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", String(i));
                      }}
                      onDragOver={(e) => {
                        if (mediaDraggingIndex === null) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        setMediaDragOverIndex(i);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const rawIndex = e.dataTransfer.getData("text/plain");
                        const fromIndex = mediaDraggingIndex ?? (rawIndex ? Number(rawIndex) : -1);
                        if (Number.isInteger(fromIndex)) reorderMedia(fromIndex, i);
                        setMediaDraggingIndex(null);
                        setMediaDragOverIndex(null);
                      }}
                      onDragEnd={() => {
                        setMediaDraggingIndex(null);
                        setMediaDragOverIndex(null);
                      }}
                    >
                      <span className="p-media-n">{i + 1}</span>
                      <span className="p-media-drag" aria-hidden="true">Drag</span>
                      {item.type === "image" ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={item.url} alt={`Photo ${i + 1}`} />
                      ) : (
                        <video src={item.url} poster={firstImage || undefined} muted playsInline preload="metadata" />
                      )}
                      <span className="p-media-type">
                        {item.type === "video" ? `Video ${videoNumber}` : i === firstImageIndex ? "Catalogue photo" : "Photo"}
                      </span>
                      <div className="p-media-actions">
                        <button
                          type="button"
                          aria-label={`Move ${item.type === "video" ? `video ${videoNumber}` : `photo ${i + 1}`} earlier`}
                          title="Move earlier"
                          disabled={i === 0}
                          onClick={() => moveMedia(i, -1)}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${item.type === "video" ? `video ${videoNumber}` : `photo ${i + 1}`} later`}
                          title="Move later"
                          disabled={i === draft.media.length - 1}
                          onClick={() => moveMedia(i, 1)}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className="remove"
                          aria-label={`Remove ${item.type === "video" ? `video ${videoNumber}` : `photo ${i + 1}`}`}
                          title="Remove"
                          onClick={() => set("media", draft.media.filter((_, j) => j !== i))}
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="adm-fg">
            <label className="adm-fl" htmlFor="pf-name">{isOffer ? "Offer name" : "Product name"}</label>
            <input
              id="pf-name"
              className={`adm-in${errors.name ? " err" : ""}`}
              value={draft.name}
              placeholder={isOffer ? "e.g. Family Health Malt Pack" : ""}
              onChange={(e) => set("name", e.target.value)}
            />
            {errors.name && <p className="adm-err">{errors.name}</p>}
          </div>
          {isOffer && (
            <section className="p-offer-section" aria-labelledby="offer-items-title">
              <div className="p-offer-section-head">
                <div>
                  <p className="p-offer-step">Step 1 · Bundle contents</p>
                  <h3 id="offer-items-title">Products in this combo</h3>
                  <p>Choose at least two different products. Quantity means units of that product in one combo.</p>
                </div>
                <span className="p-offer-count">{draft.offerItems.filter((item) => item.productId).length} selected</span>
              </div>
              <p className="p-offer-note">
                Choose an existing product, then set its quantity and pack size. Products stay visible in their normal catalogue.
                Turn on stock reservation to subtract the entered units from the selected product when this offer is saved.
                To add a fresh product, use the button below; the full product form opens and returns here when saved.
              </p>
              {draft.offerItems.map((item, index) => {
                const selected = data.products.find((candidate) => candidate.id === item.productId);
                const sizes = selected?.packSizes.filter(Boolean) ?? [];
                const candidates = componentProducts.filter((candidate) =>
                  candidate.id === item.productId ||
                  !draft.offerItems.some((other, otherIndex) => otherIndex !== index && other.productId === candidate.id),
                );
                return (
                  <div key={index} className="p-offer-item">
                    <div className="p-offer-item-head">
                      <b>Combo item {index + 1}</b>
                      {!lockedOfferComponents && draft.offerItems.length > 2 && (
                        <button
                          type="button"
                          className="adm-btn sm"
                          onClick={() => set("offerItems", draft.offerItems.filter((_, itemIndex) => itemIndex !== index))}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <div className="p-offer-item-grid">
                      <div>
                        <label className="adm-fl" htmlFor={`offer-product-${index}`}>Existing product</label>
                        <SelectDropdown
                          id={`offer-product-${index}`}
                          variant="admin"
                          invalid={Boolean(errors.offerItems && !item.productId)}
                          value={item.productId}
                          placeholder="Select a product"
                          disabled={lockedOfferComponents}
                          options={[
                            { value: "", label: "Select a product" },
                            ...(!selected && item.productId ? [{ value: item.productId, label: item.name }] : []),
                            ...candidates.map((candidate) => ({ value: candidate.id, label: candidate.name })),
                          ]}
                          onChange={(nextId) => {
                            const nextProduct = data.products.find((candidate) => candidate.id === nextId);
                            const next = [...draft.offerItems];
                            next[index] = {
                              productId: nextId,
                              name: nextProduct?.name ?? "",
                              quantity: item.quantity || 1,
                              packSize: nextProduct?.packSizes.find(Boolean) ?? nextProduct?.packSize ?? "",
                              stockMode: undefined,
                              reserveStock: false,
                            };
                            set("offerItems", next);
                            syncOfferPackSize(next);
                            if (nextId) openOfferStockPrompt(index, nextId);
                          }}
                        />
                      </div>
                      <div>
                        <label className="adm-fl" htmlFor={`offer-quantity-${index}`}>Units per combo</label>
                        <input
                          id={`offer-quantity-${index}`}
                          className={`adm-in${errors.offerItems ? " err" : ""}`}
                          type="number"
                          min={1}
                          max={1000}
                          step={1}
                          value={item.quantity}
                          disabled={!selected || item.stockMode === "full"}
                          onChange={(e) => {
                            const next = [...draft.offerItems];
                            next[index] = { ...item, quantity: Number(e.target.value) };
                            set("offerItems", next);
                          }}
                        />
                      </div>
                      <div>
                        <label className="adm-fl" htmlFor={`offer-pack-${index}`}>Included pack size</label>
                        {sizes.length ? (
                          <SelectDropdown
                            id={`offer-pack-${index}`}
                            variant="admin"
                            value={item.packSize}
                            disabled={!selected}
                            options={sizes.map((size) => ({ value: size, label: size }))}
                            onChange={(nextSize) => {
                              const next = [...draft.offerItems];
                              const quantity = item.stockMode === "full"
                                ? selected ? availablePackStock(selected, nextSize) ?? 0 : item.quantity
                                : item.quantity;
                              next[index] = { ...item, packSize: nextSize, quantity };
                              set("offerItems", next);
                              syncOfferPackSize(next);
                            }}
                          />
                        ) : (
                          <input
                            id={`offer-pack-${index}`}
                            className="adm-in"
                            value={item.packSize}
                            maxLength={40}
                            placeholder={selected ? "Enter pack size" : "Choose a product first"}
                            disabled={!selected}
                            onChange={(e) => {
                              const next = [...draft.offerItems];
                              next[index] = { ...item, packSize: e.target.value };
                              set("offerItems", next);
                              syncOfferPackSize(next);
                            }}
                          />
                        )}
                      </div>
                    </div>
                    <div className="adm-tg-row" style={{ marginTop: 8 }}>
                      <span>
                        Units from the existing product
                        <span className="adm-muted" style={{ display: "block", fontSize: 12, marginTop: 2 }}>
                          {item.stockMode === "full"
                            ? `Take all ${item.quantity} units. The original product will be hidden.`
                            : item.stockMode === "custom"
                              ? `Take ${item.quantity} units. The original product stays visible.`
                              : "Choose whether to take all units or enter a custom amount."}
                        </span>
                      </span>
                      <button
                        type="button"
                        className="adm-btn sm"
                        disabled={!selected}
                        onClick={() => openOfferStockPrompt(index, item.productId)}
                      >
                        {item.stockMode ? "Change" : "Choose"}
                      </button>
                    </div>
                  </div>
                );
              })}
              {componentProducts.length < 2 && !lockedOfferComponents && (
                <p className="adm-err">At least two different products must be available in the catalogue to create a combo.</p>
              )}
              {!lockedOfferComponents && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
                  <button
                    type="button"
                    className="adm-btn sm"
                    disabled={
                      draft.offerItems.length >= 20 ||
                      draft.offerItems.some((item) => !item.productId) ||
                      componentProducts.every((candidate) => draft.offerItems.some((item) => item.productId === candidate.id))
                    }
                    onClick={() => set("offerItems", [...draft.offerItems, { productId: "", name: "", quantity: 1, packSize: "", stockMode: undefined, reserveStock: false }])}
                  >
                    + Add existing product
                  </button>
                  <button
                    type="button"
                    className="adm-btn sm"
                    disabled={draft.offerItems.length >= 20 || busy}
                    onClick={startNewOfferComponent}
                  >
                    + New combo product
                  </button>
                </div>
              )}
              {draft.offerItems.length >= 20 && <p className="adm-muted" style={{ margin: "8px 0 0", fontSize: 12 }}>A combo can include up to 20 products.</p>}
              {lockedOfferComponents && (
                <p className="adm-muted" style={{ margin: "10px 0 0", fontSize: 12 }}>
                  To change the products in this combo, create a new offer. You can still update quantities, pack sizes, and other offer details.
                </p>
              )}
              {errors.offerItems && <p className="adm-err">{errors.offerItems}</p>}
            </section>
          )}
          {!isNew && (
            <div className="adm-fg">
              <label className="adm-fl" htmlFor="pf-position">Display position</label>
              <input
                id="pf-position"
                className="adm-in"
                inputMode="numeric"
                min={1}
                max={listed.length}
                value={position}
                onChange={(e) => setPosition(e.target.value.replace(/\D/g, ""))}
              />
              <p className="adm-muted" style={{ margin: "6px 0 0", fontSize: 12 }}>
                The order this product appears in on the website. Changing it moves the other products down or up
                automatically. You can also drag the <span className="p-drag-inline">⠿</span> handle on the product
                list to reorder quickly.
              </p>
            </div>
          )}
          <div className="adm-fg">
            <span className="adm-fl" id="pf-pages-label">{isOffer ? "Step 2 · Where this offer appears" : "Show on these pages"}</span>
            <div role="group" aria-labelledby="pf-pages-label" style={{ display: "grid", gap: 8 }}>
              {PAGES.map((page) => {
                const on = draft.pages.includes(page.id);
                return (
                  <label
                    key={page.id}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 10,
                      padding: "10px 12px",
                      borderRadius: 10,
                      border: `1.5px solid ${on ? "rgba(59,90,58,.45)" : "rgba(0,0,0,.1)"}`,
                      background: on ? "rgba(59,90,58,.05)" : "#fff",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      className="adm-cb"
                      checked={on}
                      aria-label={`Show on ${page.title}`}
                      style={{ marginTop: 2 }}
                      disabled={lockedOfferComponents}
                      onChange={(e) => {
                        set(
                          "pages",
                          e.target.checked ? [...draft.pages, page.id] : draft.pages.filter((current) => current !== page.id),
                        );
                        setErrors((current) => ({ ...current, offerItems: undefined }));
                      }}
                    />
                    <span>
                      <b style={{ display: "block", fontSize: 13.5, color: "var(--ink)" }}>{page.title}</b>
                      <small style={{ display: "block", fontSize: 12, color: "var(--muted)", lineHeight: 1.45 }}>{page.blurb}</small>
                    </span>
                  </label>
                );
              })}
            </div>
            {errors.pages && <p className="adm-err">{errors.pages}</p>}
            <p className="adm-muted" style={{ margin: "6px 0 0", fontSize: 12 }}>
              {lockedOfferComponents
                ? "This offer’s page choices are fixed after creation. Create a new offer to use different pages."
                : <>Add the product to one page, two or all three. “Visible on website” below hides it everywhere without changing these choices.</>}
            </p>
          </div>
          <div className="adm-fg">
            <span className="adm-fl" id="pf-packs-label">{isOffer ? "Combo pack sizes, prices & stock" : draftStock ? "Pack sizes, stock & prices" : "Pack sizes & prices"}</span>
            {isOffer && (
              <p className="p-offer-note">
                Step 3 · Each row is a bundle option customers can buy. Set the selling price for every option; original price is optional.
                Stock is the number of complete bundles ready to sell.
              </p>
            )}
            <div aria-hidden="true" className="adm-muted p-pack-head" style={{ display: "grid", gridTemplateColumns: isOffer ? "repeat(3, minmax(0, 1fr))" : draftStock ? "minmax(0, 1.6fr) minmax(0, .7fr) repeat(2, minmax(0, 1fr)) auto" : "minmax(0, 1.6fr) repeat(2, minmax(0, 1fr)) auto", gap: 8, fontSize: 11 }}>
              {!isOffer && <span>Pack size</span>}{draftStock && <span>{isOffer ? "Bundles in stock" : "Stock qty"}</span>}<span>Original price (₹)</span><span>Selling price (₹)</span>{!isOffer && <span />}
            </div>
            <div role="group" aria-labelledby="pf-packs-label" style={{ display: "grid", gap: 8 }}>
              {draft.packSizes.map((size, i) => (
                <div key={i} className={`p-pack-row${draftStock ? "" : " export"}${isOffer ? " offer" : ""}`} style={{ display: "grid", gridTemplateColumns: isOffer ? "repeat(3, minmax(0, 1fr))" : draftStock ? "minmax(0, 1.6fr) minmax(0, .7fr) repeat(2, minmax(0, 1fr)) auto" : "minmax(0, 1.6fr) repeat(2, minmax(0, 1fr)) auto", gap: 8, alignItems: "center" }}>
                  {!isOffer && (
                    <input
                      className={`adm-in p-pack-size-field${errors.packSizes ? " err" : ""}`}
                      value={size}
                      maxLength={40}
                      placeholder={i === 0 ? "e.g. 200 g (default)" : "e.g. 500 g"}
                      aria-label={`Pack size ${i + 1}${i === 0 ? " (default)" : ""}`}
                      onChange={(e) => {
                        const newSizes = draft.packSizes.map((s, j) => (j === i ? e.target.value : s));
                        set("packSizes", newSizes);
                        const oldSize = draft.packSizes[i];
                        if (oldSize !== e.target.value && Object.prototype.hasOwnProperty.call(draft.packStock, oldSize)) {
                          const newStock = { ...draft.packStock };
                          newStock[e.target.value] = newStock[oldSize];
                          delete newStock[oldSize];
                          set("packStock", newStock);
                        }
                        if (oldSize !== e.target.value && draft.packPrices[oldSize]) {
                          const newPrices = { ...draft.packPrices, [e.target.value]: draft.packPrices[oldSize] };
                          delete newPrices[oldSize];
                          set("packPrices", newPrices);
                        }
                      }}
                    />
                  )}
                  {draftStock && (
                    <input
                      className={`adm-in p-pack-stock-field${errors.packStock ? " err" : ""}`}
                      inputMode="numeric"
                      value={draft.packStock[size] || ""}
                      placeholder={isOffer ? "Bundles in stock" : "Stock qty"}
                      aria-label={`${isOffer ? "Complete bundles" : "Stock quantity"} for ${size || "pack size"}`}
                      onChange={(e) => set("packStock", { ...draft.packStock, [size]: e.target.value })}
                    />
                  )}
                  <input
                    className={`adm-in p-pack-original-field${errors.packPrices ? " err" : ""}`}
                    inputMode="numeric"
                    value={draft.packPrices[size]?.originalPrice ?? ""}
                    placeholder="Original price (₹)"
                    aria-label={`Original price for ${size || "pack"} in rupees`}
                    onChange={(e) => set("packPrices", { ...draft.packPrices, [size]: { ...draft.packPrices[size], originalPrice: e.target.value, price: draft.packPrices[size]?.price ?? "" } })}
                  />
                  <input
                    className={`adm-in p-pack-selling-field${errors.packPrices ? " err" : ""}`}
                    inputMode="numeric"
                    value={draft.packPrices[size]?.price ?? ""}
                    placeholder="Selling price"
                    aria-label={`Selling price for ${size || "pack"} in rupees`}
                    onChange={(e) => set("packPrices", { ...draft.packPrices, [size]: { ...draft.packPrices[size], price: e.target.value, originalPrice: draft.packPrices[size]?.originalPrice ?? "" } })}
                  />
                  {!isOffer && draft.packSizes.length > 1 && (
                    <button
                      type="button"
                      className="adm-btn sm p-pack-remove"
                      aria-label={`Remove pack size ${i + 1}`}
                      title="Remove this pack size"
                      onClick={() => {
                        const removedSize = draft.packSizes[i];
                        const newStock = { ...draft.packStock };
                        delete newStock[removedSize];
                        set("packStock", newStock);
                        const newPrices = { ...draft.packPrices };
                        delete newPrices[removedSize];
                        set("packPrices", newPrices);
                        set("packSizes", draft.packSizes.filter((_, j) => j !== i));
                      }}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
            {!isOffer && (
              <button
                type="button"
                className="adm-btn sm"
                style={{ marginTop: 8, alignSelf: "flex-start" }}
                onClick={() => set("packSizes", [...draft.packSizes, ""])}
                disabled={draft.packSizes.length >= MAX_PACK_SIZES}
              >
                + Add pack size
              </button>
            )}
            {errors.packSizes && <p className="adm-err">{errors.packSizes}</p>}
            {draftStock && errors.packStock && <p className="adm-err">{errors.packStock}</p>}
            {errors.packPrices && <p className="adm-err">{errors.packPrices}</p>}
            {isOffer && (
              <p className="adm-muted" style={{ margin: "8px 0 0", fontSize: 12, lineHeight: 1.5 }}>
                <b>Bundles in stock</b> is editable. Enter the number of complete bundles available.
                The component calculation below is only a guide.
                {offerAvailability.map(({ item, selected, available }) => {
                  const reserved = item.stockMode === "full" || item.stockMode === "custom";
                  return (
                    <span key={item.productId} style={{ display: "block", marginTop: 3 }}>
                      {selected?.name ?? item.name}: {reserved
                        ? `${item.quantity} units reserved for 1 complete bundle; ${available} units remain`
                        : `${available} units available, ${item.quantity} needed per bundle`}
                      .
                    </span>
                  );
                })}
              </p>
            )}
          </div>
          <div className="adm-fg">
            <label className="adm-fl" htmlFor="pf-tag">Tag</label>
            <input id="pf-tag" className="adm-in" value={draft.tag} placeholder="e.g. Bestseller" onChange={(e) => set("tag", e.target.value)} />
          </div>
          <div className="adm-fg">
            <label className="adm-fl" htmlFor="pf-desc">{isOffer ? "Offer description" : "Description"}</label>
            <textarea id="pf-desc" className="adm-ta" rows={3} value={draft.description} onChange={(e) => set("description", e.target.value)} />
          </div>

          <div className="p-pack">
            <div className="p-pack-h">
              <div>
                <b>Know your pack</b>
                <small>Ingredients, benefits &amp; usage instructions · optional</small>
              </div>
              <Toggle
                checked={draft.packEnabled}
                label="Show Know your pack on the product page"
                onChange={(v) => set("packEnabled", v)}
              />
            </div>
            {draft.packEnabled ? (
              <div className="p-pack-b">
                <p className="p-pack-sub">Ingredients &amp; Benefits</p>
                <div className="adm-fg">
                  <label className="adm-fl" htmlFor="pf-pack-ing">Ingredients</label>
                  <textarea
                    id="pf-pack-ing"
                    className="adm-ta"
                    rows={3}
                    maxLength={600}
                    placeholder="e.g. Urad dal · chana dal · red chilli · curry leaves · salt"
                    value={draft.packIngredients}
                    onChange={(e) => set("packIngredients", e.target.value)}
                  />
                </div>
                <div className="adm-fg">
                  <label className="adm-fl" htmlFor="pf-pack-benefits">Benefits</label>
                  <textarea
                    id="pf-pack-benefits"
                    className="adm-ta"
                    rows={3}
                    maxLength={1200}
                    placeholder="What the ingredients bring, such as protein, fibre or warmth…"
                    value={draft.packBenefits}
                    onChange={(e) => set("packBenefits", e.target.value)}
                  />
                </div>
                <div className="adm-fg">
                  <label className="adm-fl" htmlFor="pf-pack-how-to-use">How to use</label>
                  <textarea
                    id="pf-pack-how-to-use"
                    className="adm-ta"
                    rows={3}
                    maxLength={2000}
                    placeholder="Add product-specific preparation or serving instructions."
                    value={draft.packHowToUse}
                    onChange={(e) => set("packHowToUse", e.target.value)}
                  />
                </div>
                <div className="adm-fg">
                  <label className="adm-fl" htmlFor="pf-pack-eat">
                    Who can eat <span className="p-pack-hint">one point per line</span>
                  </label>
                  <textarea
                    id="pf-pack-eat"
                    className="adm-ta"
                    rows={4}
                    placeholder="One point per line, such as adults and older children."
                    value={draft.packWhoCanEat}
                    onChange={(e) => set("packWhoCanEat", e.target.value)}
                  />
                </div>
                <div className="adm-fg">
                  <label className="adm-fl" htmlFor="pf-pack-careful">
                    Who should be careful <span className="p-pack-hint">one point per line</span>
                  </label>
                  <textarea
                    id="pf-pack-careful"
                    className="adm-ta"
                    rows={4}
                    placeholder="One point per line, such as people with a chilli allergy."
                    value={draft.packWhoShouldBeCareful}
                    onChange={(e) => set("packWhoShouldBeCareful", e.target.value)}
                  />
                </div>
                <p className="p-pack-note">These appear under the description on the product page. Only boxes with text are shown, so leave a box empty to skip that card; clearing every box hides the section.</p>
              </div>
            ) : (
              <p className="p-pack-note">Hidden on the product page. Switch on to list ingredients, benefits, usage instructions, and who the pack suits.</p>
            )}
          </div>

          <div className="adm-fl">SKU number</div>
          <div className="p-bc">
            <span>{sku || "Assigned when you save"}</span>
          </div>

          <div className="p-vis">
            <span>
              Visible on website
              <small className="adm-muted" style={{ display: "block", fontSize: 11.5, fontWeight: 400 }}>
                Master switch. Off hides it from every page.
              </small>
            </span>
            <Toggle checked={draft.visible} label="Visible on every page" onChange={(v) => set("visible", v)} />
          </div>

          <div className="p-btns" style={{ marginTop: "auto" }}>
            <button className="adm-btn pri lg" onClick={save} disabled={busy || uploading}>{busy ? "Saving…" : isNew ? isOffer ? "Create offer" : "Add product" : "Save changes"}</button>
            <button className="adm-btn lg" onClick={() => setModal("preview")} disabled={!draft.name.trim()}>Preview</button>
            {isNew ? (
              <button className="adm-btn lg sp" disabled={busy} onClick={closePanel}>Cancel</button>
            ) : (
              <button className="adm-btn dng lg sp" onClick={() => setModal("remove")}>Remove</button>
            )}
          </div>
        </section>
        )}
      </div>

      {newOfferComponent && (
        <Modal
          title="Add a new product to this combo"
          onClose={() => {
            if (!newOfferComponentSaving) setNewOfferComponent(null);
          }}
          wide
          footer={
            <>
              <button
                type="button"
                className="adm-btn"
                onClick={() => setNewOfferComponent(null)}
                disabled={newOfferComponentSaving}
              >
                Cancel
              </button>
              <button
                type="button"
                className="adm-btn pri"
                onClick={addNewOfferComponent}
                disabled={newOfferComponentSaving}
              >
                {newOfferComponentSaving ? "Adding…" : "Add product to combo"}
              </button>
            </>
          }
        >
          <p className="adm-muted" style={{ margin: "0 0 16px", fontSize: 13 }}>
            Add the product name and pack details here. It will be saved as a hidden combo component; set the combo’s selling price in the offer form.
          </p>
          <div className="adm-fg">
            <label className="adm-fl" htmlFor="offer-new-name">Product name</label>
            <input
              id="offer-new-name"
              className="adm-in"
              maxLength={120}
              value={newOfferComponent.name}
              onChange={(e) => updateNewOfferComponent({ name: e.target.value })}
              autoFocus
            />
          </div>
          <div className="adm-fg">
            <span className="adm-fl">Product pack sizes</span>
            <div style={{ display: "grid", gap: 8 }}>
              {newOfferComponent.packSizes.map((size, index) => (
                <div key={index} style={{ display: "flex", gap: 8 }}>
                  <input
                    id={`offer-new-pack-size-${index}`}
                    className="adm-in"
                    maxLength={40}
                    placeholder="e.g. 200 g"
                    value={size}
                    onChange={(e) => {
                      const value = e.target.value;
                      setNewOfferComponent((current) => {
                        if (!current) return current;
                        const packSizes = [...current.packSizes];
                        packSizes[index] = value;
                        return { ...current, packSizes };
                      });
                    }}
                    aria-label={`Pack size ${index + 1}`}
                  />
                  {newOfferComponent.packSizes.length > 1 && (
                    <button
                      type="button"
                      className="adm-btn sm"
                      onClick={() => {
                        setNewOfferComponent((current) => {
                          if (!current) return current;
                          const packSizes = current.packSizes.filter((_, sizeIndex) => sizeIndex !== index);
                          return { ...current, packSizes };
                        });
                      }}
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>
            <button
              type="button"
              className="adm-btn sm"
              style={{ marginTop: 8 }}
              disabled={newOfferComponent.packSizes.length >= 8}
              onClick={() => updateNewOfferComponent({ packSizes: [...newOfferComponent.packSizes, ""] })}
            >
              + Add pack size
            </button>
          </div>
          <div className="adm-fg">
            <label className="adm-fl" htmlFor="offer-new-quantity">Units of this product per combo</label>
            <input
              id="offer-new-quantity"
              className="adm-in"
              type="number"
              min={1}
              max={1000}
              step={1}
              value={newOfferComponent.quantity}
              onChange={(e) => updateNewOfferComponent({ quantity: e.target.value })}
            />
          </div>
        </Modal>
      )}

      {offerStockPrompt && promptProduct && (
        <Modal
          title={`Use units from ${promptProduct.name}?`}
          onClose={() => setOfferStockPrompt(null)}
          footer={
            <>
              <button type="button" className="adm-btn" onClick={() => setOfferStockPrompt(null)}>Cancel</button>
              <button
                type="button"
                className="adm-btn dng"
                disabled={promptAvailable < 1}
                onClick={() => applyOfferStockChoice("full")}
              >
                Take all units
              </button>
              <button
                type="button"
                className="adm-btn pri"
                onClick={() => {
                  if (offerStockPrompt.mode !== "custom") {
                    setOfferStockPrompt((current) => current && { ...current, mode: "custom" });
                    return;
                  }
                  applyOfferStockChoice("custom", Number(offerStockPrompt.customQuantity));
                }}
              >
                {offerStockPrompt.mode === "custom" ? "Use custom units" : "Enter custom units"}
              </button>
            </>
          }
        >
          <p className="adm-muted" style={{ lineHeight: 1.55 }}>
            Available for <b>{offerStockPrompt.packSize || "this pack"}</b>: <b>{promptAvailable}</b> units.
          </p>
          {offerStockPrompt.mode === "custom" ? (
            <div className="adm-fg" style={{ marginTop: 14 }}>
              <label className="adm-fl" htmlFor="offer-custom-units">Units to take from this product</label>
              <input
                id="offer-custom-units"
                className="adm-in"
                type="number"
                min={1}
                max={promptAvailable}
                step={1}
                value={offerStockPrompt.customQuantity}
                onChange={(e) => setOfferStockPrompt((current) => current && { ...current, customQuantity: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") applyOfferStockChoice("custom", Number(offerStockPrompt.customQuantity));
                }}
              />
              <p className="adm-muted" style={{ marginTop: 7, fontSize: 12, lineHeight: 1.5 }}>
                This amount will be subtracted. The original product stays visible.
              </p>
            </div>
          ) : (
            <div style={{ display: "grid", gap: 10, marginTop: 14 }}>
              <div className="adm-note">
                <b>Take all units:</b> subtract all available units and hide the original product.
              </div>
              <div className="adm-note">
                <b>Enter custom units:</b> type only the amount you want to subtract. The original product stays visible.
              </div>
            </div>
          )}
        </Modal>
      )}
      {lastPageTarget && (() => {
        const target = lastPageTarget.product;
        const isHidden = !target.visible;
        const targetPage = pageTitle(lastPageTarget.page);
        const choosingPages = Boolean(lastPageTarget.choosingPages);
        const selectedPages = lastPageTarget.selectedPages ?? [];
        const toggleChosenPage = (pageId: ProductPage) => {
          const next = selectedPages.includes(pageId)
            ? selectedPages.filter((id) => id !== pageId)
            : [...selectedPages, pageId];
          setLastPageTarget((current) => (current ? { ...current, selectedPages: next } : null));
        };

        if (choosingPages) {
          return (
            <Modal
              title={`Where should ${target.name} go live?`}
              onClose={() => setLastPageTarget(null)}
              footer={
                <>
                  <button type="button" className="adm-btn" onClick={() => setLastPageTarget(null)}>Cancel</button>
                  <button
                    type="button"
                    className="adm-btn pri"
                    disabled={selectedPages.length === 0}
                    onClick={() => {
                      setLastPageTarget(null);
                      void toggleVisible(target, true, selectedPages);
                    }}
                  >
                    Make live
                  </button>
                </>
              }
            >
              <p style={{ color: "var(--text)", lineHeight: 1.55, marginBottom: 12 }}>
                <b>{target.name}</b> has no selected page yet. Choose where to make it live:
              </p>
              <div style={{ display: "grid", gap: 8 }}>
                {PAGES.map((page) => {
                  const checked = selectedPages.includes(page.id);
                  return (
                    <label
                      key={page.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "10px 12px",
                        borderRadius: 10,
                        border: `1.5px solid ${checked ? "rgba(59,90,58,.45)" : "rgba(0,0,0,.1)"}`,
                        background: checked ? "rgba(59,90,58,.05)" : "#fff",
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        className="adm-cb"
                        checked={checked}
                        onChange={() => toggleChosenPage(page.id)}
                      />
                      <span>
                        <b style={{ display: "block", fontSize: 13.5, color: "var(--ink)" }}>
                          {page.id === "ecommerce" ? "Shop" : page.id === "distributors" ? "Dist." : "Export"}
                        </b>
                        <small style={{ display: "block", fontSize: 12, color: "var(--muted)" }}>{page.title}</small>
                      </span>
                    </label>
                  );
                })}
              </div>
            </Modal>
          );
        }

        return (
          <Modal
            title={isHidden ? `${target.name} is hidden` : `Remove ${target.name}?`}
            onClose={() => setLastPageTarget(null)}
            footer={
              <>
                <button type="button" className="adm-btn" onClick={() => setLastPageTarget(null)}>Cancel</button>
                <button
                  type="button"
                  className={isHidden ? "adm-btn pri" : "adm-btn"}
                  onClick={() => {
                    if (isHidden && target.channels.length === 0) {
                      setLastPageTarget({
                        ...lastPageTarget,
                        choosingPages: true,
                        selectedPages: [],
                      });
                      return;
                    }
                    setLastPageTarget(null);
                    void toggleVisible(target, isHidden);
                  }}
                >
                  {isHidden ? "Make live" : "Hide product"}
                </button>
                <button
                  type="button"
                  className="adm-btn dng"
                  onClick={async () => {
                    setLastPageTarget(null);
                    const res = await mutate(`/api/admin/products/${target.id}`, "DELETE", undefined, `${target.name} removed permanently.`);
                    if (res.ok && selectedId === target.id) closePanel();
                  }}
                >
                  Yes, remove permanently
                </button>
              </>
            }
          >
            <p style={{ color: "var(--text)", lineHeight: 1.55 }}>
              {isHidden ? (
                <>
                  <b>{target.name}</b> is currently hidden on <b>{targetPage}</b>.
                  Do you want to make it live again or remove it permanently?
                </>
              ) : (
                <>
                  <b>{target.name}</b> is only listed on <b>{targetPage}</b>.
                  Do you want to remove it permanently or hide it instead?
                </>
              )}
            </p>
            <p className="adm-muted" style={{ marginTop: 10, fontSize: 12.5, lineHeight: 1.5 }}>
              {isHidden ? (
                <>
                  <b>Make live</b> moves it back to the <b>Live</b> tab so customers can see it again.{" "}
                  <b>Yes, remove permanently</b> deletes the product and its photos (past orders keep their line items).
                </>
              ) : (
                <>
                  <b>Hide product</b> keeps it saved under the <b>Hidden</b> tab so you can show it again anytime.{" "}
                  <b>Yes, remove permanently</b> deletes the product and its photos (past orders keep their line items).
                </>
              )}
            </p>
          </Modal>
        );
      })()}
      {modal === "remove" && product && (
        <ConfirmModal
          title={`Remove ${product.name}?`}
          body="This deletes the product and its photos. Past orders keep their line items. This can't be undone."
          confirmLabel="Remove product"
          onConfirm={async () => {
            const res = await mutate(`/api/admin/products/${product.id}`, "DELETE", undefined, `${product.name} removed.`);
            if (res.ok) closePanel();
          }}
          onClose={() => setModal(null)}
        />
      )}
      {modal === "preview" && (
        <Modal title="Preview" onClose={() => setModal(null)} footer={<button className="adm-btn" onClick={() => setModal(null)}>Close</button>} noScroll>
          <ProductPreviewCard
            name={draft.name}
            tag={draft.tag}
            packSize={draft.packSizes.map((s) => s.trim()).filter(Boolean).join(" · ")}
            description={draft.description}
            price={previewPrices.price}
            originalPrice={previewPrices.originalPrice}
            images={draft.media.filter((item) => item.type === "image").map((item) => item.url)}
            visible={draft.visible}
            color={tint}
          />
        </Modal>
      )}
    </>
  );
}

