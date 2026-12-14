// Store-wide settings.
export const site = {
  brand: "Skars",
  tagline: "Jewelry",
  logo: "/logo.png",
  // Used for demo-mode prices only; with Shopify connected the store currency wins.
  currency: "EUR",
  locale: "de-DE",
  nav: [
    { label: "Siegelringe", href: "#" },
    { label: "Kollektion", href: "#" },
    { label: "Ringkonfigurator", href: "/", active: true },
    { label: "Musterringe", href: "#" },
  ],
  navRight: [
    { label: "Über uns", href: "#" },
    { label: "Ringratgeber", href: "#" },
  ],
} as const;
