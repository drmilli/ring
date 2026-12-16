# Engineering Specification
## 3D Ring Configurator Platform

Implementation reference, updated 16 December 2026. This document describes the
current application; future manufacturing requirements are listed in section 16.

# 1. Project Overview

A German-language signet ring configurator for Skars Jewelry. Customers select a
size, signet ring, engraving, coating and one whole-ring finish, preview the design in
3D, and purchase through Shopify. Saved designs are local to the browser; share
links contain the encoded configuration.

## 1.3 Ring Collection

| Model ID | Face shape | Default finish | Inlay | Stones | Engraving zones |
|---|---|---|---|---|---|
| UN-0085 | Octagon, 16.5 mm across × 14.5 mm along the finger, 10.5 mm flat edges with 3 mm corner cuts (client drawing); flat; band narrows on inward-curving sides from about 13 mm under the head to 7 mm at the bottom | Polished, with a fixed 2.5 mm matte stripe down the middle of the band | — | — | Face, band, left, right |
| UN-0086 | Same shape as UN-0092: cushion rectangle (about 14 × 17.2 mm), flat; tapering band | Polished | — | 1 small diamond in a sunken square seat near a face corner | Face, band, left, right |
| UN-0087 | Flat rhombus face ("Raute", client drawing), 23 mm along the finger × 18 mm across, with a flat facet falling from each edge; band narrows on inward-curving sides from about 24 mm under the head to 6.5 mm at the bottom | Polished | — | — | Face, band, left, right |
| UN-0088 | Oval (about 15.5 × 17 mm), flat; egg-shaped head | Polished | — | — | Face, band, left, right |
| UN-0089 | Long oval (about 14.8 × 17.9 mm), flat; egg-shaped head | Polished | — (the stripe in the video is a reflection; the shop photos show a plain face) | — | Face, band, left, right |
| UN-0090 | Long rectangle (about 13.4 × 17.8 mm), flat, running along the finger; very wide band tapering straight back | Polished | — (the stripe in the video is a reflection; the face is plain) | — | Face, band, left, right |
| UN-0091 | Flat cushion face 11 × 11 mm ("CZ", client drawing) with bevels falling away on every side; head 12.5 mm along the finger; band narrows on inward-curving sides to 6 mm at the bottom | Polished | — | A row of five stones in each side bevel | Face, band, left, right |
| UN-0092 | Cushion rectangle (about 14 × 17.2 mm), flat, slightly longer along the finger; tapering band | Polished | — | — (the dotted line in the video is the studio light strip reflecting on the rim) | Face, band, left, right |


No current model has an inlay. UN-0086 and UN-0091 have stones. All eight support
image engraving on the face, left and right sides, and text on the underside.
Dimensions above combine client drawings and visual estimates; see section 16.

# 2. Technology Stack

Next.js App Router, React, TypeScript, React Three Fiber, Drei, Three.js, Zustand,
Tailwind CSS, Zod, Sharp, Shopify Storefront and Admin APIs. There is no database.

# 3. System Architecture

The server page loads a size-specific Shopify price table. Client components
manage configuration and rendering. Route handlers validate cart requests and
image uploads. Shopify owns carts, checkout and orders. Images use Shopify Files
when configured, or local/temporary storage for development.

# 4. User Interface

Desktop uses a viewer and side panel; mobile places panels below the viewer.
Navigation follows size, signet ring, engraving and coating. Selecting a signet
opens customization and hides the other rings; “Siegelring ändern” reopens the
chooser. Reset starts at size, and saved/shared designs open the selected ring. The size
panel contains an expandable measurement guide. Unimplemented store navigation,
phone, appointment, search, wishlist and account controls are omitted.

## Coatings and finish

Seven coatings: 24K, 18K, 14K and 9K yellow gold; 18K rose gold; palladium; black
ruthenium. One polished or matte finish applies to the head and shank together.
UN-0085 retains a fixed matte stripe. Inlay infrastructure remains dormant; stone
models currently offer white stones only.

## Engraving

Face, left and right surfaces take PNG/JPG/WebP uploads, not text. Customers may
invert, scale, move and rotate images. The underside accepts up to 20 letters,
digits, spaces and supported punctuation, with serif, sans or script fonts.
The preview uses canvas textures on dedicated UV meshes, not manufacturing cuts.

# 5. 3D Model Engineering

## 5.1 Assets

Eight procedural approximations live in `public/models`. Generate with
`tools/generate_rings.py`, then compress with `tools/compress-models.mjs` (meshopt).
Final replacements must preserve names, UVs, extras and orientation: Y up, finger
axis Z, face +Y, units in metres. Size selection changes the order variant; the
preview uses a fixed reference geometry rather than regenerating ring dimensions.

## 5.2 Model Structure

- Ring
- Shank, Face, optional Shank_Stripe
- Optional Inlay and Stones
- EngravingArea_Face, EngravingArea_FaceImage
- EngravingArea_Band, EngravingArea_Left, EngravingArea_Right

