import type { DesignLayer, ProductConfiguration, TextLayer } from '../types/config';
import type { ProductDefinition, ProductModelVariant, SectionDef } from '../types/product';

/**
 * Caches decoded HTMLImageElements by source string so re-renders never flicker.
 */
const imageCache = new Map<string, HTMLImageElement>();
const pendingLoads = new Map<string, Promise<HTMLImageElement>>();

export function preloadLayerImage(src: string): Promise<HTMLImageElement> {
  const existing = imageCache.get(src);
  if (existing && existing.complete) return Promise.resolve(existing);

  const inflight = pendingLoads.get(src);
  if (inflight) return inflight;

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageCache.set(src, img);
      pendingLoads.delete(src);
      resolve(img);
    };
    img.onerror = (err) => {
      pendingLoads.delete(src);
      reject(err);
    };
    img.src = src;
  });
  pendingLoads.set(src, promise);
  return promise;
}

function drawTextLayer(ctx: CanvasRenderingContext2D, layer: TextLayer, artSize: number): void {
  const px = layer.x * artSize;
  const py = layer.y * artSize;
  const scaledFont = (layer.fontSizePx / 1000) * artSize;

  ctx.save();
  ctx.translate(px, py);
  ctx.rotate((layer.rotation * Math.PI) / 180);

  const weight = layer.bold ? '700' : '400';
  const style = layer.italic ? 'italic' : 'normal';
  ctx.font = `${style} ${weight} ${scaledFont}px ${layer.fontFamily}`;
  ctx.fillStyle = layer.color;
  ctx.textAlign = layer.align;
  ctx.textBaseline = 'middle';

  const lines = (layer.text || '').split('\n');
  const lineHeight = scaledFont * 1.15;
  const startY = -((lines.length - 1) * lineHeight) / 2;

  lines.forEach((line, idx) => {
    ctx.fillText(line, 0, startY + idx * lineHeight);
  });

  ctx.restore();
}

function drawLayer(ctx: CanvasRenderingContext2D, layer: DesignLayer, artSize: number): void {
  if (!layer.visible) return;
  if (layer.type === 'text') {
    drawTextLayer(ctx, layer, artSize);
    return;
  }

  const img = imageCache.get(layer.src);
  if (!img || !img.complete) return;

  const px = layer.x * artSize;
  const py = layer.y * artSize;
  const pw = layer.width * artSize;
  const ph = layer.height * artSize;

  ctx.save();
  ctx.globalAlpha = layer.opacity;
  ctx.translate(px, py);
  ctx.rotate((layer.rotation * Math.PI) / 180);
  ctx.drawImage(img, -pw / 2, -ph / 2, pw, ph);
  ctx.restore();
}

function traceSectionPolygon(
  ctx: CanvasRenderingContext2D,
  section: SectionDef,
  size: number,
): void {
  ctx.beginPath();
  section.dielinePolygon.forEach((pt, i) => {
    if (i === 0) ctx.moveTo(pt.x * size, pt.y * size);
    else ctx.lineTo(pt.x * size, pt.y * size);
  });
  ctx.closePath();
}

/**
 * Renders the 2D artboard composite at `artSize x artSize` (matching the 2D editor 1:1).
 */
