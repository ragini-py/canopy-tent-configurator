import type { ProductConfiguration } from '../types/config';
import type { PricingLineItem, PricingQuote, PricingRequest } from '../types/pricing';
import type { ProductDefinition } from '../types/product';

export interface IPricingService {
  readonly providerName: string;
  calculateQuote(request: PricingRequest, product: ProductDefinition): Promise<PricingQuote>;
}

interface ProductPricingCatalog {
  optionPrices: Record<string, Record<string, { label: string; amountUsd: number }>>;
  customizationRules: {
    freeLayersIncluded: number;
    extraLayerFeeUsd: number;
    multiColorPanelFeeUsd: number;
    customPantoneMatchFeeUsd: number;
  };
  productionDaysByOption: Record<string, Record<string, number>>;
}

/**
 * Simulated remote Pricing / CRM catalog.
 * In production, MockApiPricingService can be swapped for a fetch() client
 * calling Shopify Functions, ERP, or a pricing microservice without touching UI code.
 */
const PRICING_CATALOG: Record<string, ProductPricingCatalog> = {
  'custom-canopy-tent': {
    optionPrices: {
      size: {
        '5x5': { label: "5' × 5' Compact Canopy", amountUsd: 449 },
        '6.5x6.5': { label: "6.5' × 6.5' Event Canopy", amountUsd: 579 },
        '8x8': { label: "8' × 8' Pro Canopy", amountUsd: 699 },
      },
      frame: {
        standard_alu: { label: '40mm Hex Aluminum Frame', amountUsd: 0 },
        no_frame: { label: 'Canopy Only (No Frame)', amountUsd: -180 },
        led_frame: { label: 'Light-Up LED Frame', amountUsd: 295 },
      },
      sideWalls: {
        none: { label: 'No Full Side Walls', amountUsd: 0 },
        single_1: { label: '(1) Full Wall — Single Sided', amountUsd: 195 },
        single_3: { label: '(3) Full Walls — Single Sided', amountUsd: 545 },
        double_1: { label: '(1) Full Wall — Double Sided', amountUsd: 295 },
        double_3: { label: '(3) Full Walls — Double Sided', amountUsd: 845 },
      },
      halfWalls: {
        none: { label: 'No Half Walls', amountUsd: 0 },
        half_single: { label: 'Half Walls (Set of 2) — Single Sided', amountUsd: 325 },
        half_double: { label: 'Half Walls (Set of 2) — Double Sided', amountUsd: 425 },
      },
    },
    customizationRules: {
      freeLayersIncluded: 2,
      extraLayerFeeUsd: 15,
      multiColorPanelFeeUsd: 12,
      customPantoneMatchFeeUsd: 25,
    },
    productionDaysByOption: {
      frame: {
        led_frame: 4,
      },
      sideWalls: {
        double_3: 3,
      },
    },
  },
};

export class MockApiPricingService implements IPricingService {
  readonly providerName = 'MockPricingCRMService/v1';

