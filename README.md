# Signet Ring Configurator

A 3D configurator for the eight signet rings (UN-0085 – UN-0092), built with
Next.js, React Three Fiber and Tailwind. Configured rings go into a Shopify cart
and checkout happens on Shopify. The engineering specification is in
[docs.md](docs.md).

## Run it

```bash
npm install
npm run dev          # http://localhost:3000
npm run build        # production build
```

Without Shopify credentials the site runs in **demo mode**: prices come from
`src/data/catalog.ts` and "Add to Cart" only updates a local counter.

## Connect Shopify

1. Get a Storefront API access token: install Shopify's **Headless** sales
   channel and create a storefront in it (or use a custom app with Storefront
   API access). It needs product read access and cart/checkout read and write
   access.
2. Copy `.env.example` to `.env.local` and fill in the store domain and the
   Storefront access token.
3. Create the products below and make them available on the sales channel of
   the app.

### Products the configurator expects

**One product per ring**, with this handle and two options:

| Ring | Product handle |
|---|---|
| UN-0085 … UN-0092 | `signet-un-0085` … `signet-un-0092` |

| Option | Values (exactly as written) |
|---|---|
| `Coating` | `24K Gold`, `18K Gold`, `14K Gold`, `9K Gold`, `18K Rose Gold`, `Palladium`, `Black Ruthenium` |
| `Size` | `48`, `50`, `52` … `90` (German sizes: inner circumference in mm) |

Each Coating × Size variant carries its own price. The configurator shows the
lowest available price for each coating, and coatings with no available variant
are greyed out.

**One engraving product**, handle `engraving`, with a single variant priced per
engraving. It is added as its own cart line, with quantity 1 or 2 (face and/or
outside of the band).

### What lands on the order

Each ring line carries line-item properties: model, coating, face and band finish,
inlay, stones, size, engraving text and font per surface, and `_configuration`
(the encoded design; open `/?c=<value>` to load it in the configurator).

### Face images

Customers can engrave an uploaded image (logo, crest, monogram) on the face instead
of text. The browser scales it to at most 1200 px and re-encodes it as PNG; the
server checks it and stores it. The order line then carries "Engraving image
(face)" with the image URL, and "Engraving image inverted" when the customer chose
to engrave the light parts.

Set `SHOPIFY_ADMIN_TOKEN` (an Admin API token with the `write_files` scope, from a
custom app in the Shopify admin) so the images are stored in the store's Files.
Without it, they are saved in `.data/engraving-images` on the web server, which is
fine for development but is lost when serverless hosting redeploys. On Vercel,
where that folder is read-only, demo uploads go to the server's temporary folder
instead: enough to try the feature, but those files can vanish at any moment, so
set the token before taking real orders.

Handles, option values and the list of coatings live in
[src/data/catalog.ts](src/data/catalog.ts).

## Project layout

```text
src/app/                    page, layout, /api/cart route (Shopify cart)
src/components/configurator configurator layout, step panels, bottom bar
src/components/viewer/      3D viewer: lighting, camera, materials, engraving
src/data/catalog.ts         models, coatings, finishes, sizes, Shopify mapping
src/lib/configurator/       configuration schema, store, pricing
src/lib/shopify/            Storefront API client, products, cart
public/models/              ring GLBs (placeholders, see below)
tools/generate_rings.py     generates the placeholder GLBs
viewer/                     standalone GLB preview page
```

## 3D models

`public/models/*.glb` are code-generated approximations of the rings from the
reference videos. Replace them with the final Blender models using the same
file names, node names (`Shank`, `Face`, `Inlay`, `Stones`,
`EngravingArea_Face`, `EngravingArea_Band`) and orientation (Y up, finger axis
along Z, face pointing +Y, metres). See docs.md section 5.

Lighting uses `public/env/studio_small_08.hdr`, a CC0 studio HDRI from
[Poly Haven](https://polyhaven.com/a/studio_small_08).

The GLBs are compressed with [gltfpack](https://github.com/zeux/meshoptimizer)
(meshopt, about 0.7 MB each instead of 3.4–4.2 MB); the viewer decodes them
automatically. Compress new or replaced models with `npm run models:compress`
(all files in `public/models`, or name some: `npm run models:compress --
UN-0085.glb`). It keeps node names, materials, extras and UVs, which the
configurator relies on.

To regenerate the placeholders (this also compresses them): `python3 -m venv
.venv && .venv/bin/pip install numpy scikit-image fast-simplification && npm run
models`.
