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
   channel and create a storefront in it. Copy its **public** Storefront token
   into `SHOPIFY_STOREFRONT_TOKEN` (the client uses the public-token header).
   Enable product access and the cart/checkout permissions offered in the channel.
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
price of the selected model, coating and size. Coatings unavailable in the
selected size are disabled. A Shopify pricing outage disables purchasing and
shows a reload link; it never substitutes demo prices for a connected store.

**One engraving product**, handle `engraving`, with a single variant priced per
engraving. It is added as its own cart line, with quantity 1–4, one per engraved surface (face, underside, left and right).
If the service variant is missing or unavailable, engraved rings cannot be added.
Cart mutations check Shopify errors, and checkout rechecks current availability.

### What lands on the order

Each ring line carries line-item properties: model, coating, whole-ring finish,
inlay, stones, size, underside engraving text and font, image URLs and placement per image surface, and `_configuration`
(the encoded design; open `/?c=<value>` to load it in the configurator).

### Engraving images

Customers can engrave an uploaded image (logo, crest, monogram) on the face and either side. These three surfaces accept images only;
the underside accepts text (up to 20 characters). The browser scales it to at most 1200 px and re-encodes it as PNG; the
server caps the streamed multipart request at 4 MB plus 64 KB overhead, limits
the PNG file to 4 MB and 2400 px per side, then fully decodes and re-encodes it
with Sharp before storing it. Animated and malformed images are rejected. The order line then carries German `Gravurbild` properties with each image URL, inversion and placement
(size, horizontal/vertical offset and rotation).

For durable image storage, create an app in the store owner's Shopify Dev Dashboard
organization, release a version with `read_files` and `write_files`, and install it
on that store. Copy **Settings → Client ID / Client secret** into
`SHOPIFY_CLIENT_ID` / `SHOPIFY_CLIENT_SECRET`. The server obtains and renews
Admin tokens automatically. Client credentials require the app and store to
belong to the same Shopify organization; an app in an unrelated developer's
organization needs Shopify's OAuth installation flow instead.

An existing Admin access token can still be supplied as `SHOPIFY_ADMIN_TOKEN`;
it takes precedence, so leave it blank when using client credentials. A manually
supplied expiring token must be replaced when it expires.

Use the store's `*.myshopify.com` hostname from **Settings → Domains** for
`SHOPIFY_STORE_DOMAIN`, without a protocol or slash. `SHOPIFY_ADMIN_DOMAIN` can
stay blank when this is already that hostname. Keep `SHOPIFY_API_VERSION=2026-10`.
Put secrets in `.env.local` or your hosting environment, not `.env.example`, and
restart the dev server after changes.

Without Admin credentials, images are stored in `.data/engraving-images`, or a
temporary directory on read-only hosts. These files are not durable on serverless
hosting; configure Admin credentials before taking real image-engraved orders.

Shopify setup references:
- [Headless Storefront access](https://shopify.dev/docs/storefronts/headless/building-with-the-storefront-api/getting-started)
- [Dev Dashboard app setup](https://shopify.dev/docs/apps/build/dev-dashboard/create-apps-using-dev-dashboard)
- [Client credentials and token expiry](https://shopify.dev/docs/apps/build/authentication-authorization/client-credentials-grant)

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
`EngravingArea_Face`, `EngravingArea_FaceImage`, `EngravingArea_Band`,
`EngravingArea_Left`, `EngravingArea_Right`) and orientation (Y up, finger axis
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

## Current interface

One finish (polished or matte) applies to the whole ring; UN-0085 keeps its fixed
matte stripe. No current model offers an inlay. UN-0086 and UN-0091 have stones.
Customers choose size first, then a signet ring. Choosing a ring opens its
customization options; other rings stay hidden until “Siegelring ändern” is
selected. Reset starts at size; saved/shared designs open their selected ring.
Header navigation follows size, signet, engraving and coating. The size
panel includes a measurement guide. Unimplemented phone, appointment, search,
wishlist, account and store-page controls are not shown. The cart button opens
Shopify checkout when a cart exists, otherwise explains the empty/demo state.

Saved designs live in browser localStorage (up to 20). Share links encode the
configuration in `?c=`; there is no database or account-based design storage.

## Checks

`npm run typecheck` checks TypeScript; `npm test` runs regression tests for prices,
Shopify cart failures and image uploads. `npm run build` currently needs network
access to Google Fonts for the fonts imported in `src/app/layout.tsx`.
