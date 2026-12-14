import { jsPDF } from 'jspdf';
import type { ProductConfiguration } from '../types/config';
import type { PricingQuote } from '../types/pricing';
import type { ProductDefinition } from '../types/product';

export interface PdfGenerationInput {
  product: ProductDefinition;
  configuration: ProductConfiguration;
  quote: PricingQuote;
  sku: string;
  variantId: string;
  variantTitle: string;
  dielinePreviewDataUrl?: string;
  viewSnapshots: Array<{ label: string; dataUrl: string }>;
}

/**
 * Generates a structured multi-page production & Shopify order attachment PDF.
 */
export function generateConfigurationPdf(input: PdfGenerationInput): {
  blob: Blob;
  fileName: string;
} {
  const { product, configuration, quote, sku, variantId, variantTitle, dielinePreviewDataUrl, viewSnapshots } =
    input;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  let y = 14;

  // Header Banner
  doc.setFillColor(24, 24, 27);
  doc.rect(0, 0, pageWidth, 28, 'F');
  doc.setTextColor(241, 178, 65);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('PRODUCTION & CONFIGURATION SPECIFICATION', margin, 12);

  doc.setTextColor(228, 228, 231);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`${product.name}  •  SKU: ${sku}  •  Shopify Variant: ${variantId}`, margin, 19);
  doc.text(
    `Config ID: ${configuration.configurationId}  •  Quote: ${quote.quoteId}  •  Generated: ${new Date().toLocaleString()}`,
    margin,
    24,
  );

  y = 35;

  // Selected Options & Pricing Box
  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('1. Order Summary & Dynamic Pricing', margin, y);
  y += 5;

  doc.setDrawColor(228, 228, 231);
  doc.setFillColor(250, 250, 250);
  const pricingBoxHeight = 14 + quote.lineItems.length * 5.5 + 8;
  doc.roundedRect(margin, y, pageWidth - margin * 2, pricingBoxHeight, 2, 2, 'FD');

  let py = y + 6;
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`Configuration: ${variantTitle}`, margin + 4, py);
  py += 5.5;

  doc.setFont('helvetica', 'normal');
  for (const line of quote.lineItems) {
    const sign = line.amount < 0 ? '-' : '';
    const amtStr = `${sign}${quote.currencySymbol}${Math.abs(line.amount).toLocaleString()}`;
    doc.setTextColor(63, 63, 70);
    doc.text(`• ${line.label}${line.detail ? ` (${line.detail})` : ''}`, margin + 4, py);
    doc.text(amtStr, pageWidth - margin - 4, py, { align: 'right' });
    py += 5.2;
  }

  doc.setDrawColor(212, 212, 216);
  doc.line(margin + 4, py - 1.5, pageWidth - margin - 4, py - 1.5);
  py += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(24, 24, 27);
  doc.text(`Total (${quote.quantity} unit${quote.quantity > 1 ? 's' : ''} • Est. ${quote.estimatedProductionDays} business days)`, margin + 4, py);
  doc.text(`${quote.currencySymbol}${quote.totalPrice.toLocaleString()} ${quote.currency}`, pageWidth - margin - 4, py, {
    align: 'right',
  });

  y += pricingBoxHeight + 8;

  // 3D & 2D Previews
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(24, 24, 27);
  doc.text('2. Visual Production Previews (3D Multi-Angle & 2D Die-Line)', margin, y);
  y += 5;

  const cols = 3;
  const gap = 4;
  const cardW = (pageWidth - margin * 2 - gap * (cols - 1)) / cols;
  const cardH = 42;

  const allImages: Array<{ label: string; dataUrl: string }> = [
    ...viewSnapshots.slice(0, 5),
    ...(dielinePreviewDataUrl ? [{ label: '2D Print Die-Line', dataUrl: dielinePreviewDataUrl }] : []),
  ];

  allImages.forEach((img, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = margin + col * (cardW + gap);
    const cy = y + row * (cardH + gap);

    doc.setDrawColor(228, 228, 231);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x, cy, cardW, cardH, 1.5, 1.5, 'FD');

    try {
      doc.addImage(img.dataUrl, 'PNG', x + 2, cy + 2, cardW - 4, cardH - 9, undefined, 'FAST');
    } catch {
      // Ignore if an image snapshot could not be embedded
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(82, 82, 91);
    doc.text(img.label, x + cardW / 2, cy + cardH - 2.5, { align: 'center' });
  });

  const rowsUsed = Math.ceil(allImages.length / cols);
  y += rowsUsed * (cardH + gap) + 6;

  // Page 2 for Section Colors, Layer Manifest, and Shopify Order Payload
  if (y > 225) {
    doc.addPage();
    y = 16;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(24, 24, 27);
  doc.text('3. Section Color Specifications', margin, y);
  y += 5;

  doc.setFontSize(8.2);
  const colW = (pageWidth - margin * 2) / 2;
  product.sections.forEach((sec, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const sx = margin + col * colW;
    const sy = y + row * 7;
    const colorVal = configuration.sectionColors[sec.id] ?? product.defaultColor;

    // Color swatch square
    const hex = colorVal.hex.replace('#', '');
    const r = parseInt(hex.slice(0, 2), 16) || 241;
    const g = parseInt(hex.slice(2, 4), 16) || 178;
    const b = parseInt(hex.slice(4, 6), 16) || 65;
    doc.setFillColor(r, g, b);
    doc.setDrawColor(161, 161, 170);
    doc.rect(sx, sy - 3.2, 4, 4, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(24, 24, 27);
    doc.text(sec.label, sx + 6, sy);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(82, 82, 91);
    doc.text(
      `${colorVal.hex.toUpperCase()}${colorVal.pantone ? ` (${colorVal.pantone})` : ''}`,
      sx + 34,
      sy,
    );
  });

  y += Math.ceil(product.sections.length / 2) * 7 + 6;

  // Layer Manifest
  if (y > 240) {
    doc.addPage();
    y = 16;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(24, 24, 27);
  doc.text(`4. Artwork & Typography Manifest (${configuration.layers.length} layers)`, margin, y);
  y += 5;

  if (configuration.layers.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(113, 113, 122);
    doc.text('No custom text or uploaded image layers placed (solid canopy color production).', margin, y);
    y += 7;
  } else {
    doc.setFontSize(8);
    for (const layer of configuration.layers) {
      if (y > 272) {
        doc.addPage();
        y = 16;
      }
      const desc =
        layer.type === 'text'
          ? `TEXT "${layer.text}" • Font: ${layer.fontLabel} (${layer.fontSizePx}px, ${layer.color}${layer.bold ? ', Bold' : ''}${layer.italic ? ', Italic' : ''})`
          : `IMAGE "${layer.originalFileName}" (${layer.naturalWidth}×${layer.naturalHeight}px)`;
      const pos = `Pos: (${(layer.x * 100).toFixed(1)}%, ${(layer.y * 100).toFixed(1)}%) • Size: ${(layer.width * 100).toFixed(1)}%×${(layer.height * 100).toFixed(1)}% • Rot: ${Math.round(layer.rotation)}°`;

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(24, 24, 27);
      doc.text(`• ${layer.name}${layer.assignedSectionId ? ` [${layer.assignedSectionId}]` : ''}`, margin, y);
      y += 4;
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(82, 82, 91);
      doc.text(desc, margin + 3, y);
      y += 4;
      doc.text(pos, margin + 3, y);
      y += 5.5;
    }
  }

  // Design Notes + Shopify Order Attachment Reference
  if (configuration.designNotes.trim()) {
    if (y > 255) {
      doc.addPage();
      y = 16;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(24, 24, 27);
    doc.text('5. Customer Production Notes', margin, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(doc.splitTextToSize(configuration.designNotes, pageWidth - margin * 2), margin, y);
    y += 12;
  }

  if (y > 255) {
    doc.addPage();
    y = 16;
  }
  doc.setDrawColor(228, 228, 231);
  doc.setFillColor(244, 244, 245);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 18, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(24, 24, 27);
  doc.text('Shopify Order Attachment Metadata', margin + 4, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(82, 82, 91);
  doc.text(
    `Line Property _configuration_id=${configuration.configurationId} | _pricing_quote_id=${quote.quoteId} | _product_sku=${sku}`,
    margin + 4,
    y + 12,
  );

  const fileName = `${sku}-${configuration.configurationId}-production-spec.pdf`;
  const blob = doc.output('blob');
  return { blob, fileName };
}
