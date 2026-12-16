export const site = {
  name: "Magna Eco Bites",
  address: "No. 31A, Moorthy Nagar, 3rd Cross Street, Kathirvedu, Chennai - 600066, India",
  email: "ecommerce.magnaecobites@gmail.com",
  phone: "7604923540",
  nav: [
    { href: "/", label: "Home" },
    { href: "/shop", label: "Shop for Home" },
    { href: "/about", label: "About us" },
    { href: "/distributors", label: "Distributors" },
    { href: "/export", label: "Export" },
  ],
};

/** Differentiators — all taken from the existing site's own copy. Owner to confirm. */
export const differentiators = [
  {
    title: "Sourced & packed in Chennai",
    body: "Every pack is sourced and packed locally in Chennai. The founders can trace what goes in.",
    icon: "pin",
  },
  {
    title: "Our Traditional Way of Making",
    body: "Time-honoured recipes, ground on stone in Chennai. Small batches, no shortcuts to the taste you grew up with.",
    icon: "stone",
  },
  {
    title: "Small batches, family run",
    body: "Two founders run the show: Mageshwaran oversees sourcing and quality, and Sathish oversees our farm and factory. Small batches, made fresh.",
    icon: "family",
  },
] as const;
