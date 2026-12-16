import type { Metadata } from "next";
import { Cormorant_Garamond, Great_Vibes, Manrope } from "next/font/google";
import { site } from "@/config/site";
import "./globals.css";

const ui = Manrope({ subsets: ["latin", "latin-ext"], variable: "--font-ui" });
// Engraving fonts. The 3D viewer reads these CSS variables to draw engraving text.
const serif = Cormorant_Garamond({ subsets: ["latin", "latin-ext"], weight: ["500", "600"], variable: "--font-engrave-serif" });
const script = Great_Vibes({ subsets: ["latin", "latin-ext"], weight: "400", variable: "--font-engrave-script" });

export const metadata: Metadata = {
  title: `Ringkonfigurator · ${site.brand} ${site.tagline}`,
  description: "Gestalten Sie Ihren Siegelring in 3D: Modell, Gravur, Größe, Beschichtung und Oberfläche wählen.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body className={`${ui.variable} ${serif.variable} ${script.variable} font-sans [--font-engrave-sans:var(--font-ui)]`}>
        {children}
      </body>
    </html>
  );
}
