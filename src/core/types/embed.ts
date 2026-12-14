import type { ProductConfiguration } from './config';
import type { PricingQuote } from './pricing';
import type { ShopifyCartAddPayload } from './shopify';

export type EmbedOutboundMessage =
  | {
      type: 'CONFIGURATOR_READY';
      productId: string;
      configurationId: string;
    }
  | {
      type: 'CONFIG_UPDATED';
      configuration: ProductConfiguration;
      pricingQuote: PricingQuote | null;
    }
  | {
      type: 'CONFIG_SAVED';
      configuration: ProductConfiguration;
      pricingQuote: PricingQuote | null;
      previewDataUrl?: string;
    }
  | {
      type: 'ADD_TO_CART';
      payload: ShopifyCartAddPayload;
    };

export type EmbedInboundMessage =
  | {
      type: 'SET_OPTIONS';
      selectedOptions: Record<string, string>;
    }
  | {
      type: 'LOAD_CONFIGURATION';
      configuration: ProductConfiguration;
    };
