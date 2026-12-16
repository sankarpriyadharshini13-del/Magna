import { defaultEmailTemplates } from "./emailTemplates";
import type { Settings } from "./types";
import { site } from "@/data/site";

/** Used until the owner saves Settings for the first time (the row is created on first save). */
export const defaultSettings = (): Settings => ({
  store: {
    name: "Magna Eco Bites",
    owner: "Magesh",
    address: site.address,
    phone: site.phone,
    email: site.email,
    gstin: "",
    udyam: "",
  },
  razorpay: {
    mode: "Live",
    upi: true,
    cards: true,
    netbanking: true,
    cod: false,
    payoutAccount: "",
    // Off by default: the site keeps working with the simulated test checkout until the owner
    // pastes real Razorpay keys and flips this switch in Admin → Settings.
    enabled: false,
    keyId: "",
    keySecret: "",
    webhookSecret: "",
    hasKeySecret: false,
    hasWebhookSecret: false,
  },
  notifications: { newOrder: true, lowStock: true, orderEmail: true, whatsapp: false, reviewReminder: true, abandonedCart: true },
  pages: { ecommerce: true, distributors: true, export: true },
  invoice: {
    footer: `Thank you for choosing natural. Questions? ${site.email}`,
    numberFormat: "MEB-0000",
    logo: null,
  },
  exportBrochure: {
    url: null,
    fileName: "",
    uploadedAt: null,
  },
  email: {
    enabled: false,
    emailjs: { serviceId: "", templateId: "", publicKey: "", privateKey: "", hasPrivateKey: false, fromName: "Magna Eco Bites" },
    reviewReminderDays: 5,
    abandonedCartHours: 4,
    templates: defaultEmailTemplates(),
  },
});

export const PRODUCT_COLORS = ["#c8602b", "#d9a441", "#3b5a3a", "#7a8fbf", "#b8654f", "#8a7a5a"];
