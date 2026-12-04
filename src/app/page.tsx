import { Configurator } from "@/components/configurator/Configurator";
import { Header, NavPills } from "@/components/layout/Header";
import { getPriceTable } from "@/lib/shopify/products";

// Prices are re-read from Shopify at most every 5 minutes.
export const revalidate = 300;

export default async function Page() {
  const prices = await getPriceTable();
  return (
    <>
      <Header />
      <NavPills />
      <Configurator prices={prices} />
    </>
  );
}