Image areas may carry sizeMm, fit and holes metadata. Preserve this when replacing
models. `viewer/index.html` is a standalone preview tool.

## 5.3 Rendering

Local studio HDRI, physical metal materials, contact shadows, orbit controls,
camera presets and on-demand frames. Device pixel ratio is capped at 1.5. A WebGL
fallback allows configuration to continue if the viewer cannot run.

# 6. Source Layout

- `src/app`: page, layout and route handlers.
- `src/components/configurator`: panels, uploads, controls, save/share and summary.
- `src/components/viewer`: scene, materials, cameras and engraving textures.
- `src/data/catalog.ts`: model capabilities and Shopify option mapping.
- `src/lib/configurator`: schema, migrations, Zustand store and price calculation.
- `src/lib/shopify`: Storefront client, products and cart operations.
- `src/lib/engraving-images.ts`: image decoding and storage.
- `src/lib/bounded-upload.ts`: bounded multipart body reader.

# 7. Configuration State Management

The schema in `configuration.ts` is authoritative. Fields are modelId, coatingId,
finish, inlayId, stoneId, size and engraving. Finish is `polished` or `matte`.
Engraving contains face, band, left and right entries. Image entries store a URL,
inversion, zoom, x/y offsets and rotation; band stores text and font.

Switching models preserves coating, size, finish and supported engraving while
resetting unsupported inlay/stone options. Save/load stores up to 20 encoded
configurations in localStorage. Share links use URL-safe base64 JSON in `?c=`.
Legacy designs migrate old finishes, US sizes and engraving fields on decoding.

# 8. Backend API

| Method | Path | Behavior |
|---|---|---|
| GET | /api/cart | Current Shopify cart, or demo state |
| POST | /api/cart | Validate configuration and add ring plus engraving service |
| POST | /api/engraving-image | Validate, decode, re-encode and store PNG |
| GET | /api/engraving-image/[file] | Serve locally stored development image |

Cart IDs use an HttpOnly, SameSite=Lax cookie, secure in production. Prices come
from the exact model/coating/size variant. Unavailable sizes/coatings disable
purchase. Each engraved zone requires one service unit. Missing or unavailable
engraving service blocks engraved purchases. Cart mutations surface Shopify
userErrors; only a confirmed missing cart is replaced. Product availability is
fetched fresh when adding a ring; page prices cache for up to five minutes.

A pricing API failure returns an explicit unavailable state and disables purchase
instead of showing demo prices. Demo mode is used only without Storefront
credentials. Shopify checkout remains authoritative for final stock and price.

# 9. Configuration Workflow

Choose German size (48–90 in steps of 2), signet ring, optional inlay/stones when
supported, engraving, coating and whole-ring finish. Review the total, add to cart, and
open Shopify checkout. Save/share and reset remain available during configuration.

# 10. Performance

Meshopt-compressed GLBs, browser-only 3D loading, demand rendering and cached
engraving layers reduce loading and GPU work. Final assets still require visual
and device testing before replacing generated approximations.

# 11. Validation and Image Storage

Zod validates configurations on the server. Uploads are bounded while streaming
before multipart parsing (4 MB plus 64 KB framing). Individual PNGs are limited
to 4 MB and 2400 px per side, fully decoded and re-encoded with Sharp. Malformed
or animated images are rejected. Browser re-encoding alone is not trusted.

Image URLs must point to this application's image route or Shopify's CDN. Random
local file names are validated before reading. Production images need durable
Shopify Files storage via renewable client credentials (SHOPIFY_CLIENT_ID and
SHOPIFY_CLIENT_SECRET) or an existing SHOPIFY_ADMIN_TOKEN; local/tmp files can disappear on
serverless redeploys. See README and .env.example for setup.

# 12. Verification

`npm run typecheck`, `npm test` and `npm run build`. Regression tests cover exact
size pricing, unavailable engraving, Shopify failures, mutation errors and PNG
validation/body limits. Build-time Google Font downloads require network access.
Browser rendering, mobile interaction and a real Shopify checkout require manual
integration checks; unit tests do not establish manufacturing accuracy.

# 13. Implementation Status

The configurator, local design storage, share links, viewer and Shopify integration
are implemented. Account storage, general store pages and a separate design
backend are not implemented.

# 14. Acceptance Criteria

Displayed totals match the selected available variant plus engraving units.
Unavailable pricing or engraving cannot silently become a cheaper purchase.
Images must pass server decoding and limits. The interface exposes implemented
actions and preserves configuration when the viewer fails.

# 15. Manufacturing Considerations

Visual engraving previews communicate placement and appearance. They do not
produce manufacturing-ready geometry or guarantee that a motif can be engraved.
Orders carry configuration, image URLs and placement properties for workshop use.

# 16. Open Questions

Confirm remaining estimated dimensions and final production GLBs, stone/material
specifications, manufacturing tolerances and image review workflow. UN-0087 demo
pricing remains a placeholder. Real selling prices and inventory belong in Shopify.
