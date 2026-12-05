import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PrintButton from "@/components/invoice/PrintButton";
import { orderLabel } from "@/lib/admin/format";
import { DOC_CSS, invoiceHtml, invoiceNumber } from "@/lib/admin/print";
import { validInvoiceToken } from "@/lib/server/invoiceToken";
import { mapCustomer, mapOrder } from "@/lib/server/model";
import { loadSettings } from "@/lib/server/orders";
import { serviceClient, serviceConfigured } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

/**
 * PUBLIC INVOICE — `/invoice/<number>?t=<token>`.
 *
 * No login and no PDF library: the same `invoiceHtml` the admin panel prints is rendered to a normal
 * page, so the customer can print it or save it as a PDF from the browser. The HMAC token in the link
 * (see lib/server/invoiceToken.ts) is what makes it safe to email — guessing an order number is not
 * enough to read someone else's invoice.
 */

function numberFrom(params: { number: string }, token: string | undefined) {
  const number = Number(params.number);
  if (!Number.isInteger(number) || number <= 0) return null;
  return validInvoiceToken(number, token ?? null) ? number : null;
}

export function generateMetadata({ params, searchParams }: { params: { number: string }; searchParams: { t?: string } }): Metadata {
  const number = numberFrom(params, searchParams.t);
  // A shared invoice link must never end up in a search engine.
  if (!number) return { title: "Invoice · Magna Eco Bites", robots: { index: false, follow: false } };
  return { title: `Invoice ${number} · Magna Eco Bites`, robots: { index: false, follow: false } };
}

export default async function InvoicePage({ params, searchParams }: { params: { number: string }; searchParams: { t?: string } }) {
  const number = numberFrom(params, searchParams.t);
  if (number === null || !serviceConfigured) notFound();

  const sb = serviceClient();
  const { data: row } = await sb
    .from("orders")
    .select("*, order_items(*), order_events(*)")
    .eq("number", number)
    .maybeSingle();
  if (!row) notFound();

  const [{ data: customerRow }, settings] = await Promise.all([
    sb.from("customers").select("id, name, phone, email, city, state, since, customer_notes(*)").eq("id", row.customer_id).maybeSingle(),
    loadSettings(sb),
  ]);

  const order = mapOrder(row);
  const label = orderLabel(order.number, settings.invoice.numberFormat);
  const customer = customerRow
    ? mapCustomer(customerRow)
    : { id: String(row.customer_id ?? ""), name: order.shipName, phone: order.shipPhone, email: order.email, city: order.location.city, state: order.location.state, since: order.placedAt, notes: [] };

  return (
    <main className="min-h-screen bg-[#f2efe7] px-3 py-6 print:bg-white print:p-0">
      <style dangerouslySetInnerHTML={{ __html: DOC_CSS }} />
      <div className="mx-auto max-w-[840px]">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3 print:hidden">
          <div>
            <p className="text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-ink/50">{invoiceNumber(label)}</p>
            <h1 className="font-display text-xl text-forest">Invoice for order {label}</h1>
          </div>
          <PrintButton />
        </div>

        <div
          className="overflow-hidden rounded-2xl bg-white p-2 shadow-sm print:rounded-none print:p-0 print:shadow-none"
          dangerouslySetInnerHTML={{ __html: invoiceHtml(order, customer, settings) }}
        />

        <p className="mt-4 text-center text-[0.7rem] leading-relaxed text-ink/50 print:hidden">
          This is a private, signed link — only someone who received it can open this invoice.
          <br />
          Questions about this order? Write to {settings.store.email || "us"}.
        </p>
      </div>
    </main>
  );
}
