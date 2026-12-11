# Engineering Specification
## 3D Ring Configurator Platform

**Project:** Interactive 3D Signet Ring Configurator  
**Product Range:** Signet ring collection, 8 models (UN-0085 – UN-0092)  
**Frontend:** React.js / Next.js  
**3D Engine:** Three.js  
**3D Integration:** React Three Fiber  
**3D Utilities:** React Three Drei  
**State Management:** Zustand  
**Backend:** REST API  
**Rendering Format:** GLB / glTF  
**Document Type:** Software Engineering & Technical Specification  
**Revision:** 3 December 2026: updated from the ring model reference videos

---

# 1. Project Overview

## 1.1 Objective

The objective is to develop an interactive 3D ring configurator that allows customers to customise a signet ring in real time through a web interface.

Customers should be able to choose a ring model from the signet collection, change the ring's appearance, select different materials, finishes, inlays and stones (where the model supports them), add personalised engraving, and view their customised ring through an interactive 3D viewer.

The application must update the 3D model immediately whenever a customer changes a configuration option.

The experience should be responsive, visually realistic, and compatible with modern desktop and mobile browsers.

## 1.2 Core Features

The system will support:

1. Ring model selection from the signet collection.
2. Real-time 3D ring rendering.
3. Dynamic ring colour selection.
4. Material and finish selection, including different finishes on different parts of the ring.
5. Inlay colour selection on models with an inlay.
6. Stone selection on models with set stones.
7. Custom engraving on the signet face and/or on the outside of the band.
8. Real-time 3D preview.
9. Ring rotation and zoom.
10. Ring size selection.
11. Configuration persistence.
12. Configuration summary.
13. Saving and sharing customised rings.

## 1.3 Ring Collection

The collection is defined by eight turntable reference videos (2160×2160, 16 s, one full rotation each, file names `UN-00xx_<id>_<timestamp>.mp4`). All eight are heavy signet rings in a polished white metal.

| Model ID | Face shape | Default finish | Inlay | Stones | Engraving zones |
|---|---|---|---|---|---|
| UN-0085 | Octagon, 16.5 mm across × 14.5 mm along the finger, 10.5 mm flat edges with 3 mm corner cuts (client drawing); flat; band narrows on inward-curving sides from about 13 mm under the head to 7 mm at the bottom | Polished, with a fixed 2.5 mm matte stripe down the middle of the band | — | — | Face, band |
| UN-0086 | Same shape as UN-0092: cushion rectangle (about 14 × 17.2 mm), flat; tapering band | Polished | — | 1 small diamond in a sunken square seat near a face corner | Face, band |
| UN-0087 | Flat rhombus face ("Raute", client drawing), 23 mm along the finger × 18 mm across, with a flat facet falling from each edge; band narrows on inward-curving sides from about 24 mm under the head to 6.5 mm at the bottom | Polished | — | — | Face, band |
| UN-0088 | Oval (about 15.5 × 17 mm), flat; egg-shaped head | Polished | — | — | Face, band |
| UN-0089 | Long oval (about 14.8 × 17.9 mm), flat; egg-shaped head | Polished | — (the stripe in the video is a reflection; the shop photos show a plain face) | — | Face, band |
| UN-0090 | Long rectangle (about 13.4 × 17.8 mm), flat, running along the finger; very wide band tapering straight back | Polished | — (the stripe in the video is a reflection; the face is plain) | — | Face, band |
| UN-0091 | Flat cushion face (about 15.2 across × 14 mm along the finger) with bevels falling away on every side, no step; low head on a wide, barely tapering band | Polished | — (the shop photos show no inlay) | Two channels of five stones set in the side bevels | Face, band |
| UN-0092 | Cushion rectangle (about 14 × 17.2 mm), flat, slightly longer along the finger; tapering band | Polished | — | — (the dotted line in the video is the studio light strip reflecting on the rim) | Face, band |

Notes:

- Face shapes, inlays and stones above are taken from the reference videos. Exact dimensions, metal, inlay material (onyx, enamel or other) and stone type are not visible in the videos and must be supplied by the product owner (see Section 16).
- Each model exposes only the options it supports. For example, the inlay selector is shown only for UN-0089, UN-0090 and UN-0091.