export function renderArtboardCanvas(
  canvas: HTMLCanvasElement,
  product: ProductDefinition,
  configuration: ProductConfiguration,
  artSize = 1024,
  includeDieLines = false,
): void {
  if (canvas.width !== artSize || canvas.height !== artSize) {
    canvas.width = artSize;
    canvas.height = artSize;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, artSize, artSize);
  if (includeDieLines) {
    ctx.fillStyle = '#e4e4e7';
    ctx.fillRect(0, 0, artSize, artSize);
  }

  // 1. Fill each section polygon with its configured background color
  for (const section of product.sections) {
    const color = configuration.sectionColors[section.id]?.hex ?? product.defaultColor.hex;
    ctx.save();
    traceSectionPolygon(ctx, section, artSize);
    ctx.fillStyle = color;
    ctx.fill();
    if (includeDieLines) {
      ctx.strokeStyle = 'rgba(24,24,27,0.35)';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. Clip to the union of all canopy sections and draw all visible layers sorted by zIndex
  const sortedLayers = [...configuration.layers].sort((a, b) => a.zIndex - b.zIndex);
  if (sortedLayers.length > 0) {
    ctx.save();
    ctx.beginPath();
    for (const section of product.sections) {
      section.dielinePolygon.forEach((pt, i) => {
        if (i === 0) ctx.moveTo(pt.x * artSize, pt.y * artSize);
        else ctx.lineTo(pt.x * artSize, pt.y * artSize);
      });
      ctx.closePath();
    }
    ctx.clip();

    for (const layer of sortedLayers) {
      drawLayer(ctx, layer, artSize);
    }
    ctx.restore();
  }
}

function drawDebugGrid(
  ctx: CanvasRenderingContext2D,
  model: ProductModelVariant,
  product: ProductDefinition,
  size: number,
): void {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  const cells = 16;
  const step = size / cells;
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f4f4f5' : '#e4e4e7';
      ctx.fillRect(c * step, r * step, step, step);
    }
  }

  // Draw UV bounding boxes & labels
  for (const section of product.sections) {
    const uv = model.uvMap[section.id];
    if (!uv) continue;
    const x = uv.uMin * size;
    const y = uv.vMin * size;
    const w = (uv.uMax - uv.uMin) * size;
    const h = (uv.vMax - uv.vMin) * size;

    ctx.save();
    ctx.fillStyle = 'rgba(241, 178, 65, 0.22)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 4;
    ctx.strokeRect(x, y, w, h);

    ctx.fillStyle = '#18181b';
    ctx.font = `700 ${Math.max(22, Math.round(size * 0.015))}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(section.shortLabel.toUpperCase(), x + w / 2, y + h / 2);
    ctx.restore();
  }
}

/**
 * Projects the unified 2D artboard onto the active 3D GLB model's UV layout.
 * Handles differing UV coordinates across 5x5, 6.5x6.5, and 8x8 GLB files seamlessly.
 */
export function compositeModelUVTexture(
  uvCanvas: HTMLCanvasElement,
  artboardCanvas: HTMLCanvasElement,
  product: ProductDefinition,
  model: ProductModelVariant,
  configuration: ProductConfiguration,
  debugMode = false,
  uvSize = 2048,
): void {
  if (uvCanvas.width !== uvSize || uvCanvas.height !== uvSize) {
    uvCanvas.width = uvSize;
    uvCanvas.height = uvSize;
  }
  const ctx = uvCanvas.getContext('2d');
  if (!ctx) return;

  if (debugMode) {
    drawDebugGrid(ctx, model, product, uvSize);
    return;
  }

  // 1. Render the 2D artboard (no dashed lines) at high resolution
  renderArtboardCanvas(artboardCanvas, product, configuration, 1536, false);

  // 2. Fill the 4 UV quadrants with each zone's background color so mitered corners/seams match seamlessly
  const half = uvSize / 2;
  const col = (id: string) => configuration.sectionColors[id]?.hex ?? product.defaultColor.hex;

  const fillTri = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.closePath();
    ctx.fill();
  };

  // Fill entire background with front peak fallback, then paint 4 quadrant wedges
  ctx.fillStyle = col('front_peak');
  ctx.fillRect(0, 0, uvSize, uvSize);

  const backEdge = (model.uvMap.back_valance?.vMax ?? 0.098) + 0.005;
  const frontEdge = (model.uvMap.front_valance?.vMin ?? 0.902) - 0.005;
  const leftEdge = (model.uvMap.left_valance?.uMax ?? 0.098) + 0.005;
  const rightEdge = (model.uvMap.right_valance?.uMin ?? 0.902) - 0.005;

  // Back quadrant (top)
  fillTri(0, 0, uvSize, 0, half, half, col('back_peak'));
  ctx.fillStyle = col('back_valance');
  ctx.fillRect(0, 0, uvSize, uvSize * backEdge);

  // Front quadrant (bottom)
  fillTri(0, uvSize, uvSize, uvSize, half, half, col('front_peak'));
  ctx.fillStyle = col('front_valance');
  ctx.fillRect(0, uvSize * frontEdge, uvSize, uvSize * (1 - frontEdge));

  // Left quadrant
  fillTri(0, 0, 0, uvSize, half, half, col('left_peak'));
  ctx.fillStyle = col('left_valance');
  ctx.fillRect(0, 0, uvSize * leftEdge, uvSize);

  // Right quadrant
  fillTri(uvSize, 0, uvSize, uvSize, half, half, col('right_peak'));
  ctx.fillStyle = col('right_valance');
  ctx.fillRect(uvSize * rightEdge, 0, uvSize * (1 - rightEdge), uvSize);

  // 3. Project each 2D section's rendered artboard rectangle directly into the GLB's UV island
  const artW = artboardCanvas.width;
  const artH = artboardCanvas.height;

  for (const section of product.sections) {
    const uv = model.uvMap[section.id];
    if (!uv) continue;

    const sx = section.dielineBounds.x * artW;
    const sy = section.dielineBounds.y * artH;
    const sw = section.dielineBounds.width * artW;
    const sh = section.dielineBounds.height * artH;

    const dx = uv.uMin * uvSize;
    const dy = uv.vMin * uvSize;
    const dw = (uv.uMax - uv.uMin) * uvSize;
    const dh = (uv.vMax - uv.vMin) * uvSize;

    ctx.drawImage(artboardCanvas, sx, sy, sw, sh, dx, dy, dw, dh);
  }
}

export function renderDielinePreviewDataUrl(
  product: ProductDefinition,
  configuration: ProductConfiguration,
): string {
  const canvas = document.createElement('canvas');
  renderArtboardCanvas(canvas, product, configuration, 1024, true);
  return canvas.toDataURL('image/png');
}
