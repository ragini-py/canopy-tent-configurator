import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getEmbedParentOrigin,
  isEmbeddedMode,
  postToParent,
  subscribeParentMessages,
} from '../core/services/embedBridge';
import { generateConfigurationPdf } from '../core/services/pdfService';
import { pricingService } from '../core/services/pricingService';
import { shopifyService } from '../core/services/shopifyService';
import { useConfiguratorStore } from '../core/state/useConfiguratorStore';
import { renderDielinePreviewDataUrl } from '../core/engine/textureCompositor';
import type { PricingQuote } from '../core/types/pricing';
import type { ProductDefinition } from '../core/types/product';
import type { ShopifyCartLineItem } from '../core/types/shopify';
import { Canvas2DEditor } from './Canvas2DEditor';
import { LeftToolRail, type ToolTabId } from './LeftToolRail';
import { ShopifyCartDrawer } from './ShopifyCartDrawer';
import { ToolPopoverPanel } from './ToolPopoverPanel';
import { TopBar } from './TopBar';
import { Viewport3DHost, type Viewport3DHandle } from './Viewport3DHost';

interface ConfiguratorAppProps {
  product: ProductDefinition;
  appMode?: 'studio' | 'storefront';
  onChangeAppMode?: (mode: 'studio' | 'storefront') => void;
  initialOptions?: Record<string, string>;
}

