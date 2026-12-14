import type { ProductConfiguration } from '../types/config';
import type { PricingQuote } from '../types/pricing';
import type { ProductDefinition } from '../types/product';
import type {
  ShopifyCartAddPayload,
  ShopifyCartLineItem,
  ShopifyLineItemProperties,
  ShopifyOrderAttachmentPayload,
} from '../types/shopify';

export interface IShopifyAdapter {
  resolveVariantId(product: ProductDefinition, selectedOptions: Record<string, string>): string;
  buildSku(product: ProductDefinition, selectedOptions: Record<string, string>): string;
  buildVariantTitle(product: ProductDefinition, selectedOptions: Record<string, string>): string;
  buildCartAddPayload(
    product: ProductDefinition,
    configuration: ProductConfiguration,
    quote: PricingQuote,
    previewImageDataUrl?: string,
  ): ShopifyCartAddPayload;
  addToCart(payload: ShopifyCartAddPayload): Promise<ShopifyCartLineItem[]>;
  getCart(): ShopifyCartLineItem[];
  updateQuantity(lineKey: string, quantity: number): ShopifyCartLineItem[];
  removeItem(lineKey: string): ShopifyCartLineItem[];
  clearCart(): ShopifyCartLineItem[];
  buildOrderAttachmentPayload(
    item: ShopifyCartLineItem,
    pdfFileName: string,
  ): ShopifyOrderAttachmentPayload;
}

const STORAGE_KEY = 'mvp_configurator_mock_shopify_cart_v1';

/**
 * Deterministic 10-digit hash so every option combination resolves to a stable mock Shopify Variant ID.
 * In a live Shopify storefront, this maps to Storefront API / Product JSON `variants.find(...)`.
 */
function deterministicVariantId(productId: string, selectedOptions: Record<string, string>): string {
  const key = `${productId}:${Object.entries(selectedOptions)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('|')}`;
  let hash = 482704450000;
  for (let i = 0; i < key.length; i++) {
    hash = (hash + key.charCodeAt(i) * (i + 17) * 131) % 999999999999;
  }
  return String(48000000000000 + (hash % 99999999999));
}

export class MockShopifyAdapter implements IShopifyAdapter {
  private cart: ShopifyCartLineItem[] = [];

  constructor() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) this.cart = JSON.parse(saved) as ShopifyCartLineItem[];
    } catch {
      this.cart = [];
    }
  }

  private persist(): void {
    try {
      // Strip heavy preview image data URL if storage quota is tight
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.cart));
    } catch {
      const light = this.cart.map((item) => ({ ...item, previewImageDataUrl: undefined }));
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(light));
      } catch {
        // Ignore storage errors in sandboxed iframes
      }
    }
  }

  resolveVariantId(product: ProductDefinition, selectedOptions: Record<string, string>): string {
    return deterministicVariantId(product.id, selectedOptions);
  }

  buildSku(product: ProductDefinition, selectedOptions: Record<string, string>): string {
    const segments = product.optionGroups.map((group) => {
      const val = selectedOptions[group.id] ?? group.defaultValue;
      const choice = group.choices.find((c) => c.value === val);
      return choice?.skuSegment ?? val.toUpperCase();
    });
    return `${product.skuPrefix}-${segments.join('-')}`;
  }

  buildVariantTitle(product: ProductDefinition, selectedOptions: Record<string, string>): string {
    return product.optionGroups
      .map((group) => {
        const val = selectedOptions[group.id] ?? group.defaultValue;
        const choice = group.choices.find((c) => c.value === val);
        return choice?.label ?? val;
      })
      .filter((label) => label !== 'None')
      .join(' / ');
  }

  buildCartAddPayload(
    product: ProductDefinition,
    configuration: ProductConfiguration,
    quote: PricingQuote,
    previewImageDataUrl?: string,
  ): ShopifyCartAddPayload {
    const variantId = this.resolveVariantId(product, configuration.selectedOptions);
    const sku = this.buildSku(product, configuration.selectedOptions);
    const variantTitle = this.buildVariantTitle(product, configuration.selectedOptions);

    const sectionSummary = product.sections
      .map((sec) => {
        const col = configuration.sectionColors[sec.id] ?? product.defaultColor;
        return `${sec.shortLabel}:${col.pantone || col.hex}`;
      })
      .join(' | ');

    const properties: ShopifyLineItemProperties = {
      _configuration_id: configuration.configurationId,
      _configuration_version: configuration.schemaVersion,
      _product_sku: sku,
      _configured_sections_summary: sectionSummary,
      _custom_layers_count: String(configuration.layers.filter((l) => l.visible).length),
      _dynamic_customization_fee: `${quote.currencySymbol}${quote.customizationUnitFee}`,
      _pricing_quote_id: quote.quoteId,
      _pdf_ready_manifest: `pdf-summary-${configuration.configurationId}.pdf`,
    };

    if (configuration.designNotes.trim()) {
      properties['Design Notes'] = configuration.designNotes.trim();
    }
    if (previewImageDataUrl) {
      properties['Preview Snapshot'] = '[Attached Base64 Preview]';
    }

    return {
      variantId,
      productTitle: product.name,
      variantTitle,
      sku,
      quantity: quote.quantity,
      unitPrice: quote.unitPrice,
      lineTotal: quote.totalPrice,
      currencySymbol: quote.currencySymbol,
      properties,
      configuration,
      pricingQuote: quote,
      previewImageDataUrl,
    };
  }

  async addToCart(payload: ShopifyCartAddPayload): Promise<ShopifyCartLineItem[]> {
    // Mimic POST /cart/add.js network request
    await new Promise((resolve) => setTimeout(resolve, 140));
    const lineItem: ShopifyCartLineItem = {
      ...payload,
      lineKey: `${payload.variantId}-${payload.configuration.configurationId}-${Date.now()}`,
      addedAt: new Date().toISOString(),
    };
    this.cart = [lineItem, ...this.cart];
    this.persist();
    return this.getCart();
  }

  getCart(): ShopifyCartLineItem[] {
    return [...this.cart];
  }

  updateQuantity(lineKey: string, quantity: number): ShopifyCartLineItem[] {
    if (quantity <= 0) {
      return this.removeItem(lineKey);
    }
    this.cart = this.cart.map((item) =>
      item.lineKey === lineKey
        ? {
            ...item,
            quantity,
            lineTotal: item.unitPrice * quantity,
          }
        : item,
    );
    this.persist();
    return this.getCart();
  }

  removeItem(lineKey: string): ShopifyCartLineItem[] {
    this.cart = this.cart.filter((item) => item.lineKey !== lineKey);
    this.persist();
    return this.getCart();
  }

  clearCart(): ShopifyCartLineItem[] {
    this.cart = [];
    this.persist();
    return [];
  }

  buildOrderAttachmentPayload(
    item: ShopifyCartLineItem,
    pdfFileName: string,
  ): ShopifyOrderAttachmentPayload {
    return {
      orderReferenceDraftId: `SHP-DRAFT-${item.configuration.configurationId}`,
      shopifyCartToken: `gid://shopify/CartLine/${item.lineKey}`,
      variantId: item.variantId,
      sku: item.sku,
      totalPrice: item.lineTotal,
      currency: item.pricingQuote.currency,
      configuration: item.configuration,
      pricingQuote: item.pricingQuote,
      pdfFileName,
      generatedAt: new Date().toISOString(),
    };
  }
}

export const shopifyService: IShopifyAdapter = new MockShopifyAdapter();
