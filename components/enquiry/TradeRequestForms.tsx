"use client";

import { useState } from "react";
import type { Product } from "@/types";
import EnquiryForm from "./EnquiryForm";
import TradeSampleRequestForm from "./TradeSampleRequestForm";

type TradeRequestProduct = Pick<Product, "id" | "name" | "packSize" | "packSizes">;
type RequestType = "quote" | "sample";
type TradeChannel = "distributors" | "export";

export default function TradeRequestForms({
  channel,
  products,
}: {
  channel: TradeChannel;
  products: TradeRequestProduct[];
}) {
  const [requestType, setRequestType] = useState<RequestType>("quote");
  const isExport = channel === "export";
  const quoteLabel = isExport ? "Export quote" : "Wholesale enquiry";
  const quoteTitle = isExport ? "Request an export quote" : "Enquire about a partnership";
  const quoteDescription = isExport
    ? "Get pricing for your order"
    : "Discuss wholesale pricing and distribution";

  return (
    <div className="mx-auto mt-10 max-w-4xl">
      <div role="group" aria-label="Choose a request type" className="mx-auto grid max-w-2xl gap-3 sm:grid-cols-2">
        <button
          type="button"
          aria-pressed={requestType === "quote"}
          onClick={() => setRequestType("quote")}
          className={`focus-ring rounded-2xl border p-4 text-left transition-colors sm:p-5 ${
            requestType === "quote"
              ? "border-forest bg-forest text-cream shadow-soft"
              : "border-forest/15 bg-white/80 text-forest hover:border-leaf"
          }`}
        >
          <span className="block font-display text-lg font-semibold">{quoteLabel}</span>
          <span className={`mt-1 block text-sm ${requestType === "quote" ? "text-cream/75" : "text-ink/60"}`}>
            {quoteDescription}
          </span>
        </button>
        <button
          type="button"
          aria-pressed={requestType === "sample"}
          onClick={() => setRequestType("sample")}
          className={`focus-ring rounded-2xl border p-4 text-left transition-colors sm:p-5 ${
            requestType === "sample"
              ? "border-forest bg-forest text-cream shadow-soft"
              : "border-forest/15 bg-white/80 text-forest hover:border-leaf"
          }`}
        >
          <span className="block font-display text-lg font-semibold">Product sample</span>
          <span className={`mt-1 block text-sm ${requestType === "sample" ? "text-cream/75" : "text-ink/60"}`}>
            Try products before ordering
          </span>
        </button>
      </div>

      <div className="mt-5 rounded-[2rem] bg-white p-6 text-ink shadow-lift sm:p-8 md:p-10">
        <div hidden={requestType !== "quote"}>
          <h2 className="font-display text-2xl font-semibold text-forest sm:text-3xl">{quoteTitle}</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink/65">
            {isExport
              ? "Share your destination, product requirements, and quantities to receive an export quotation."
              : "Tell us about your business and requirements. Our team will send wholesale details and help you get started."}
          </p>
          <EnquiryForm type={isExport ? "export" : "distributor"} products={products} />
        </div>
        <div hidden={requestType !== "sample"}>
          <h2 className="font-display text-2xl font-semibold text-forest sm:text-3xl">Request a sample kit</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink/65">
            Tell us which products you would like to try and where to send them.
          </p>
          <TradeSampleRequestForm channel={channel} products={products} />
        </div>
      </div>
    </div>
  );
}
