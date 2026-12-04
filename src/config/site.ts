// Store-wide settings.
export const site = {
  brand: "BRAUNING",
  tagline: "Oberflächentechnik",
  subline: "& Metallaufarbeitung",
  // Used for demo-mode prices only; with Shopify connected the store currency wins.
  currency: "EUR",
  locale: "de-DE",
  nav: [
    { label: "Signet Rings", href: "#" },
    { label: "Collection", href: "#" },
    { label: "Ring Configurator", href: "/", active: true },
    { label: "Sample Rings", href: "#" },
  ],
  navRight: [
    { label: "About Us", href: "#" },
    { label: "Ring Guide", href: "#" },
  ],
} as const;
