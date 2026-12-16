// Store-wide settings.
export const site = {
  brand: "Skars",
  tagline: "Jewelry",
  logo: "/logo.png",
  // Used for demo-mode prices only; with Shopify connected the store currency wins.
  currency: "EUR",
  locale: "de-DE",
  // Only expose navigation backed by an implemented configurator panel.
  nav: [
    { label: "Ringgröße", step: "size" },
    { label: "Siegelring", step: "model" },
    { label: "Gravur", step: "engraving" },
    { label: "Beschichtung", step: "metal" },
  ],
} as const;