# 2. Technology Stack

| Component | Technology | Purpose |
|---|---|---|
| Application | Next.js | Main web application |
| UI | React.js | User interface |
| 3D Engine | Three.js | 3D rendering |
| React Integration | React Three Fiber | 3D scene management |
| 3D Helpers | React Three Drei | Camera, controls and utilities |
| State Management | Zustand | Configuration state |
| Styling | Tailwind CSS | Responsive interface |
| 3D Assets | Blender | Ring modelling |
| 3D Format | GLB / glTF | Model delivery |
| API | REST API | Backend communication |
| Database | PostgreSQL | Configuration and order storage |
| Validation | Zod | Input and configuration validation |

# 3. System Architecture

The application will follow a modular architecture separating the user interface, configuration logic, 3D rendering engine, and backend services.

## 3.1 Architecture Components

### A. Frontend Application

Responsible for:
- Displaying the configurator interface.
- Providing ring model, colour, material, inlay and stone selectors.
- Showing only the options supported by the selected model.
- Collecting custom engraving text.
- Handling ring size selection.
- Displaying configuration information.
- Managing customer interactions.

### B. 3D Rendering Engine

Responsible for:
- Loading the selected ring's 3D model.
- Rendering the ring in a Three.js environment.
- Updating material properties per part (shank, face, inlay, stones).
- Applying selected colours.
- Positioning custom engraving on the face or on the outside of the band.
- Handling rotation, zoom and lighting.
- Rendering realistic reflections and shadows.

### C. Configuration Manager

Responsible for:
- Maintaining the selected configuration.
- Updating the 3D model when options change.
- Validating configuration options against the selected model's capabilities.
- Resetting options a new model does not support when the customer switches model.
- Saving and restoring configurations.
- Generating configuration identifiers.

### D. Backend API

Responsible for:
- Saving customer configurations.
- Retrieving saved configurations.
- Managing available ring models and their capabilities.
- Managing material, colour, inlay and stone options.
- Integrating with shopping cart and checkout systems.

# 4. User Interface Specification

The configurator should have a clean interface with the 3D ring preview as its primary visual element.

## 4.1 Main Interface Layout

The interface should contain:

**Left / Main Section: 3D Preview**
- Interactive 3D ring.
- Rotate functionality.
- Zoom controls.
- Reset camera.
- Camera presets: Face, Side, Band (from below, to show the engraving zones).
- Fullscreen preview.
- Live configuration updates.

**Right Section: Customisation Panel**
- Ring model.
- Ring colour.
- Material selection.
- Surface finish (per zone where the model supports it).
- Inlay colour (models with an inlay only).
- Stone type (models with stones only).
- Engraving zone, text and font.
- Ring size.
- Configuration summary.

## 4.2 Ring Colour Options

Initial colour options should include:

- Yellow Gold
- White Gold
- Rose Gold
- Silver
- Platinum
- Black

The reference videos show all models in a polished white metal (silver, steel or white gold), so the 3D models should be authored and lit to look right in that colour first.

Each colour selection should dynamically update the metal material in the 3D scene without reloading the entire model. Colour applies to metal parts only; inlays and stones have their own options.

The material properties should support realistic metallic appearance, roughness and reflectivity.

## 4.3 Material and Finish Options

The system should support configurable material finishes:

- Polished
- Matte
- Brushed
- Satin

Finishes are applied per zone:

- **Face:** the top plate of the signet.
- **Shank:** the band and shoulders.

All models default to polished on both zones (the UN-0085 shop photo shows it polished all over). Customers may change each zone independently.

Material properties should be controlled through physically based rendering (PBR). A brushed finish requires a directional roughness / normal texture aligned with the band.

## 4.4 Inlay Options

Applies to UN-0089, UN-0090 and UN-0091.

- The default inlay is black, as shown in the reference videos.
- Further inlay colours or materials are to be confirmed by the product owner.
- The inlay is a separate mesh with its own material, so changing it never affects the metal.
- Engraving may not overlap the inlay.

