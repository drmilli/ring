// Server-only Shopify Admin credentials. Never import this module into client UI.
export const adminDomain = () => process.env.SHOPIFY_ADMIN_DOMAIN || process.env.SHOPIFY_STORE_DOMAIN;

export function adminConfigured() {
  return Boolean(adminDomain() && (process.env.SHOPIFY_ADMIN_TOKEN ||
    (process.env.SHOPIFY_CLIENT_ID && process.env.SHOPIFY_CLIENT_SECRET)));
}

let cached: { key: string; token: string; expiresAt: number } | undefined;
let pending: { key: string; promise: Promise<string> } | undefined;

/** Existing access tokens remain supported; new owned-store apps renew tokens automatically. */
export async function adminAccessToken(): Promise<string> {
  if (process.env.SHOPIFY_ADMIN_TOKEN) return process.env.SHOPIFY_ADMIN_TOKEN;
  const domain = adminDomain();
  const clientId = process.env.SHOPIFY_CLIENT_ID;
  const clientSecret = process.env.SHOPIFY_CLIENT_SECRET;
  if (!domain || !clientId || !clientSecret) throw new Error("Shopify Admin credentials are missing");
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(domain))
    throw new Error("Shopify Admin domain must be the store's myshopify.com hostname");
  const key = JSON.stringify([domain, clientId, clientSecret]);
  if (cached?.key === key && cached.expiresAt > Date.now() + 60_000) return cached.token;
  if (pending?.key === key) return pending.promise;

  const promise = (async () => {
    const res = await fetch(`https://${domain}/admin/oauth/access_token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "client_credentials", client_id: clientId, client_secret: clientSecret }),
      cache: "no-store",
    });
    // Do not log response bodies or credentials on authentication failure.
    if (!res.ok) throw new Error(`Shopify Admin authentication failed (${res.status}). Check app installation and organization.`);
    const data = await res.json() as { access_token?: string; expires_in?: number };
    if (!data.access_token || typeof data.expires_in !== "number" || !Number.isFinite(data.expires_in) || data.expires_in <= 0)
      throw new Error("Invalid Shopify Admin token response");
    cached = { key, token: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
    return data.access_token;
  })();
  pending = { key, promise };
  try { return await promise; }
  finally { if (pending?.promise === promise) pending = undefined; }
}
