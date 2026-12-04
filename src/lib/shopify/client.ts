// Minimal Shopify Storefront API client. Server-side only: the token is read from
// the environment and never sent to the browser.

export function shopifyConfigured() {
  return Boolean(process.env.SHOPIFY_STORE_DOMAIN && process.env.SHOPIFY_STOREFRONT_TOKEN);
}

export async function storefront<T>(
  query: string,
  variables: Record<string, unknown> = {},
  { revalidate }: { revalidate?: number } = {},
): Promise<T> {
  const domain = process.env.SHOPIFY_STORE_DOMAIN;
  const version = process.env.SHOPIFY_API_VERSION || "2026-10";
  const res = await fetch(`https://${domain}/api/${version}/graphql.json`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Storefront-Access-Token": process.env.SHOPIFY_STOREFRONT_TOKEN!,
    },
    body: JSON.stringify({ query, variables }),
    ...(revalidate === undefined ? { cache: "no-store" as const } : { next: { revalidate } }),
  });
  const json = (await res.json()) as { data?: T; errors?: { message: string }[] };
  if (!res.ok || json.errors?.length || !json.data) {
    throw new Error(`Shopify Storefront API: ${json.errors?.map(e => e.message).join("; ") ?? res.status}`);
  }
  return json.data;
}