## 4.5 Stone Options

Applies to UN-0086, UN-0091 and, if confirmed, UN-0092.

- Stone type and colour options are to be confirmed by the product owner.
- Stones are separate meshes, so they can use a gem material (refraction / transmission) independent of the metal.
- Stone count and positions are fixed per model; customers choose stone type only.

## 4.6 Custom Engraving

Customers should be able to enter personalised text.

Example:
- E + M
- Forever
- 03.12.2026
- A personalised name or initials.

Requirements:

1. Engraving zone selection: **face** or **band** (outside of the band), limited to the zones the model supports (Section 1.3).
2. Text input with a character limit set per model and zone.
3. Font selection.
4. Font size selection where supported.
5. Engraving position within the zone.
6. Engraving depth or visual intensity.
7. Real-time 3D preview, with the camera moving to the selected zone.
8. Text validation.

**Engraving zones:**

- **Face engraving:** The signet face is flat on most models, so face engraving is the primary option. Text is laid out on a plane and does not need to bend. Initials and short monograms suit this zone. Instead of text, the customer can upload an image (logo, crest, monogram; PNG, JPG or WebP) for the face only. The preview engraves its dark parts, or its visible shapes when it has transparency, with an option to invert. The image is stored in Shopify Files and its URL is added to the order line (see README, "Face images"); the workshop checks every image before engraving.
- **Band engraving:** Text runs around the outside of the band, centred on the bottom of the ring, and must follow its curved, domed surface. Suits longer text such as dates and names (up to 20 characters).

On inlay models, face engraving is limited to the metal area beside the inlay, or disabled, as listed in Section 1.3.

**Technical implementation:**

The engraving system should support two rendering approaches:

- Texture-based engraving: The text is drawn to a canvas texture mapped onto the UV-mapped `EngravingArea` mesh, with a normal / bump map to show depth. Suitable for the visual configurator on both the face and the band. Projected decals (e.g. Drei `<Decal>`) are acceptable on the flat face but distort on the curved, domed band.
- Geometry-based engraving: Generates actual 3D text geometry and subtracts or applies it to the ring surface. On the band the text geometry must be bent around the band's outer curve.

The first approach is suitable for a visual configurator. The second is preferable when the geometry needs to represent a physically manufactured engraving.

Fonts must be supplied in a format the chosen approach can use (web fonts for canvas textures; typeface JSON or TTF for 3D text geometry).

The manufacturing approach must be validated against the jewellery production workflow.

# 5. 3D Model Engineering

## 5.1 Model Requirements

Each of the eight rings should be modelled in Blender and exported as its own GLB file.

**Reference material:** The turntable videos are the visual reference for modelling. They cannot be converted into 3D models automatically: photogrammetry fails on mirror-polished metal. Each ring must be modelled by hand.

**Placeholder models:** Until the final Blender models exist, `public/models/UN-00xx.glb` holds code-generated approximations of all eight rings, built by `tools/generate_rings.py` from estimated dimensions (US size 8). They use the node names in Section 5.2 and carry each model's capabilities in the `Ring` node's `extras`, so frontend work can start now. Final models must keep the same node names and orientation (Y up, finger axis along Z, face pointing +Y, units in metres) so they can replace the placeholders without code changes. `viewer/index.html` previews them. The placeholders model every flat-faced ring as one lofted solid, as in the reference videos: the band is domed with rounded edges, thin at the bottom and thick under the face, it tapers from the full face length down to about 6 mm at the bottom, and the shoulders sweep up into the face with no neck. All GLBs, final ones included, are compressed with `npm run models:compress` (gltfpack, meshopt), which keeps node names, extras and UVs.

**Required inputs per model** (not available from the videos):

- Face dimensions (width, length, height above the band).
- Band width and thickness at the base.
- Supported size range.
- Metal type.
- Inlay material and stone type, where present.

The 3D asset should contain:

