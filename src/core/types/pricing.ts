import type { ProductConfiguration } from './config';

export interface PricingRequest {
  productId: string;
  configuration: ProductConfiguration;
  quantity: number;
  currency?: 'USD' | 'INR';
}

export interface PricingLineItem {
  id: string;
  category: 'base' | 'variant' | 'customization' | 'discount';
  label: string;
  detail?: string;
  amount: number;
}

export interface PricingQuote {
  quoteId: string;
  currency: 'USD' | 'INR';
  currencySymbol: string;
  quantity: number;
  baseUnitPrice: number;
  optionsDeltaUnitPrice: number;
  customizationUnitFee: number;
  unitPrice: number;
  totalPrice: number;
  lineItems: PricingLineItem[];
  estimatedProductionDays: number;
  calculatedAt: string;
  source: 'mock-api' | 'remote-api';
}
