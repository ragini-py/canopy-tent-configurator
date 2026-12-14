import {
  FileDown,
  ShoppingBag,
  Check,
  Store,
  Layers3,
  Loader2,
  ChevronDown,
} from 'lucide-react';
import { useState } from 'react';
import type { PricingQuote } from '../core/types/pricing';

interface TopBarProps {
  viewMode: '2d' | '3d';
  onChangeViewMode: (mode: '2d' | '3d') => void;
  appMode: 'studio' | 'storefront';
  onChangeAppMode?: (mode: 'studio' | 'storefront') => void;
  embedded: boolean;
  quote: PricingQuote | null;
  pricingLoading: boolean;
  cartCount: number;
  onOpenCart: () => void;
  onExportPdf: () => void;
  exportingPdf: boolean;
  onAddToCart: () => void;
  addingToCart: boolean;
  onSaveAndExit?: () => void;
  savingEmbed?: boolean;
}

export function TopBar({
  viewMode,
  onChangeViewMode,
  appMode,
  onChangeAppMode,
  embedded,
  quote,
  pricingLoading,
  cartCount,
  onOpenCart,
  onExportPdf,
  exportingPdf,
  onAddToCart,
  addingToCart,
  onSaveAndExit,
  savingEmbed,
}: TopBarProps) {
  const [showBreakdown, setShowBreakdown] = useState(false);

  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center justify-between border-b border-zinc-200 bg-white px-3 sm:px-5">
      {/* Left: 3D | 2D Segmented Toggle + Optional Storefront Demo Switch */}
      <div className="flex items-center gap-2.5">
        <div
          className="inline-flex rounded-full border border-zinc-200 bg-zinc-100 p-0.5 shadow-inner"
          role="group"
          aria-label="View mode"
        >
          <button
            type="button"
            onClick={() => onChangeViewMode('3d')}
            className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-all ${
              viewMode === '3d'
                ? 'bg-zinc-900 text-white shadow-sm'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            3D
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode('2d')}
            className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-all ${
              viewMode === '2d'
                ? 'bg-zinc-900 text-white shadow-sm'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            2D
          </button>
        </div>

        {!embedded && onChangeAppMode && (
          <div className="hidden items-center rounded-full border border-zinc-200 bg-zinc-50 p-0.5 md:inline-flex">
            <button
              type="button"
              onClick={() => onChangeAppMode('studio')}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                appMode === 'studio'
                  ? 'bg-white text-zinc-900 shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-800'
              }`}
            >
              <Layers3 className="h-3.5 w-3.5" />
              Studio
            </button>
            <button
              type="button"
              onClick={() => onChangeAppMode('storefront')}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                appMode === 'storefront'
                  ? 'bg-white text-zinc-900 shadow-sm'
                  : 'text-zinc-500 hover:text-zinc-800'
              }`}
            >
              <Store className="h-3.5 w-3.5" />
              Shopify Iframe Demo
            </button>
          </div>
        )}
      </div>

      {/* Center: Tagline & Dynamic API Price Pill */}
      <div className="hidden items-center gap-3 lg:flex">
        <span className="text-xs font-medium tracking-wide text-zinc-400">
          Customize in 2D &nbsp;|&nbsp; Preview in 3D
        </span>

        {quote && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowBreakdown((s) => !s)}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-semibold text-zinc-800 transition hover:border-amber-400 hover:bg-amber-50/60"
            >
              {pricingLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-600" />
              ) : (
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
              )}
              <span>
                {quote.currencySymbol}
                {quote.totalPrice.toLocaleString()}
              </span>
              {quote.customizationUnitFee > 0 && (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                  +{quote.currencySymbol}
                  {quote.customizationUnitFee} custom
                </span>
              )}
              <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
            </button>

            {showBreakdown && (
              <div className="absolute left-1/2 top-full mt-2 w-80 -translate-x-1/2 rounded-xl border border-zinc-200 bg-white p-3.5 shadow-xl">
                <div className="mb-2 flex items-center justify-between border-b border-zinc-100 pb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                    Live API Pricing Breakdown
                  </span>
                  <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600">
                    {quote.quoteId}
                  </span>
                </div>
                <div className="space-y-1.5 text-xs">
                  {quote.lineItems.map((item) => (
                    <div key={item.id} className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-zinc-800">{item.label}</p>
                        {item.detail && <p className="text-[11px] text-zinc-400">{item.detail}</p>}
                      </div>
                      <span
                        className={`font-semibold tabular-nums ${
                          item.amount < 0 ? 'text-emerald-600' : 'text-zinc-900'
                        }`}
                      >
                        {item.amount < 0 ? '-' : ''}
                        {quote.currencySymbol}
                        {Math.abs(item.amount).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-2.5 flex items-center justify-between border-t border-zinc-100 pt-2 text-xs font-bold text-zinc-900">
                  <span>Total ({quote.quantity} unit)</span>
                  <span>
                    {quote.currencySymbol}
                    {quote.totalPrice.toLocaleString()} {quote.currency}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right: PDF Export, Add to Cart, Cart Drawer, Save & Exit */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onExportPdf}
          disabled={exportingPdf}
          className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-60"
          title="Download Production & Order Specification PDF"
        >
          {exportingPdf ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <FileDown className="h-3.5 w-3.5" />
          )}
          <span className="hidden sm:inline">Export PDF</span>
        </button>

        {!embedded ? (
          <>
            <button
              type="button"
              onClick={onAddToCart}
              disabled={addingToCart || !quote}
              className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3.5 py-1.5 text-xs font-bold text-zinc-950 shadow-sm transition hover:bg-amber-300 disabled:opacity-60"
            >
              {addingToCart ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShoppingBag className="h-3.5 w-3.5" />
              )}
              <span>
                Add to Cart
                {quote ? ` • ${quote.currencySymbol}${quote.totalPrice.toLocaleString()}` : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenCart}
              className="relative inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 transition hover:bg-zinc-50"
              aria-label="Open Shopify Cart"
            >
              <ShoppingBag className="h-4 w-4" />
              {cartCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-zinc-900 px-1 text-[10px] font-bold text-white">
                  {cartCount}
                </span>
              )}
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onSaveAndExit}
            disabled={savingEmbed}
            className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-zinc-800 disabled:opacity-60"
          >
            {savingEmbed ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
            <span>{savingEmbed ? 'Saving…' : 'Save & Exit'}</span>
          </button>
        )}
      </div>
    </header>
  );
}
