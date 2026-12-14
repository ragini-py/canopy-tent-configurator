import type { ProductConfiguration } from './config';
import type { PricingQuote } from './pricing';

export interface ShopifyLineItemProperties {
  _configuration_id: string;
  _configuration_version: string;
  _product_sku: string;
  _configured_sections_summary: string;
  _custom_layers_count: string;
  _dynamic_customization_fee: string;
  _pricing_quote_id: string;
  _pdf_ready_manifest: string;
  'Design Notes'?: string;
  'Preview Snapshot'?: string;
}

export interface ShopifyCartAddPayload {
  variantId: string;
  productTitle: string;
  variantTitle: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  currencySymbol: string;
  properties: ShopifyLineItemProperties;
  configuration: ProductConfiguration;
  pricingQuote: PricingQuote;
  previewImageDataUrl?: string;
}

export interface ShopifyCartLineItem extends ShopifyCartAddPayload {
  lineKey: string;
  addedAt: string;
}

export interface ShopifyOrderAttachmentPayload {
  orderReferenceDraftId: string;
  shopifyCartToken: string;
  variantId: string;
  sku: string;
  totalPrice: number;
  currency: string;
  configuration: ProductConfiguration;
  pricingQuote: PricingQuote;
  pdfFileName: string;
  generatedAt: string;
}
