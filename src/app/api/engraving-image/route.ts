import { readUploadForm, UploadTooLarge } from "@/lib/bounded-upload";
import { NextResponse } from "next/server";
import { ImageError, MAX_IMAGE_BYTES, saveEngravingImage } from "@/lib/engraving-images";

/**
 * Receives a face engraving image. The browser has already scaled it down and
 * re-encoded it as PNG (which also drops camera metadata); the server checks it
 * fully decodes and re-encodes the bounded PNG before storing it.
 */
export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await readUploadForm(req, MAX_IMAGE_BYTES + 64 * 1024);
  } catch (err) {
    if (err instanceof UploadTooLarge)
      return NextResponse.json({ error: "Das Bild ist zu groß (höchstens 4 MB)." }, { status: 413 });
    return NextResponse.json({ error: "Ungültiger Bild-Upload." }, { status: 400 });
  }
  const file = form.get("image");
  if (!(file instanceof Blob)) return NextResponse.json({ error: "Kein Bild empfangen." }, { status: 400 });

  if (file.size > MAX_IMAGE_BYTES)
    return NextResponse.json({ error: "Das Bild ist zu groß (höchstens 4 MB)." }, { status: 413 });

  try {
    const url = await saveEngravingImage(new Uint8Array(await file.arrayBuffer()));
    return NextResponse.json({ url });
  } catch (err) {
    if (err instanceof ImageError) return NextResponse.json({ error: err.message }, { status: 400 });
    console.error(err);
    return NextResponse.json({ error: "Das Bild konnte nicht hochgeladen werden. Bitte versuchen Sie es erneut." }, { status: 502 });
  }
}
