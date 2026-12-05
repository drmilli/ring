import { NextResponse } from "next/server";
import { ImageError, MAX_IMAGE_BYTES, saveEngravingImage } from "@/lib/engraving-images";

/**
 * Receives a face engraving image. The browser has already scaled it down and
 * re-encoded it as PNG (which also drops camera metadata); the server checks it
 * is a PNG of a sensible size and stores it.
 */
export async function POST(req: Request) {
  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > MAX_IMAGE_BYTES + 64 * 1024) {
    return NextResponse.json({ error: "The image is too large (4 MB at most)." }, { status: 413 });
  }
  const form = await req.formData().catch(() => null);
  const file = form?.get("image");
  if (!(file instanceof Blob)) return NextResponse.json({ error: "No image received." }, { status: 400 });

  try {
    const url = await saveEngravingImage(new Uint8Array(await file.arrayBuffer()));
    return NextResponse.json({ url });
  } catch (err) {
    if (err instanceof ImageError) return NextResponse.json({ error: err.message }, { status: 400 });
    console.error(err);
    return NextResponse.json({ error: "The image could not be uploaded. Please try again." }, { status: 502 });
  }
}