- Ring geometry.
- Separate meshes and material assignments per zone (Section 5.2).
- Correct surface normals.
- UV mapping on the face and the band engraving area (required for engraving and brushed finishes).
- Defined engraving areas.
- Appropriate scale (real-world millimetres) and pivot point at the ring's centre.

The model should be optimised for browser rendering.

## 5.2 Model Structure

The 3D model should use a modular structure. All models share the same node names so that one material system can drive every model; nodes a model does not have are simply absent.

Object hierarchy:

- Ring
  - Shank (band and shoulders)
  - Face (signet top plate)
  - Inlay (optional: UN-0089, UN-0090, UN-0091)
  - Stones (optional: UN-0086, UN-0091, UN-0092 if confirmed)
  - EngravingArea_Face (optional: models with face engraving)
  - EngravingArea_Band (outside of the band, centred on the bottom)

This separation allows the application to update the finish, colour, inlay and stones of each part independently.

## 5.3 3D Rendering

React Three Fiber should be used to integrate Three.js into React components.

The rendering environment should include:

- Perspective camera, with presets for the face, side and band views.
- OrbitControls.
- Environment lighting (an HDRI suited to polished metal).
- Directional lighting.
- Ambient lighting.
- Contact shadows.
- Physically based materials.

The 3D viewer should support mouse, touch and trackpad interactions.

Because the models are highly polished, reflection quality depends mostly on the environment map. The default view should match the reference videos: white background, soft studio lighting.

# 6. Frontend Architecture

Suggested project structure:

```text
src/
├── app/
│   ├── configurator/
│   │   └── page.tsx
│   ├── api/
│   └── layout.tsx
│
├── components/
│   ├── configurator/
│   │   ├── ConfiguratorLayout.tsx
│   │   ├── CustomizationPanel.tsx
│   │   ├── ModelSelector.tsx
│   │   ├── ColorSelector.tsx
│   │   ├── MaterialSelector.tsx
│   │   ├── FinishSelector.tsx
│   │   ├── InlaySelector.tsx
│   │   ├── StoneSelector.tsx
│   │   ├── EngravingEditor.tsx
│   │   ├── RingSizeSelector.tsx
│   │   └── ConfigurationSummary.tsx
│   │
│   └── viewer/
│       ├── RingViewer.tsx
│       ├── RingModel.tsx
│       ├── RingMaterial.tsx
│       ├── EngravingRenderer.tsx
│       ├── CameraPresets.tsx
│       └── ViewerControls.tsx
│
├── store/
│   └── configuratorStore.ts
│
├── services/
│   ├── configurationService.ts
│   └── apiService.ts
│
├── types/
│   └── configurator.ts
│
├── hooks/
│   └── useRingConfiguration.ts
│
└── lib/
    ├── materials.ts
    ├── engraving.ts
    ├── ringCatalog.ts
    └── modelLoader.ts
```

`ringCatalog.ts` holds each model's capabilities (engraving zones, inlay, stones, default finishes) and is the single source the UI and validation read from.

# 7. Configuration State Management

Zustand will manage the current ring configuration.

Example configuration:

```typescript
type RingModelId =
  | "UN-0085" | "UN-0086" | "UN-0087" | "UN-0088"
  | "UN-0089" | "UN-0090" | "UN-0091" | "UN-0092";

type Finish = "polished" | "matte" | "brushed" | "satin";

interface RingConfiguration {
  ringModelId: RingModelId;
  color: string;
  material: string;
  finish: {
    face: Finish;
    shank: Finish;
  };
  inlay: string | null;   // null when the model has no inlay
  stone: string | null;   // null when the model has no stones
  size: string;
  engraving: {
    enabled: boolean;
    zone: "face" | "band";
    text: string;
    font: string;
    position: string;
    depth: number;
  };
}

interface RingModelCapabilities {
  id: RingModelId;
  engravingZones: Array<"face" | "band">;
  hasInlay: boolean;
  hasStones: boolean;
  defaultFinish: { face: Finish; shank: Finish };
  maxEngravingLength: { face?: number; band: number };
}
```

Example default configuration:

