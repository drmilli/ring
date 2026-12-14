// Storage for customer images engraved on the ring face. Server-side only.
//
// With SHOPIFY_ADMIN_TOKEN set (an Admin API token with the write_files scope),
// images go to the store's Files (Content > Files in the Shopify admin) and the
// order carries their cdn.shopify.com URL. Without it (demo mode), they are saved
// under .data/engraving-images and served by /api/engraving-image/[file]. That
// folder does not survive redeploys on serverless hosting, so production needs
// the Shopify token. Where the project folder is read-only (Vercel), demo uploads
// go to the temporary folder instead: enough to try the feature, but such files
// can disappear at any time.
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const MAX_IMAGE_SIDE = 2400;

const LOCAL_DIRS = [
  path.join(process.cwd(), ".data", "engraving-images"),
  path.join(tmpdir(), "engraving-images"),
];
const LOCAL_FILE = /^[0-9a-f-]{36}\.png$/;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export class ImageError extends Error {}

/** Checks that the bytes are a PNG of a sensible size; returns its dimensions. */
export function checkPng(bytes: Uint8Array) {
  if (bytes.length > MAX_IMAGE_BYTES) throw new ImageError("Das Bild ist zu groß (höchstens 4 MB).");
  if (bytes.length < 33 || PNG_SIGNATURE.some((b, i) => bytes[i] !== b)) {
    throw new ImageError("Bitte laden Sie ein PNG-, JPG- oder WebP-Bild hoch.");
  }
  // The IHDR chunk follows the signature: width and height as big-endian uint32.
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  if (!width || !height || width > MAX_IMAGE_SIDE || height > MAX_IMAGE_SIDE) {
    throw new ImageError("Die Bildabmessungen werden nicht unterstützt.");
  }
  return { width, height };
}

function adminConfigured() {
  return Boolean(process.env.SHOPIFY_ADMIN_TOKEN && (process.env.SHOPIFY_ADMIN_DOMAIN || process.env.SHOPIFY_STORE_DOMAIN));
}

/** Stores a checked PNG and returns the URL the configuration and order refer to. */
export async function saveEngravingImage(bytes: Uint8Array): Promise<string> {
  checkPng(bytes);
  const name = `${randomUUID()}.png`;
  if (adminConfigured()) return uploadToShopifyFiles(bytes, name);
  let lastError: unknown;
  for (const dir of LOCAL_DIRS) {
    try {
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, name), bytes);
      return `/api/engraving-image/${name}`;
    } catch (err) {
      lastError = err; // read-only file system: try the next folder
    }
  }
  throw lastError;
}

/** Reads a locally stored image (demo mode); null for unknown or malformed names. */
export async function readLocalEngravingImage(name: string): Promise<Uint8Array | null> {
  if (!LOCAL_FILE.test(name)) return null;
  for (const dir of LOCAL_DIRS) {
    const bytes = await readFile(path.join(dir, name)).catch(() => null);
    if (bytes) return bytes;
  }
  return null;
}

async function admin<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const domain = process.env.SHOPIFY_ADMIN_DOMAIN || process.env.SHOPIFY_STORE_DOMAIN;
  const version = process.env.SHOPIFY_API_VERSION || "2026-10";
  const res = await fetch(`https://${domain}/admin/api/${version}/graphql.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": process.env.SHOPIFY_ADMIN_TOKEN! },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
  });
  const json = (await res.json()) as { data?: T; errors?: { message: string }[] };
  if (!res.ok || json.errors?.length || !json.data) {
    throw new Error(`Shopify Admin API: ${json.errors?.map(e => e.message).join("; ") ?? res.status}`);
  }
  return json.data;
}

type UserErrors = { userErrors: { message: string }[] };

/** Staged upload, then fileCreate, then wait until Shopify has processed the image. */
async function uploadToShopifyFiles(bytes: Uint8Array, name: string): Promise<string> {
  const staged = await admin<{
    stagedUploadsCreate: UserErrors & {
      stagedTargets: { url: string; resourceUrl: string; parameters: { name: string; value: string }[] }[];
    };
  }>(
    `mutation Stage($input: [StagedUploadInput!]!) {
      stagedUploadsCreate(input: $input) {
        stagedTargets { url resourceUrl parameters { name value } }
        userErrors { message }
      }
    }`,
    { input: [{ resource: "IMAGE", filename: name, mimeType: "image/png", httpMethod: "POST", fileSize: String(bytes.length) }] },
  );
  const target = staged.stagedUploadsCreate.stagedTargets[0];
  if (!target) throw new Error(staged.stagedUploadsCreate.userErrors.map(e => e.message).join("; "));

  const form = new FormData();
  for (const p of target.parameters) form.append(p.name, p.value);
  form.append("file", new Blob([new Uint8Array(bytes)], { type: "image/png" }), name);
  const put = await fetch(target.url, { method: "POST", body: form });
  if (!put.ok) throw new Error(`Shopify staged upload failed: ${put.status}`);

  const created = await admin<{ fileCreate: UserErrors & { files: { id: string }[] } }>(
    `mutation Create($files: [FileCreateInput!]!) {
      fileCreate(files: $files) { files { id } userErrors { message } }
    }`,
    { files: [{ originalSource: target.resourceUrl, contentType: "IMAGE", alt: "Gravur Ringkopf" }] },
  );
  const id = created.fileCreate.files[0]?.id;
  if (!id) throw new Error(created.fileCreate.userErrors.map(e => e.message).join("; "));

  // Shopify processes the file asynchronously; its CDN URL appears when it is ready.
  for (let i = 0; i < 20; i++) {
    const node = await admin<{ node: { fileStatus: string; image: { url: string } | null } | null }>(
      `query File($id: ID!) { node(id: $id) { ... on MediaImage { fileStatus image { url } } } }`,
      { id },
    );
    if (node.node?.image?.url) return node.node.image.url;
    if (node.node?.fileStatus === "FAILED") throw new Error("Shopify could not process the image.");
    await new Promise(r => setTimeout(r, 750));
  }
  throw new Error("Shopify took too long to process the image.");
}
