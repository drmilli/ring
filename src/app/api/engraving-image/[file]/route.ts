import { readLocalEngravingImage } from "@/lib/engraving-images";

/** Serves face engraving images stored locally in demo mode. */
export async function GET(_req: Request, ctx: RouteContext<"/api/engraving-image/[file]">) {
  const { file } = await ctx.params;
  const bytes = await readLocalEngravingImage(file);
  if (!bytes) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/png",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
      // File names are random and never reused.
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