```typescript
const defaultConfiguration: RingConfiguration = {
  ringModelId: "UN-0088",
  color: "silver",
  material: "silver",
  finish: {
    face: "polished",
    shank: "polished"
  },
  inlay: null,
  stone: null,
  size: "58",
  engraving: {
    enabled: false,
    zone: "face",
    text: "",
    font: "serif",
    position: "center",
    depth: 0.2
  }
};
```

The state manager should expose actions for updating individual configuration properties.

Switching model must apply that model's default finishes and reset any option the new model does not support (for example, clear `inlay` when switching to a model without one).

Any state update that affects the ring should trigger the corresponding 3D model update.

# 8. Backend API Specification

The backend should expose REST endpoints for managing ring models and customer configurations.

Suggested endpoints:

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /api/rings | Retrieve the ring collection with each model's capabilities |
| GET | /api/rings/:id | Retrieve ring details (e.g. `/api/rings/UN-0089`) |
| GET | /api/materials | Retrieve material options |
| GET | /api/colors | Retrieve colour options |
| GET | /api/inlays | Retrieve inlay options |
| GET | /api/stones | Retrieve stone options |
| POST | /api/configurations | Save configuration |
| GET | /api/configurations/:id | Retrieve configuration |
| PUT | /api/configurations/:id | Update configuration |
| POST | /api/configurations/:id/preview | Generate preview if server rendering is required |

## 8.1 Configuration Data Model

A saved configuration should contain:

- Configuration ID.
- Customer ID (optional for guest users).
- Ring model ID (UN-0085 – UN-0092).
- Selected colour.
- Selected material.
- Selected finish per zone (face, shank).
- Selected inlay (if applicable).
- Selected stone (if applicable).
- Ring size.
- Engraving information, including zone.
- Preview image reference (optional).
- Creation timestamp.
- Last updated timestamp.

The server must reject configurations that use an option the selected model does not support.

# 9. Configuration Workflow

The expected user workflow:

1. Customer opens the ring configurator.
2. System loads the default ring model.
3. Customer selects a ring model from the collection.
4. Customer selects a ring colour.
5. 3D material updates immediately.
6. Customer selects a finish for the face and shank.
7. Customer selects an inlay or stone, if the model offers one.
8. Customer chooses an engraving zone and enters engraving text.
9. The camera moves to that zone and the text appears on the ring preview.
10. Customer adjusts the ring size.
11. Customer rotates and inspects the ring.
12. Customer reviews the final configuration.
13. Customer saves or adds the customised ring to the shopping cart.

# 10. Performance Requirements

The application should provide a smooth 3D experience on modern desktop and mobile devices.

Requirements:

- Optimised GLB models (one per ring, loaded on demand).
- Compressed textures.
- Lazy loading of 3D assets.
- Preloading the next likely model when the customer opens the model selector.
- Dynamic imports for 3D components.
- Efficient material updates.
- Avoid unnecessary React re-renders.
- Limit unnecessary geometry regeneration.
- Use WebGL resource disposal when models are unloaded.
- Responsive rendering based on screen size.

The initial target should be 30–60 FPS on supported devices, with graceful degradation on lower-powered mobile devices.

# 11. Security and Data Validation

The application should implement:

- Server-side validation of configuration data.
- Validation of engraving text length per model and zone.
- Sanitisation of customer input.
- API authentication where required.
- Rate limiting for configuration endpoints.
- Secure storage of customer information.
- Validation of supported ring models and of each option against the model's capabilities.

Customer input must never be treated as executable code or HTML.

# 12. Testing Requirements

## Functional Testing

- Each of the eight models loads and renders correctly.
- Switching model resets unsupported options.
- Colour selection updates the 3D ring.
- Material selection updates surface appearance.
- Finish selection updates the correct zone (face or shank).
- Inlay selection updates only the inlay.
- Stone selection updates only the stones.
- Engraving text appears correctly in the selected zone.
- Face engraving does not overlap inlays or stones.
- Band engraving follows the curved outer surface.
- Camera presets show the face, side and band.
- Ring rotation works.
- Zoom works.
- Configuration can be saved.
- Saved configuration can be restored.
- Invalid input is rejected.

## Visual Testing

