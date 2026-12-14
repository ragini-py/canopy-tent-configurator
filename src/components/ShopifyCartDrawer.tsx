import { X, Minus, Plus, Trash2, FileDown, CheckCircle2, Code2, ShoppingBag } from 'lucide-react';
import { useState } from 'react';
import { shopifyService } from '../core/services/shopifyService';
import type { ShopifyCartLineItem } from '../core/types/shopify';

interface ShopifyCartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: ShopifyCartLineItem[];
  onUpdateQty: (lineKey: string, qty: number) => void;
  onRemoveItem: (lineKey: string) => void;
  onDownloadItemPdf: (item: ShopifyCartLineItem) => void;
  onClearCart: () => void;
}

export function ShopifyCartDrawer({
  open,
  onClose,
  items,
  onUpdateQty,
  onRemoveItem,
  onDownloadItemPdf,
  onClearCart,
}: ShopifyCartDrawerProps) {
  const [checkedOutOrder, setCheckedOutOrder] = useState<string | null>(null);
  const [expandedJsonKey, setExpandedJsonKey] = useState<string | null>(null);

  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const currencySymbol = items[0]?.currencySymbol ?? '$';

  const handleCheckout = () => {
    const orderNum = `SHP-${Math.floor(100000 + Math.random() * 900000)}`;
    setCheckedOutOrder(orderNum);
    onClearCart();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-zinc-950/40 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-400 text-zinc-950">
              <ShoppingBag className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold tracking-wide text-zinc-900">SHOPIFY CART</h2>
              <p className="text-[11px] text-zinc-500">Mock `/cart/add.js` Integration</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setCheckedOutOrder(null);
              onClose();
            }}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {checkedOutOrder && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <span>Mock Order Placed: #{checkedOutOrder}</span>
              </div>
              <p className="mt-1 text-xs text-emerald-800">
                Configuration JSON, Shopify line-item properties, and Production PDF metadata were
                submitted with the order payload.
              </p>
            </div>
          )}

          {items.length === 0 ? (
            <div className="flex h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-200 p-6 text-center">
              <ShoppingBag className="mb-2 h-8 w-8 text-zinc-300" />
              <p className="text-sm font-semibold text-zinc-700">Your cart is currently empty.</p>
              <p className="mt-1 text-xs text-zinc-400">
                Customize your tent in 2D/3D and click <strong>Add to Cart</strong>.
              </p>
            </div>
          ) : (
            items.map((item) => {
              const attachmentPayload = shopifyService.buildOrderAttachmentPayload(
                item,
                item.properties._pdf_ready_manifest,
              );
              const showJson = expandedJsonKey === item.lineKey;

              return (
                <div
                  key={item.lineKey}
                  className="space-y-3 rounded-2xl border border-zinc-200 bg-zinc-50/60 p-3.5"
                >
                  <div className="flex gap-3">
                    {item.previewImageDataUrl ? (
                      <img
                        src={item.previewImageDataUrl}
                        alt={item.productTitle}
                        className="h-20 w-20 shrink-0 rounded-xl border border-zinc-200 bg-white object-contain p-1"
                      />
                    ) : (
                      <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-white text-[10px] font-bold text-zinc-400">
                        3D PREVIEW
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-xs font-bold text-zinc-900">{item.productTitle}</h3>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.lineKey)}
                          className="rounded p-1 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Remove from cart"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="mt-0.5 text-[11px] text-zinc-600">{item.variantTitle}</p>
                      <p className="mt-1 font-mono text-[10px] text-zinc-400">
                        Variant: {item.variantId} • SKU: {item.sku}
                      </p>
                    </div>
                  </div>

                  {/* Shopify Line Item Properties Preview */}
                  <div className="rounded-xl border border-zinc-200/80 bg-white p-2.5 text-[11px] text-zinc-600">
                    <div className="flex justify-between">
                      <span>Config ID:</span>
                      <span className="font-mono font-semibold text-zinc-900">
                        {item.properties._configuration_id}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Custom Layers:</span>
                      <span className="font-semibold text-zinc-900">
                        {item.properties._custom_layers_count}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Customization Fee:</span>
                      <span className="font-semibold text-amber-700">
                        {item.properties._dynamic_customization_fee}
                      </span>
                    </div>
                    {item.properties['Design Notes'] && (
                      <p className="mt-1 border-t border-zinc-100 pt-1 text-[10px] text-zinc-500">
                        Notes: {item.properties['Design Notes']}
                      </p>
                    )}
                  </div>

                  {/* Quantity & Line Total */}
                  <div className="flex items-center justify-between">
                    <div className="inline-flex items-center rounded-lg border border-zinc-200 bg-white">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.lineKey, item.quantity - 1)}
                        className="p-1.5 text-zinc-600 hover:bg-zinc-50"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="px-3 text-xs font-bold text-zinc-900">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.lineKey, item.quantity + 1)}
                        className="p-1.5 text-zinc-600 hover:bg-zinc-50"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>

                    <span className="text-sm font-extrabold text-zinc-900">
                      {item.currencySymbol}
                      {item.lineTotal.toLocaleString()}
                    </span>
                  </div>

                  {/* Actions: Download Order PDF + Inspect Shopify Order Payload */}
                  <div className="flex items-center gap-2 border-t border-zinc-200/70 pt-2">
                    <button
                      type="button"
                      onClick={() => onDownloadItemPdf(item)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50"
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      Order Spec PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedJsonKey(showJson ? null : item.lineKey)}
                      className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-50"
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      {showJson ? 'Hide Payload' : 'Shopify JSON'}
                    </button>
                  </div>

                  {showJson && (
                    <pre className="max-h-44 overflow-auto rounded-xl bg-zinc-900 p-2.5 text-[10px] text-emerald-300">
                      {JSON.stringify(
                        {
                          ...attachmentPayload,
                          configuration: {
                            ...attachmentPayload.configuration,
                            layers: attachmentPayload.configuration.layers.map((l) =>
                              l.type === 'image' ? { ...l, src: `${l.src.slice(0, 28)}...` } : l,
                            ),
                          },
                        },
                        null,
                        2,
                      )}
                    </pre>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="space-y-3 border-t border-zinc-200 bg-white p-5">
            <div className="flex items-center justify-between text-sm font-bold text-zinc-900">
              <span>Subtotal</span>
              <span>
                {currencySymbol}
                {subtotal.toLocaleString()}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCheckout}
              className="w-full rounded-xl bg-amber-400 py-3 text-xs font-extrabold uppercase tracking-wider text-zinc-950 shadow-sm transition hover:bg-amber-300"
            >
              Simulate Shopify Checkout
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