  async calculateQuote(request: PricingRequest, product: ProductDefinition): Promise<PricingQuote> {
    // Simulate lightweight network roundtrip so UI handles loading/async state cleanly
    await new Promise((resolve) => setTimeout(resolve, 45));

    const catalog = PRICING_CATALOG[product.id];
    if (!catalog) {
      throw new Error(`No pricing catalog configured for product "${product.id}"`);
    }

    const currency = request.currency ?? 'USD';
    const fx = currency === 'INR' ? 84 : 1;
    const currencySymbol = currency === 'INR' ? '₹' : '$';
    const qty = Math.max(1, Math.floor(request.quantity || 1));

    const cfg: ProductConfiguration = request.configuration;
    const lineItems: PricingLineItem[] = [];

    const sizeKey = cfg.selectedOptions[product.modelSelectorOptionId] ?? '6.5x6.5';
    const sizeEntry = catalog.optionPrices.size[sizeKey] ?? { label: 'Base Product', amountUsd: 579 };
    const baseUnitPrice = Math.round(sizeEntry.amountUsd * fx);

    lineItems.push({
      id: `base-${sizeKey}`,
      category: 'base',
      label: sizeEntry.label,
      detail: `Base footprint`,
      amount: baseUnitPrice,
    });

    let optionsDeltaUnitPrice = 0;
    for (const [optGroupId, choiceValue] of Object.entries(cfg.selectedOptions)) {
      if (optGroupId === product.modelSelectorOptionId) continue;
      const entry = catalog.optionPrices[optGroupId]?.[choiceValue];
      if (!entry || entry.amountUsd === 0) continue;
      const delta = Math.round(entry.amountUsd * fx);
      optionsDeltaUnitPrice += delta;
      lineItems.push({
        id: `opt-${optGroupId}-${choiceValue}`,
        category: 'variant',
        label: entry.label,
        detail: optGroupId,
        amount: delta,
      });
    }

    // Dynamic customization pricing
    let customizationUnitFee = 0;

    // 1. Multi-panel independent coloring surcharge (1 unified color = $0; each extra unique color = +$12)
    const uniqueHexes = new Set(
      Object.values(cfg.sectionColors).map((c) => c.hex.toLowerCase()),
    );
    const extraColors = Math.max(0, uniqueHexes.size - 1);
    if (extraColors > 0) {
      const fee = Math.round(extraColors * catalog.customizationRules.multiColorPanelFeeUsd * fx);
      customizationUnitFee += fee;
      lineItems.push({
        id: 'custom-multicolor',
        category: 'customization',
        label: `Multi-Panel Split Color (${uniqueHexes.size} zones)`,
        detail: `${extraColors} additional panel color${extraColors > 1 ? 's' : ''}`,
        amount: fee,
      });
    }

    // 2. Custom non-swatch hex / Pantone ink calibration
    const swatchHexes = new Set(product.swatches.map((s) => s.hex.toLowerCase()));
    const hasCustomColor = Array.from(uniqueHexes).some((hex) => !swatchHexes.has(hex));
    if (hasCustomColor) {
      const fee = Math.round(catalog.customizationRules.customPantoneMatchFeeUsd * fx);
      customizationUnitFee += fee;
      lineItems.push({
        id: 'custom-pantone',
        category: 'customization',
        label: 'Custom Pantone / Hex Ink Calibration',
        detail: 'Spot color matching',
        amount: fee,
      });
    }

    // 3. Extra custom graphic / text layers beyond included free tier
    const visibleLayers = cfg.layers.filter((l) => l.visible);
    const billableLayers = Math.max(0, visibleLayers.length - catalog.customizationRules.freeLayersIncluded);
    if (billableLayers > 0) {
      const fee = Math.round(billableLayers * catalog.customizationRules.extraLayerFeeUsd * fx);
      customizationUnitFee += fee;
      lineItems.push({
        id: 'custom-layers',
        category: 'customization',
        label: `Extended Artwork Placement (${visibleLayers.length} layers)`,
        detail: `${billableLayers} beyond ${catalog.customizationRules.freeLayersIncluded} included`,
        amount: fee,
      });
    }

    const rawUnitPrice = Math.max(0, baseUnitPrice + optionsDeltaUnitPrice + customizationUnitFee);

    // Bulk quantity discount
    let discountRate = 0;
    if (qty >= 5) discountRate = 0.15;
    else if (qty >= 3) discountRate = 0.08;

    const discountPerUnit = Math.round(rawUnitPrice * discountRate);
    if (discountPerUnit > 0) {
      lineItems.push({
        id: 'qty-discount',
        category: 'discount',
        label: `Volume Discount (${Math.round(discountRate * 100)}% off for ${qty}+ units)`,
        amount: -discountPerUnit,
      });
    }

    const unitPrice = rawUnitPrice - discountPerUnit;
    const totalPrice = unitPrice * qty;

    let estimatedProductionDays = 2;
    for (const [optGroupId, choiceValue] of Object.entries(cfg.selectedOptions)) {
      const days = catalog.productionDaysByOption[optGroupId]?.[choiceValue];
      if (days && days > estimatedProductionDays) estimatedProductionDays = days;
    }

    return {
      quoteId: `QT-${Date.now().toString(36).toUpperCase()}`,
      currency,
      currencySymbol,
      quantity: qty,
      baseUnitPrice,
      optionsDeltaUnitPrice,
      customizationUnitFee,
      unitPrice,
      totalPrice,
      lineItems,
      estimatedProductionDays,
      calculatedAt: new Date().toISOString(),
      source: 'mock-api',
    };
  }
}

export const pricingService: IPricingService = new MockApiPricingService();
