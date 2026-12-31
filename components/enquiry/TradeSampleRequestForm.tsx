"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowIcon, CloseIcon, PlusIcon } from "@/components/ui/Icons";
import SelectDropdown from "@/components/ui/SelectDropdown";
import { useAuth } from "@/context/AuthContext";
import { getAccessToken } from "@/services/auth";
import type { Product } from "@/types";
import CountrySelect, { DEFAULT_COUNTRY_CODE, type Country } from "./CountrySelect";

type SampleChannel = "distributors" | "export";
type SampleProduct = Pick<Product, "id" | "name">;
type ProductRow = { key: number; productId: string };
type FieldErrors = Partial<Record<"company" | "country" | "city" | "products" | "whatsapp" | "email", string>>;

const field =
  "w-full rounded-xl border border-forest/10 bg-cream/60 px-4 py-3 text-ink outline-none transition-all placeholder:text-ink/35 focus:border-leaf focus:bg-white focus:ring-4 focus:ring-leaf/15";
const invalidField = "border-red-500 bg-red-50/60 focus:border-red-500 focus:ring-red-500/15";
const label = "mb-2 block text-sm font-semibold text-forest";
const cityPattern = /^[\p{L}\p{M} .'-]+$/u;

export default function TradeSampleRequestForm({
  channel,
  products,
}: {
  channel: SampleChannel;
  products: SampleProduct[];
}) {
  const { user } = useAuth();
  const [status, setStatus] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [company, setCompany] = useState("");
  const [country, setCountry] = useState<Country>(
    channel === "distributors" ? { code: DEFAULT_COUNTRY_CODE, name: "India" } : { code: "", name: "" },
  );
  const [city, setCity] = useState("");
  const [rows, setRows] = useState<ProductRow[]>([{ key: 0, productId: "" }]);
  const nextRowKey = useRef(1);
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState(user?.email ?? "");

  // Prefill email if the signed-in user finishes loading after mount.
  useEffect(() => {
    if (user?.email) setEmail((cur) => cur || user.email);
  }, [user?.email]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status === "sending") return;
    const formData = new FormData(event.currentTarget);
    const targetProducts = rows.map((row) => row.productId).filter(Boolean);
    const next: FieldErrors = {};
    if (!company.trim()) next.company = "Enter your company name.";
    if (!country.code || !country.name.trim()) next.country = "Select a country from the list.";
    if (!city.trim()) next.city = "Enter your destination city.";
    else if (!cityPattern.test(city.trim())) next.city = "Use letters, spaces, periods, apostrophes, or hyphens for the city.";
    if (!targetProducts.length) next.products = "Select at least one product.";
    if (rows.some((row) => !row.productId)) next.products = "Choose a product for each row or remove the empty row.";
    if (!/^\d{10,15}$/.test(whatsapp)) next.whatsapp = "Enter 10 to 15 digits only.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = "Enter a valid email address.";
    setErrors(next);
    if (Object.keys(next).length) {
      setError("Please complete the highlighted fields before sending.");
      return;
    }

    setError("");
    setStatus("sending");
    try {
      const token = await getAccessToken();
      const response = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          type: "sample",
          channel,
          website: formData.get("website") ?? "",
          company: company.trim(),
          phone: whatsapp.trim(),
          email: email.trim(),
          country: country.name.trim(),
          countryCode: country.code,
          city: city.trim(),
          targetProducts,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(payload.error || "Something went wrong. Please try again.");
      setStatus("done");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Something went wrong. Please try again.");
      setStatus("idle");
    }
  };

  if (status === "done") {
    return (
      <div className="rounded-xl bg-leaf/10 p-6 text-center" role="status">
        <p className="font-display text-xl font-semibold text-forest">Sample request received</p>
        <p className="mt-2 text-sm leading-relaxed text-ink/70">
          Our trade team will review your requested products and contact you by WhatsApp or email.
        </p>
      </div>
    );
  }

  const classFor = (key: keyof FieldErrors) => `${field} ${errors[key] ? invalidField : ""}`;

  return (
    <form className="space-y-5" onSubmit={submit} noValidate>
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="absolute -left-[10000px] h-px w-px"
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="sample-company" className={label}>Company name</label>
          <input
            id="sample-company"
            className={classFor("company")}
            maxLength={120}
            autoComplete="organization"
            value={company}
            onChange={(event) => {
              setCompany(event.target.value);
              setErrors((current) => ({ ...current, company: undefined }));
            }}
            aria-invalid={Boolean(errors.company)}
          />
          {errors.company && <p className="mt-1.5 text-xs font-semibold text-red-600" role="alert">{errors.company}</p>}
        </div>
        <div>
          <label htmlFor="sample-country" className={label}>Destination country</label>
          <CountrySelect
            id="sample-country"
            value={country}
            onChange={(picked) => {
              setCountry(picked);
              setErrors((current) => ({ ...current, country: undefined }));
            }}
            invalid={Boolean(errors.country)}
            inputClassName={classFor("country")}
          />
          {errors.country && <p className="mt-1.5 text-xs font-semibold text-red-600" role="alert">{errors.country}</p>}
        </div>
        <div>
          <label htmlFor="sample-city" className={label}>Destination city</label>
          <input
            id="sample-city"
            className={classFor("city")}
            maxLength={80}
            autoComplete="address-level2"
            value={city}
            onChange={(event) => {
              setCity(event.target.value.replace(/[^\p{L}\p{M} .'-]/gu, ""));
              setErrors((current) => ({ ...current, city: undefined }));
            }}
            aria-invalid={Boolean(errors.city)}
          />
          {errors.city && <p className="mt-1.5 text-xs font-semibold text-red-600" role="alert">{errors.city}</p>}
        </div>
        <div>
          <label htmlFor="sample-whatsapp" className={label}>WhatsApp number</label>
          <input
            id="sample-whatsapp"
            className={classFor("whatsapp")}
            type="tel"
            inputMode="numeric"
            maxLength={15}
            autoComplete="tel"
            placeholder="10 to 15 digits, including country code"
            value={whatsapp}
            onChange={(event) => {
              setWhatsapp(event.target.value.replace(/\D/g, "").slice(0, 15));
              setErrors((current) => ({ ...current, whatsapp: undefined }));
            }}
            aria-invalid={Boolean(errors.whatsapp)}
          />
          {errors.whatsapp && <p className="mt-1.5 text-xs font-semibold text-red-600" role="alert">{errors.whatsapp}</p>}
        </div>
      </div>
      <div>
        <span className={label}>Target products</span>
        <div className="space-y-3">
          {rows.map((row, index) => (
            <div key={row.key} className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <label htmlFor={`sample-product-${row.key}`} className="sr-only">Product {index + 1}</label>
                <SelectDropdown
                  id={`sample-product-${row.key}`}
                  variant="field"
                  value={row.productId}
                  placeholder="Select a product"
                  invalid={Boolean(errors.products)}
                  options={[
                    { value: "", label: "Select a product" },
                    ...products.map((product) => ({
                      value: product.id,
                      label: product.name,
                      disabled: rows.some((item) => item.key !== row.key && item.productId === product.id),
                    })),
                  ]}
                  onChange={(nextValue) => {
                    setRows((current) => current.map((item) => item.key === row.key ? { ...item, productId: nextValue } : item));
                    setErrors((current) => ({ ...current, products: undefined }));
                  }}
                />
              </div>
              {rows.length > 1 && (
                <button
                  type="button"
                  onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}
                  aria-label={`Remove product ${index + 1}`}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink/45 transition-colors hover:bg-forest/5 hover:text-forest"
                >
                  <CloseIcon width={16} height={16} />
                </button>
              )}
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (rows.length >= 20) return;
              setRows((current) => [...current, { key: nextRowKey.current++, productId: "" }]);
            }}
            disabled={rows.length >= 20}
            className="inline-flex items-center gap-2 rounded-full border border-forest/20 px-4 py-2 text-sm font-semibold text-forest transition-colors hover:border-forest hover:bg-forest/5 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <PlusIcon width={16} height={16} />
            Add product
          </button>
          {!products.length && <span className="text-xs text-ink/55">No products are currently listed on this page.</span>}
        </div>
        {errors.products && <p className="mt-1.5 text-xs font-semibold text-red-600" role="alert">{errors.products}</p>}
      </div>
      <div>
        <label htmlFor="sample-email" className={label}>Your email address</label>
        <input
          id="sample-email"
          className={classFor("email")}
          type="email"
          maxLength={160}
          autoComplete="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setErrors((current) => ({ ...current, email: undefined }));
          }}
          aria-invalid={Boolean(errors.email)}
        />
        <p className="mt-1.5 text-xs leading-relaxed text-ink/50">
          Enter your email so our team can acknowledge your request and reply.
        </p>
        {errors.email && <p className="mt-1.5 text-xs font-semibold text-red-600" role="alert">{errors.email}</p>}
      </div>
      {error && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700" role="alert">{error}</p>}
      <button type="submit" disabled={status === "sending"} className="btn-primary disabled:opacity-60">
        {status === "sending" ? "Sending…" : "Request a Trade Sample Kit"}
        <ArrowIcon width={16} height={16} />
      </button>
    </form>
  );
}
