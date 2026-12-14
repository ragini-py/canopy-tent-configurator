# Interactive 2D/3D Canopy Tent Configurator

A React + TypeScript + Three.js interactive product configurator engineered with a schema-driven architecture for custom canopy tents (`5'×5'`, `6.5'×6.5'`, and `8'×8'` GLB models), real-time 2D/3D synchronization, dynamic API pricing, Shopify storefront iframe embedding, and production-ready PDF generation.

---

## Architecture Overview

The codebase separates **reusable configurator infrastructure** (`src/core/`) from **product-specific definitions** (`src/products/`), enabling new products (table throws, feather flags, apparel) to be onboarded purely by supplying a `ProductDefinition` schema.

```
src/
├── core/
│   ├── types/          # ProductDefinition, ProductConfiguration, PricingQuote, Shopify & Embed contracts
│   ├── state/          # useConfiguratorStore (immutable state + 40-step Undo/Redo + option compatibility)
│   ├── engine/
│   │   ├── textureCompositor.ts  # Offscreen 2D artboard -> model-specific UV CanvasTexture projection
│   │   └── ThreeProductScene.ts  # GLTFLoader + caching, PBR materials, OrbitControls, multi-angle snapshots
│   └── services/
│       ├── pricingService.ts     # IPricingService + MockApiPricingService (async variant + customization pricing)
│       ├── shopifyService.ts     # IShopifyAdapter + MockShopifyAdapter (/cart/add.js + line-item properties)
│       ├── pdfService.ts         # Production PDF generator (jsPDF) with 3D multi-angle & 2D print previews
│       └── embedBridge.ts        # Typed window.postMessage protocol for iframe storefront integration
├── products/
│   └── canopyTent/
│       └── canopyTentSchema.ts   # Sections, UV maps for 5x5 / 6.5x6.5 / 8x8 GLBs, swatches, fonts, presets
└── components/
    ├── ConfiguratorApp.tsx       # Main 2D/3D studio workspace
    ├── Canvas2DEditor.tsx        # Die-line SVG editor with drag, 8-handle resize, rotation & angle snapping
    ├── Viewport3DHost.tsx        # Single persistent WebGL context morphing between 3D PiP and full 3D view
    ├── ToolPopoverPanel.tsx      # Options, Uploads, Text (15 fonts), Background (Pantone/Hex), Layers & JSON
    ├── ShopifyCartDrawer.tsx     # Cart drawer displaying line-item properties, order payload JSON, & PDF download
    └── StorefrontDemo.tsx        # Simulated Shopify product page embedding the configurator in an <iframe>
```

---

## Key Technical Decisions

### 1. Real-Time 2D ↔ 3D Synchronization & Multi-GLB UV Projection
- **Single source of truth**: `ProductConfiguration` stores normalized `(0..1)` artboard coordinates (`x`, `y`, `width`, `height`, `rotation`), per-section colors (`hex`, `pantone`), and `selectedOptions`.
- **Two-stage texture pipeline (`textureCompositor.ts`)**:
  1. Renders the unified `1536×1536` 2D die-line artboard (section fills + clipped text/image layers).
  2. Projects each section's die-line region into the active GLB model's exact UV bounding island (`uvMap[sectionId]` at `2048×2048`) while filling mitered quadrant seams so `5'×5'`, `6.5'×6.5'`, and `8'×8'` GLB meshes stay distortion-free and seam-free.
- **Single persistent WebGL context (`Viewport3DHost.tsx`)**: One `ThreeProductScene` morphs seamlessly between the top-right 3D Picture-in-Picture thumbnail in 2D mode and the full interactive 3D viewport in 3D mode—avoiding WebGL context duplication or GLB reloads.

### 2. Schema-Driven Reusability
- `Canvas2DEditor`, `ThreeProductScene`, `PricingService`, `ShopifyService`, and `PdfService` contain **no canopy-specific logic**.
- Onboarding another product only requires defining a `ProductDefinition` object with its `models`, `optionGroups` (including `disabledWhen` compatibility rules), `sections`, `swatches`, and `cameraPresets`.

### 3. Dynamic API Pricing & Shopify Integration
- **Decoupled pricing (`IPricingService`)**: Pricing is resolved asynchronously via `pricingService.calculateQuote()` rather than hardcoded in UI components. It computes:
  - Size & frame variant pricing (`5x5`, `6.5x6.5`, `8x8`, Aluminum / No Frame / LED Frame)
  - Side wall & half wall add-ons with cross-option compatibility enforcement
  - Dynamic customization fees (multi-panel split coloring, custom Pantone/Hex ink calibration, and extended graphic layers beyond the free tier)
  - Volume quantity discounts (`3+` and `5+` units) and `USD` / `INR` currency switching
- **Shopify Cart & Order Attachment (`IShopifyAdapter`)**: `buildCartAddPayload()` constructs a Shopify-compatible `/cart/add.js` payload with deterministic `variantId`, dynamic `sku`, and structured `properties` (`_configuration_id`, `_pricing_quote_id`, `_configured_sections_summary`, `_custom_layers_count`, `Design Notes`).

### 4. Production Configuration PDF (`pdfService.ts`)
- Generates an A4 production specification PDF containing:
  - Order header (`SKU`, `Variant ID`, `Config ID`, `Quote ID`)
  - Itemized dynamic pricing table
  - Multi-angle 3D snapshots (`Orbit`, `Front`, `Back`, `Left`, `Right`) + 2D print die-line sheet
  - Section-by-section color/Pantone table and complete artwork/typography coordinate manifest
  - Shopify order attachment metadata block

### 5. Iframe Embedding (`?embed=true`)
- Load the configurator inside any storefront via:
  ```html
  <iframe
    src="https://<your-host>/?embed=true&size=6.5x6.5&parent_origin=https://your-store.myshopify.com"
    style="width: 100%; height: 90vh; border: 0;"
  ></iframe>
  ```
- Emits typed `window.postMessage` events (`CONFIGURATOR_READY`, `CONFIG_UPDATED`, `CONFIG_SAVED`, `ADD_TO_CART`) and accepts `SET_OPTIONS` / `LOAD_CONFIGURATION` from the parent storefront. Use the **Shopify Iframe Demo** tab in the top bar to test this live.

---

## Running Locally

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```
