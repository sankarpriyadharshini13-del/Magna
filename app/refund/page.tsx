import type { Metadata } from "next";
import SiteShell from "@/components/layout/SiteShell";
import PolicyArticle from "@/components/policies/PolicyArticle";
import { site } from "@/data/site";

export const metadata: Metadata = {
  title: "Refund Policy | Magna Eco Bites",
  description: "Damage-only refund policy for e-commerce orders placed with Magna Eco Bites.",
};

export default function RefundPage() {
  return (
    <SiteShell>
      <PolicyArticle
        title="Refund Policy — Magna Eco Bites"
        updated="December 2026"
        lead={[
          "Effective Date: 13 December 2026",
          "At Magna Eco Bites, we take great care in packing and dispatching your orders. Because our products are consumable goods, we follow a strict, damage-only refund policy. Please read the terms below carefully before placing an order on magnaecobites.com.",
        ]}
        sections={[
          {
            heading: "1. Scope & Applicability (E-Commerce Orders Only)",
            blocks: [
              {
                kind: "paragraph",
                text: "This Refund Policy applies exclusively to e-commerce (online retail) orders placed directly through magnaecobites.com.",
              },
              {
                kind: "paragraph",
                text: "This policy does not apply to wholesale orders, bulk/B2B purchases, supermarket/retailer supplies, white-label or private-label orders, or offline store purchases. Any claims for non-e-commerce transactions are governed separately by their respective commercial invoices or agreements.",
              },
            ],
          },
          {
            heading: "2. Eligibility for Refund (Damaged Items Only)",
            blocks: [
              {
                kind: "paragraph",
                text: "Refunds can be claimed only if the product arrives physically damaged (such as broken containers, torn/leaking primary packaging, or tampered seals caused during transit).",
              },
              {
                kind: "bullets",
                items: [
                  "Change of mind or accidental orders after dispatch",
                  "Taste, aroma, or personal preference",
                  "Opened, partially used, or consumed products (unless the damage was present at delivery)",
                  "Minor dents or creases on the outer courier carton that do not affect the sealed product inside",
                  "Failed deliveries due to an incorrect address or customer unavailability",
                ],
              },
            ],
          },
          {
            heading: "3. Mandatory 2-Day Reporting Window",
            blocks: [
              {
                kind: "paragraph",
                text: "Any transit damage must be reported to us within 2 days (48 hours) of delivery, based on the delivery timestamp recorded by our courier partner.",
              },
              {
                kind: "paragraph",
                text: "Claims submitted after 2 days from the date of delivery will not be eligible for a refund under any circumstances.",
              },
            ],
          },
          {
            heading: "4. How to Submit a Damage Claim",
            blocks: [
              {
                kind: "paragraph",
                text: "To process your refund request, follow these steps within 2 days of receiving your order:",
              },
              {
                kind: "bullets",
                items: [
                  "Capture clear proof: Take clear photographs (and a short unboxing video, if available) showing the damaged product clearly, the outer shipping box and inner packaging, and the shipping label/invoice attached to the package.",
                  `Contact our support team: Email us at ${site.email} or message us on WhatsApp at +91-${site.phone} with the subject line: Damage Claim – Order #[Your Order Number].`,
                  "Include details: Mention your Order ID, delivery date, a brief description of the damage, and attach the photos/video.",
                ],
              },
            ],
          },
          {
            heading: "5. Verification & Refund Processing",
            blocks: [
              {
                kind: "paragraph",
                text: "Our team will review your submitted proof and respond within 2–3 business days.",
              },
              {
                kind: "paragraph",
                text: "Once your damage claim is verified and approved, the refund will be initiated within 5–7 business days to your original payment method (UPI, debit/credit card, or net banking).",
              },
              {
                kind: "paragraph",
                text: "For Cash on Delivery (COD) orders (if applicable), approved refunds will be transferred via UPI or bank transfer after verifying your account details.",
              },
              {
                kind: "paragraph",
                text: "Magna Eco Bites reserves the right to reject claims that lack sufficient photographic/video evidence or fall outside the 2-day reporting window.",
              },
            ],
          },
          {
            heading: "6. Contact Us",
            blocks: [
              {
                kind: "paragraph",
                text: "For any questions regarding your online order or refund eligibility, reach out to us at:",
              },
              {
                kind: "bullets",
                items: [
                  "Brand: Magna Eco Bites",
                  "Website: magnaecobites.com",
                  `Email: ${site.email}`,
                  `Phone / WhatsApp: +91-${site.phone}`,
                  `Address: ${site.address}`,
                ],
              },
            ],
          },
        ]}
      />
    </SiteShell>
  );
}
