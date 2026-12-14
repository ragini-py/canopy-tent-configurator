import {
  ArrowRight,
  Box,
  Check,
  Code2,
  FileDown,
  Layers3,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { generateConfigurationPdf } from '../core/services/pdfService';
import { pricingService } from '../core/services/pricingService';
import { shopifyService } from '../core/services/shopifyService';
import { createInitialConfiguration } from '../core/state/useConfiguratorStore';
import { renderDielinePreviewDataUrl } from '../core/engine/textureCompositor';
import type { ProductConfiguration } from '../core/types/config';
import type { EmbedOutboundMessage } from '../core/types/embed';
import type { PricingQuote } from '../core/types/pricing';
import type { ProductDefinition } from '../core/types/product';
import type { ShopifyCartLineItem } from '../core/types/shopify';
import { ShopifyCartDrawer } from './ShopifyCartDrawer';

interface StorefrontDemoProps {
  product: ProductDefinition;
  onSwitchToStudio: () => void;
}

/**
 * Simulates a real Shopify Product Page (like mvpvisuals.com) embedding the configurator via <iframe>.
 * Communicates over window.postMessage with live variant, pricing, preview, and cart handoff.
 */
export function StorefrontDemo({ product, onSwitchToStudio }: StorefrontDemoProps) {
  const [config, setConfig] = useState<ProductConfiguration>(() =>
    createInitialConfiguration(product),
  );
  const [quote, setQuote] = useState<PricingQuote | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [previewSnapshot, setPreviewSnapshot] = useState<string | undefined>(undefined);
  const [cartItems, setCartItems] = useState<ShopifyCartLineItem[]>(() => shopifyService.getCart());
  const [cartOpen, setCartOpen] = useState(false);
  const [showEmbedSnippet, setShowEmbedSnippet] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement>(null);

  const variantId = shopifyService.resolveVariantId(product, config.selectedOptions);
  const sku = shopifyService.buildSku(product, config.selectedOptions);
  const variantTitle = shopifyService.buildVariantTitle(product, config.selectedOptions);

  useEffect(() => {
    let cancelled = false;
    pricingService
      .calculateQuote({ productId: product.id, configuration: config, quantity: 1 }, product)
      .then((q) => {
        if (!cancelled) setQuote(q);
      });
    return () => {
      cancelled = true;
    };
  }, [config, product]);

  // Listen to postMessage events coming back from the embedded iframe configurator
  useEffect(() => {
    const onMsg = (event: MessageEvent) => {
      const data = event.data as ({ source?: string } & EmbedOutboundMessage) | null;
      if (!data || data.source !== 'mvp-product-configurator') return;

      if (data.type === 'CONFIGURATOR_READY') {
        iframeRef.current?.contentWindow?.postMessage(
          { target: 'mvp-product-configurator', type: 'LOAD_CONFIGURATION', configuration: config },
          '*',
        );
      } else if (data.type === 'CONFIG_UPDATED') {
        setConfig(data.configuration);
        if (data.pricingQuote) setQuote(data.pricingQuote);
      } else if (data.type === 'CONFIG_SAVED') {
        setConfig(data.configuration);
        if (data.pricingQuote) setQuote(data.pricingQuote);
        if (data.previewDataUrl) setPreviewSnapshot(data.previewDataUrl);
        setModalOpen(false);
      } else if (data.type === 'ADD_TO_CART') {
        shopifyService.addToCart(data.payload).then((next) => {
          setCartItems(next);
          setModalOpen(false);
          setCartOpen(true);
        });
      }
    };

    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [config]);

  const handleSelectOption = (optionId: string, value: string) => {
    setConfig((prev) => {
      const nextOpts = { ...prev.selectedOptions, [optionId]: value };
      for (const group of product.optionGroups) {
        const val = nextOpts[group.id];
        const choice = group.choices.find((c) => c.value === val);
        if (choice?.disabledWhen) {
          if (choice.disabledWhen.inValues.includes(nextOpts[choice.disabledWhen.optionId])) {
            nextOpts[group.id] = group.defaultValue;
          }
        }
      }
      return { ...prev, selectedOptions: nextOpts, updatedAt: new Date().toISOString() };
    });
  };

  const handleAddToCartFromStorefront = async () => {
    if (!quote) return;
    const payload = shopifyService.buildCartAddPayload(product, config, quote, previewSnapshot);
    const next = await shopifyService.addToCart(payload);
    setCartItems(next);
    setCartOpen(true);
  };

  const handleExportPdf = () => {
    if (!quote) return;
    const dielinePreviewDataUrl = renderDielinePreviewDataUrl(product, config);
    const { blob, fileName } = generateConfigurationPdf({
      product,
      configuration: config,
      quote,
      sku,
      variantId,
      variantTitle,
      dielinePreviewDataUrl,
      viewSnapshots: previewSnapshot ? [{ label: 'Customized 3D Preview', dataUrl: previewSnapshot }] : [],
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const iframeSrc = `${window.location.origin}/?embed=true&size=${encodeURIComponent(
    config.selectedOptions.size ?? '6.5x6.5',
  )}&variant_id=${encodeURIComponent(variantId)}&parent_origin=${encodeURIComponent(
    window.location.origin,
  )}`;

  return (
    <div className="min-h-screen bg-white text-zinc-900">
      {/* Storefront Nav */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <span className="rounded-lg bg-amber-400 px-2 py-1 text-xs font-black tracking-tight text-zinc-950">
              MVP VISUALS
            </span>
            <span className="hidden text-xs font-medium text-zinc-500 sm:inline">
              Shopify Storefront + Iframe Embed Host Demo
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowEmbedSnippet((s) => !s)}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              <Code2 className="h-3.5 w-3.5" />
              Iframe Code
            </button>
            <button
              type="button"
              onClick={onSwitchToStudio}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              <Layers3 className="h-3.5 w-3.5" />
              Open Full Studio
            </button>
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="relative inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Cart ({cartItems.reduce((s, i) => s + i.quantity, 0)})</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Product Layout */}
      <main className="mx-auto grid max-w-6xl gap-10 px-4 py-8 lg:grid-cols-12">
        {/* Left: Product Preview Card */}
        <div className="space-y-4 lg:col-span-6">
          <div className="relative flex aspect-square flex-col items-center justify-center overflow-hidden rounded-3xl border border-zinc-200 bg-zinc-50 p-6">
            {previewSnapshot ? (
              <img
                src={previewSnapshot}
                alt="Live customized 3D canopy preview"
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="flex flex-col items-center text-center">
                <div className="mb-4 flex h-24 w-24 items-center justify-center rounded-3xl bg-amber-100 text-amber-700">
                  <Box className="h-12 w-12" />
                </div>
                <p className="text-sm font-bold text-zinc-800">
                  {product.models[config.selectedOptions.size]?.label} Canopy Tent
                </p>
                <p className="mt-1 max-w-xs text-xs text-zinc-500">
                  Click <strong>Customize Your Tent</strong> below to launch the interactive 2D/3D
                  configurator inside an embedded iframe.
                </p>
              </div>
            )}

            <span className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1 text-[11px] font-bold text-zinc-700 shadow-sm">
              SKU: {sku}
            </span>
            {config.layers.length > 0 && (
              <span className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-bold text-white shadow-sm">
                <Sparkles className="h-3 w-3" />
                {config.layers.length} Custom Layer{config.layers.length > 1 ? 's' : ''}
              </span>
            )}
          </div>

          {showEmbedSnippet && (
            <div className="rounded-2xl border border-zinc-200 bg-zinc-900 p-4 text-xs text-zinc-100">
              <p className="mb-2 font-bold text-amber-400">
                Drop-in Shopify Theme App Embed &lt;iframe&gt; Snippet:
              </p>
              <pre className="overflow-x-auto text-[11px] text-emerald-300">{`<iframe
  src="${iframeSrc}"
  style="width: 100%; height: 90vh; border: 0; border-radius: 16px;"
  allow="clipboard-write"
  title="3D Product Configurator"
></iframe>`}</pre>
            </div>
          )}
        </div>

        {/* Right: Variant Selectors, Dynamic Pricing, Customize CTA & Add to Cart */}
        <div className="space-y-6 lg:col-span-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-amber-600">
              Custom Canopy Tents • Dye Sublimation
            </p>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-zinc-900">
              {product.name}
            </h1>
            <p className="mt-2 text-sm text-zinc-600">{product.subtitle}</p>
          </div>

          {/* Live Price Banner */}
          <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3">
            <div>
              <span className="text-2xl font-black text-zinc-900">
                {quote ? `${quote.currencySymbol}${quote.totalPrice.toLocaleString()}.00` : '…'}
              </span>
              {quote && quote.customizationUnitFee > 0 && (
                <span className="ml-2 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                  Includes +{quote.currencySymbol}
                  {quote.customizationUnitFee} customization
                </span>
              )}
            </div>
            <span className="font-mono text-xs text-zinc-400">Variant #{variantId}</span>
          </div>

          {/* Value Bullets */}
          <div className="grid grid-cols-1 gap-2 border-l-2 border-amber-400 pl-3 text-xs font-medium text-zinc-700 sm:grid-cols-2">
            <span className="flex items-center gap-1.5">
              <Truck className="h-3.5 w-3.5 text-amber-600" />
              Production Time: {quote?.estimatedProductionDays ?? 2} Business Days
            </span>
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-amber-600" />
              Lifetime Aluminum Frame Warranty
            </span>
          </div>

          {/* Option Groups */}
          <div className="space-y-4">
            {product.optionGroups.map((group) => (
              <div key={group.id} className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                  {group.label}
                </p>
                <div className="flex flex-wrap gap-2">
                  {group.choices.map((choice) => {
                    const selected = config.selectedOptions[group.id] === choice.value;
                    const disabled = Boolean(
                      choice.disabledWhen &&
                        choice.disabledWhen.inValues.includes(
                          config.selectedOptions[choice.disabledWhen.optionId],
                        ),
                    );
                    return (
                      <button
                        key={choice.value}
                        type="button"
                        disabled={disabled}
                        onClick={() => handleSelectOption(group.id, choice.value)}
                        className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                          selected
                            ? 'border-zinc-900 bg-zinc-900 text-white'
                            : disabled
                              ? 'cursor-not-allowed border-zinc-200 bg-zinc-50 text-zinc-400 line-through opacity-60'
                              : 'border-zinc-300 bg-white text-zinc-800 hover:border-zinc-900'
                        }`}
                      >
                        {choice.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Primary Actions */}
          <div className="space-y-3 pt-2">
            <button
              type="button"
              onClick={handleAddToCartFromStorefront}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 py-3.5 text-sm font-extrabold uppercase tracking-wider text-zinc-950 shadow-sm transition hover:bg-amber-300"
            >
              <ShoppingBag className="h-4 w-4" />
              Add to Cart — {quote ? `${quote.currencySymbol}${quote.totalPrice.toLocaleString()}` : ''}
            </button>

            {/* Replicates "3D PREVIEW | Customize Your Tent ->" trigger */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-300/60 pt-3">
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="inline-flex items-center gap-2 text-sm font-bold text-zinc-800 transition hover:text-amber-700"
              >
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-400">
                  3D PREVIEW
                </span>
                <span className="text-zinc-300">|</span>
                <span className="inline-flex items-center gap-1">
                  Customize Your Tent <ArrowRight className="h-4 w-4" />
                </span>
              </button>

              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                <FileDown className="h-3.5 w-3.5" />
                Configuration PDF
              </button>
            </div>
          </div>

          {config.layers.length > 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
              <Check className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Custom 2D/3D configuration synced ({config.configurationId}) — ready for Shopify
                Cart.
              </span>
            </div>
          )}
        </div>
      </main>

      {/* Embedded Iframe Configurator Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-zinc-950/75 p-2 backdrop-blur-xs sm:p-5">
          <div className="mb-2 flex justify-end">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-bold text-zinc-900 shadow-lg hover:bg-zinc-100"
            >
              <X className="h-4 w-4" />
              Close
            </button>
          </div>
          <div className="flex-1 overflow-hidden rounded-2xl border border-zinc-700 bg-white shadow-2xl">
            <iframe
              ref={iframeRef}
              src={iframeSrc}
              title="Embedded 3D Canopy Configurator"
              className="h-full w-full border-0"
            />
          </div>
        </div>
      )}

      <ShopifyCartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cartItems}
        onUpdateQty={(k, q) => setCartItems(shopifyService.updateQuantity(k, q))}
        onRemoveItem={(k) => setCartItems(shopifyService.removeItem(k))}
        onDownloadItemPdf={(item) => {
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
              ? [{ label: '3D Preview', dataUrl: item.previewImageDataUrl }]
              : [],
          });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = fileName;
          a.click();
          URL.revokeObjectURL(url);
        }}
        onClearCart={() => setCartItems(shopifyService.clearCart())}
      />
    </div>
  );
}