function createSampleLogoDataUrl(label: string, accentHex: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="180" viewBox="0 0 420 180">
    <rect x="8" y="8" width="404" height="164" rx="24" fill="${accentHex}" />
    <rect x="18" y="18" width="384" height="144" rx="16" fill="none" stroke="#ffffff" stroke-width="4" stroke-opacity="0.65"/>
    <text x="210" y="96" font-family="Outfit, Arial, sans-serif" font-size="38" font-weight="800" fill="#ffffff" text-anchor="middle" dominant-baseline="middle">${label}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function ConfiguratorApp({
  product,
  appMode = 'studio',
  onChangeAppMode,
  initialOptions,
}: ConfiguratorAppProps) {
  const embedded = isEmbeddedMode();
  const parentOrigin = getEmbedParentOrigin();

  const store = useConfiguratorStore(product, initialOptions);
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [activeTool, setActiveTool] = useState<ToolTabId | null>('text');
  const [debugMode, setDebugMode] = useState(false);

  const [quantity, setQuantity] = useState(1);
  const [currency, setCurrency] = useState<'USD' | 'INR'>('USD');
  const [quote, setQuote] = useState<PricingQuote | null>(null);
  const [pricingLoading, setPricingLoading] = useState(false);

  const [cartItems, setCartItems] = useState<ShopifyCartLineItem[]>(() => shopifyService.getCart());
  const [cartOpen, setCartOpen] = useState(false);
  const [addingToCart, setAddingToCart] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [savingEmbed, setSavingEmbed] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const viewportRef = useRef<Viewport3DHandle>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3200);
  }, []);

  // Fetch dynamic pricing asynchronously from PricingService whenever configuration changes
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      setPricingLoading(true);
      pricingService
        .calculateQuote(
          {
            productId: product.id,
            configuration: store.configuration,
            quantity,
            currency,
          },
          product,
        )
        .then((nextQuote) => {
          if (cancelled) return;
          setQuote(nextQuote);
          setPricingLoading(false);
          if (embedded) {
            postToParent(
              {
                type: 'CONFIG_UPDATED',
                configuration: store.configuration,
                pricingQuote: nextQuote,
              },
              parentOrigin,
            );
          }
        })
        .catch(() => {
          if (!cancelled) setPricingLoading(false);
        });
    }, 80);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [store.configuration, quantity, currency, product, embedded, parentOrigin]);

  // Announce embed readiness & listen for parent storefront commands
  useEffect(() => {
    if (!embedded) return;
    postToParent(
      {
        type: 'CONFIGURATOR_READY',
        productId: product.id,
        configurationId: store.configuration.configurationId,
      },
      parentOrigin,
    );

    return subscribeParentMessages((msg) => {
      if (msg.type === 'SET_OPTIONS') {
        store.setSelectedOptionsBatch(msg.selectedOptions);
      } else if (msg.type === 'LOAD_CONFIGURATION') {
        store.loadConfiguration(msg.configuration);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [embedded, product.id, parentOrigin]);

  const handleUploadImage = useCallback(
    (file: File, targetSectionId?: string) => {
      if (file.size > 10 * 1024 * 1024) {
        showToast('File exceeds 10MB limit.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const img = new Image();
        img.onload = () => {
          store.addImageLayer(
            {
              src: dataUrl,
              fileName: file.name,
              mimeType: file.type || 'image/png',
              naturalWidth: img.naturalWidth || 400,
              naturalHeight: img.naturalHeight || 400,
            },
            targetSectionId,
          );
          showToast(`Added "${file.name}" to 2D & 3D`);
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    },
    [showToast, store],
  );

  const handleInsertSampleLogo = useCallback(
    (label: string, accentHex: string) => {
      const src = createSampleLogoDataUrl(label, accentHex);
      store.addImageLayer(
        {
          src,
          fileName: `${label.toLowerCase().replace(/\s+/g, '-')}.svg`,
          mimeType: 'image/svg+xml',
          naturalWidth: 420,
          naturalHeight: 180,
        },
        'front_peak',
      );
      showToast(`Placed sample mark "${label}"`);
    },
    [showToast, store],
  );

  const handleSelectSectionOnCanvas = useCallback(
    (sectionId: string) => {
      store.setActiveSectionTarget(sectionId);
      if (activeTool === 'background') {
        // Already editing background color for clicked section
        return;
      }
      const sec = product.sections.find((s) => s.id === sectionId);
      if (sec && viewMode === '3d') {
        viewportRef.current?.focusCameraPreset(sec.recommendedCameraPreset);
      }
    },
    [activeTool, product.sections, store, viewMode],
  );

  const handleExportPdf = useCallback(() => {
    if (!quote) return;
    setExportingPdf(true);
    setTimeout(() => {
      try {
        const sku = shopifyService.buildSku(product, store.configuration.selectedOptions);
        const variantId = shopifyService.resolveVariantId(
          product,
          store.configuration.selectedOptions,
        );
        const variantTitle = shopifyService.buildVariantTitle(
          product,
          store.configuration.selectedOptions,
        );
        const viewSnapshots = viewportRef.current?.captureSnapshots() ?? [];
        const dielinePreviewDataUrl = renderDielinePreviewDataUrl(product, store.configuration);

        const { blob, fileName } = generateConfigurationPdf({
          product,
          configuration: store.configuration,
          quote,
          sku,
          variantId,
          variantTitle,
          dielinePreviewDataUrl,
          viewSnapshots,
        });

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        URL.revokeObjectURL(url);
        showToast(`Downloaded ${fileName}`);
      } finally {
        setExportingPdf(false);
      }
    }, 30);
  }, [product, quote, showToast, store.configuration]);

  const handleAddToCart = useCallback(async () => {
    if (!quote) return;
    setAddingToCart(true);
    try {
      const previewDataUrl = viewportRef.current?.captureCurrent();
      const payload = shopifyService.buildCartAddPayload(
        product,
        store.configuration,
        quote,
        previewDataUrl,
      );

      if (embedded) {
        postToParent({ type: 'ADD_TO_CART', payload }, parentOrigin);
        showToast('Sent configuration & price to parent Shopify cart');
      } else {
        const nextCart = await shopifyService.addToCart(payload);
        setCartItems(nextCart);
        setCartOpen(true);
        showToast('Added custom tent configuration to Shopify Cart');
      }
    } finally {
      setAddingToCart(false);
    }
  }, [embedded, parentOrigin, product, quote, showToast, store.configuration]);

  const handleSaveAndExit = useCallback(() => {
    setSavingEmbed(true);
    setTimeout(() => {
      const previewDataUrl = viewportRef.current?.captureCurrent();
      postToParent(
        {
          type: 'CONFIG_SAVED',
          configuration: store.configuration,
          pricingQuote: quote,
          previewDataUrl,
        },
        parentOrigin,
      );
      setSavingEmbed(false);
      showToast('Design saved & synced to storefront');
    }, 180);
  }, [parentOrigin, quote, showToast, store.configuration]);

  const handleDownloadCartItemPdf = useCallback(
    (item: ShopifyCartLineItem) => {
      const dielinePreviewDataUrl = renderDielinePreviewDataUrl(product, item.configuration);
      const { blob, fileName } = generateConfigurationPdf({
        product,
        configuration: item.configuration,
        quote: item.pricingQuote,
        sku: item.sku,
        variantId: item.variantId,
        variantTitle: item.variantTitle,
        dielinePreviewDataUrl,
        viewSnapshots: item.previewImageDataUrl
          ? [{ label: '3D Snapshot', dataUrl: item.previewImageDataUrl }]
          : [],
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
    },
    [product],
  );

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-zinc-50">
      <TopBar
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        appMode={appMode}
        onChangeAppMode={onChangeAppMode}
        embedded={embedded}
        quote={quote}
        pricingLoading={pricingLoading}
        cartCount={cartItems.reduce((sum, i) => sum + i.quantity, 0)}
        onOpenCart={() => setCartOpen(true)}
        onExportPdf={handleExportPdf}
        exportingPdf={exportingPdf}
        onAddToCart={handleAddToCart}
        addingToCart={addingToCart}
        onSaveAndExit={handleSaveAndExit}
        savingEmbed={savingEmbed}
      />

      {/* Main Studio Stage */}
      <main className="bg-studio-grid relative flex-1 overflow-hidden">
        {/* Left Floating Tool Rail + Popover Drawer */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 top-3 z-20 flex flex-col-reverse items-start gap-3 sm:inset-auto sm:left-4 sm:top-4 sm:flex-row">
          <div className="pointer-events-auto">
            <LeftToolRail
              activeTool={activeTool}
              onSelectTool={(t) => setActiveTool((curr) => (curr === t ? null : t))}
              layerCount={store.configuration.layers.length}
            />
          </div>

          {activeTool && (
            <div className="pointer-events-auto w-full sm:w-auto">
              <ToolPopoverPanel
                activeTool={activeTool}
                onClose={() => setActiveTool(null)}
                product={product}
                configuration={store.configuration}
                quote={quote}
                quantity={quantity}
                onChangeQuantity={setQuantity}
                currency={currency}
                onChangeCurrency={setCurrency}
                activeSectionTarget={store.activeSectionTarget}
                onChangeSectionTarget={store.setActiveSectionTarget}
                selectedLayer={store.selectedLayer}
                onSelectLayer={(id) => {
                  store.setSelectedLayerId(id);
                }}
                onSetOption={store.setOption}
                onApplyColor={(targetId, hex, pantone, swatchName) =>
                  store.applyColorToTarget(targetId, { hex, pantone, swatchName })
                }
                onAddText={(secId) => {
                  store.addTextLayer(secId);
                  setViewMode('2d');
                }}
                onUploadImage={(file, secId) => {
                  handleUploadImage(file, secId);
                  setViewMode('2d');
                }}
                onInsertSampleLogo={handleInsertSampleLogo}
                onUpdateLayer={store.updateLayer}
                onCenterLayerOnSection={store.centerLayerOnSection}
                onBringToFront={store.bringToFront}
                onDeleteLayer={store.deleteLayer}
                onChangeDesignNotes={store.setDesignNotes}
              />
            </div>
          )}
        </div>

        {/* 2D Editor Canvas (shown when viewMode === '2d') */}
        {viewMode === '2d' && (
          <div className="h-full w-full">
            <Canvas2DEditor
              product={product}
              configuration={store.configuration}
              selectedLayerId={store.selectedLayerId}
              onSelectLayer={(id) => {
                store.setSelectedLayerId(id);
                if (id) {
                  const found = store.configuration.layers.find((l) => l.id === id);
                  if (found?.type === 'text') setActiveTool('text');
                  if (found?.type === 'image') setActiveTool('uploads');
                }
              }}
              onSelectSection={handleSelectSectionOnCanvas}
              onUpdateLayer={store.updateLayer}
              onBeginInteraction={() => store.pushHistorySnapshot(store.configuration)}
              canUndo={store.canUndo}
              canRedo={store.canRedo}
              onUndo={store.undo}
              onRedo={store.redo}
              debugMode={debugMode}
              onToggleDebug={() => setDebugMode((d) => !d)}
            />
          </div>
        )}

        {/* Persistent Three.js Viewport (morphs between Top-Right 3D PiP and Full 3D) */}
        <Viewport3DHost
          ref={viewportRef}
          product={product}
          configuration={store.configuration}
          viewMode={viewMode}
          debugMode={debugMode}
          onToggleDebug={() => setDebugMode((d) => !d)}
          onExpandTo3D={() => setViewMode('3d')}
        />

        {/* Toast Feedback */}
        {toast && (
          <div className="pointer-events-none absolute bottom-4 right-4 z-40 rounded-full bg-zinc-900 px-4 py-2 text-xs font-semibold text-white shadow-lg">
            {toast}
          </div>
        )}
      </main>

      {/* Mock Shopify Cart Drawer (Standalone Mode) */}
      {!embedded && (
        <ShopifyCartDrawer
          open={cartOpen}
          onClose={() => setCartOpen(false)}
          items={cartItems}
          onUpdateQty={(k, q) => setCartItems(shopifyService.updateQuantity(k, q))}
          onRemoveItem={(k) => setCartItems(shopifyService.removeItem(k))}
          onDownloadItemPdf={handleDownloadCartItemPdf}
          onClearCart={() => setCartItems(shopifyService.clearCart())}
        />
      )}
    </div>
  );
}