- Each model is compared against its reference video for shape, proportions and finish.

## Browser Testing

Test on:
- Google Chrome.
- Mozilla Firefox.
- Safari.
- Microsoft Edge.

## Device Testing

Test on:
- Desktop computers.
- Tablets.
- Android devices.
- iOS devices.

# 13. Development Phases

| Phase | Deliverable |
|---|---|
| Phase 1 | Project setup and architecture |
| Phase 2 | Blender models of the eight signet rings from the reference videos and measurements; GLB optimisation |
| Phase 3 | Three.js / React Three Fiber viewer |
| Phase 4 | Model selection, colour, material and per-zone finish customisation |
| Phase 5 | Inlay and stone options |
| Phase 6 | Engraving and text rendering (face, then band) |
| Phase 7 | Configuration state management |
| Phase 8 | Backend API integration |
| Phase 9 | Configuration saving and restoration |
| Phase 10 | Testing and optimisation |
| Phase 11 | Production deployment |

Phase 2 can start with one simple model (UN-0088) so that viewer work in Phase 3 is not blocked by the full collection.

# 14. Acceptance Criteria

The project will be considered functionally complete when:

1. All eight ring models load successfully in the 3D viewer and match their reference videos.
2. Customers can switch between ring models without reloading the page.
3. Customers can change the ring colour without reloading the page.
4. Customers can select available material finishes per zone.
5. Customers can select inlays and stones on models that support them.
6. Customers can add personalised engraving in each zone the model supports.
7. Engraving is correctly positioned: flat and centred on the face, following the curve on the outside of the band.
8. Customers can rotate and zoom the 3D ring.
9. The interface works on desktop and mobile.
10. Configuration changes are reflected in real time.
11. Customers can save and retrieve configurations.
12. The application meets the agreed performance requirements.

# 15. Important Engineering Considerations

The most technically demanding parts of this project are the engraving system and the realism of polished metal.

Changing a material colour is relatively straightforward using Three.js material properties. Face engraving is also manageable, because most signet faces are flat. Band engraving is harder: placing text correctly on the curved, domed outside of the band requires a UV-mapped engraving area or text geometry bent to the band's curve.

The reference rings are mirror-polished, so their appearance in the viewer depends heavily on the environment lighting and reflection setup. Lighting should be tuned against the reference videos early, in Phase 3.

The engineering team must also distinguish between:

- **Visual engraving:** Text rendered on the 3D preview for customer interaction.
- **Manufacturing engraving:** Geometry or production instructions that can be used to physically engrave the ring.

A visual preview alone does not guarantee that the final engraving is manufacturable.

The 3D asset pipeline should therefore be designed to support future integration with jewellery manufacturing systems.

# 16. Open Questions

The following must be answered by the product owner before or during the phases noted.

| # | Question | Needed by |
|---|---|---|
| 1 | What are the real dimensions of each model (face, band width, height) and the supported size range? | Phase 2 |
| 2 | Which metal are the rings made in, and which of the six colours are offered for each model? Is "Black" a plating or coating? | Phase 2 |
| 3 | Should colour and material be one choice (e.g. "18k yellow gold") instead of two separate fields? | Phase 4 |
| 4 | What is the inlay material (onyx, enamel, other) and which inlay colours are offered? | Phase 5 |
| 5 | What stone type is used on UN-0086 and UN-0091, which alternatives are offered, and does UN-0092 have stones? | Phase 5 |
| 6 | Is face engraving allowed beside the inlay on UN-0089, UN-0090 and UN-0091? | Phase 6 |
| 7 | What are the engraving character limits, allowed characters and fonts for each zone? | Phase 6 |
| 8 | Which ring sizing system is used (US, UK, EU), and does size change the 3D model or only the order? | Phase 4 |
| 9 | How is price calculated, and which cart / checkout system will the configurator connect to? | Phase 8 |
| 10 | How does sharing work (share link format, who can open a shared configuration)? | Phase 9 |
| 11 | Is the backend built as Next.js route handlers or a separate service? | Phase 1 |

---

**End of Engineering Specification**
