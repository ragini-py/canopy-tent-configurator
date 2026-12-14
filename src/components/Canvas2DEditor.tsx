import { RotateCw, Undo2, Redo2, Eye, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { DesignLayer, ProductConfiguration } from '../core/types/config';
import type { ProductDefinition } from '../core/types/product';

interface Canvas2DEditorProps {
  product: ProductDefinition;
  configuration: ProductConfiguration;
  selectedLayerId: string | null;
  onSelectLayer: (layerId: string | null) => void;
  onSelectSection: (sectionId: string) => void;
  onUpdateLayer: (layerId: string, patch: Partial<DesignLayer>, transient?: boolean) => void;
  onBeginInteraction: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  debugMode: boolean;
  onToggleDebug: () => void;
}

type DragMode =
  | { kind: 'move'; layerId: string; startClientX: number; startClientY: number; origX: number; origY: number }
  | {
      kind: 'resize';
      layerId: string;
      handle: 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
    }
  | { kind: 'rotate'; layerId: string; centerPxX: number; centerPxY: number };

export function Canvas2DEditor({
  product,
  configuration,
  selectedLayerId,
  onSelectLayer,
  onSelectSection,
  onUpdateLayer,
  onBeginInteraction,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  debugMode,
  onToggleDebug,
}: Canvas2DEditorProps) {
  const boardRef = useRef<HTMLDivElement>(null);
  const [boardWidth, setBoardWidth] = useState(520);
  const [zoom, setZoom] = useState(1);
  const [hoveredSection, setHoveredSection] = useState<string | null>(null);
  const [dragState, setDragState] = useState<DragMode | null>(null);

  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) setBoardWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragState || !boardRef.current) return;
    const rect = boardRef.current.getBoundingClientRect();
    const w = rect.width || 1;
    const h = rect.height || 1;

    if (dragState.kind === 'move') {
      const dx = (e.clientX - dragState.startClientX) / w;
      const dy = (e.clientY - dragState.startClientY) / h;
      onUpdateLayer(
        dragState.layerId,
        {
          x: Math.min(0.98, Math.max(0.02, dragState.origX + dx)),
          y: Math.min(0.98, Math.max(0.02, dragState.origY + dy)),
        },
        true,
      );
    } else if (dragState.kind === 'resize') {
      const dx = (e.clientX - dragState.startClientX) / w;
      const dy = (e.clientY - dragState.startClientY) / h;
      const minSize = 0.03;
      let nextW = dragState.origW;
      let nextH = dragState.origH;
      let nextX = dragState.origX;
      let nextY = dragState.origY;

      if (dragState.handle.includes('e')) {
        nextW = Math.max(minSize, dragState.origW + dx);
        nextX = dragState.origX + (nextW - dragState.origW) / 2;
      }
      if (dragState.handle.includes('w')) {
        nextW = Math.max(minSize, dragState.origW - dx);
        nextX = dragState.origX - (nextW - dragState.origW) / 2;
      }
      if (dragState.handle.includes('s')) {
        nextH = Math.max(minSize, dragState.origH + dy);
        nextY = dragState.origY + (nextH - dragState.origH) / 2;
      }
      if (dragState.handle.includes('n')) {
        nextH = Math.max(minSize, dragState.origH - dy);
        nextY = dragState.origY - (nextH - dragState.origH) / 2;
      }
      onUpdateLayer(dragState.layerId, { width: nextW, height: nextH, x: nextX, y: nextY }, true);
    } else if (dragState.kind === 'rotate') {
      const angleRad = Math.atan2(
        e.clientY - dragState.centerPxY,
        e.clientX - dragState.centerPxX,
      );
      let deg = (angleRad * 180) / Math.PI + 90;
      deg = ((deg % 360) + 360) % 360;
      // Snap cleanly near cardinal 90° angles
      for (const snap of [0, 90, 180, 270, 360]) {
        if (Math.abs(deg - snap) < 5) {
          deg = snap === 360 ? 0 : snap;
          break;
        }
      }
      onUpdateLayer(dragState.layerId, { rotation: Math.round(deg) }, true);
    }
  };

  const stopDrag = () => {
    setDragState(null);
  };

  const sortedLayers = [...configuration.layers].sort((a, b) => a.zIndex - b.zIndex);

  return (
    <div
      className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden p-4 sm:p-8"
      onPointerMove={handlePointerMove}
      onPointerUp={stopDrag}
      onPointerLeave={stopDrag}
      onClick={() => onSelectLayer(null)}
    >
      {/* Square 2D Die-line Layout Artboard */}
      <div
        ref={boardRef}
        style={{ transform: `scale(${zoom})` }}
        className="relative aspect-square w-full max-w-[min(68vh,560px)] rounded-2xl border border-zinc-300/70 bg-zinc-200/85 shadow-lg transition-transform duration-150"
      >
        {/* SVG Die-Line Canopy Sections */}
        <svg viewBox="0 0 1000 1000" className="h-full w-full select-none rounded-2xl">
          {product.sections.map((section) => {
            const fill =
              configuration.sectionColors[section.id]?.hex ?? product.defaultColor.hex;
            const points = section.dielinePolygon
              .map((p) => `${p.x * 1000},${p.y * 1000}`)
              .join(' ');
            const isHovered = hoveredSection === section.id;

            return (
              <g
                key={section.id}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredSection(section.id)}
                onMouseLeave={() => setHoveredSection(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectLayer(null);
                  onSelectSection(section.id);
                }}
              >
                <polygon
                  points={points}
                  fill={fill}
                  stroke={isHovered ? '#18181b' : '#71717a'}
                  strokeWidth={isHovered ? 3.5 : 2}
                  strokeDasharray="8 5"
                />
              </g>
            );
          })}

          {debugMode &&
            product.sections.map((section) => {
              const cx = (section.dielineBounds.x + section.dielineBounds.width / 2) * 1000;
              const cy = (section.dielineBounds.y + section.dielineBounds.height / 2) * 1000;
              return (
                <text
                  key={`${section.id}-lbl`}
                  x={cx}
                  y={cy}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#18181b"
                  fontSize="18"
                  fontWeight="700"
                  className="pointer-events-none"
                >
                  {section.shortLabel.toUpperCase()}
                </text>
              );
            })}
        </svg>

        {/* Interactive 2D Design Layers */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
          {sortedLayers.map((layer) => {
            if (!layer.visible) return null;
            const isSelected = layer.id === selectedLayerId;

            return (
              <div
                key={layer.id}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelectLayer(layer.id);
                  onBeginInteraction();
                  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                  setDragState({
                    kind: 'move',
                    layerId: layer.id,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origX: layer.x,
                    origY: layer.y,
                  });
                }}
                onClick={(e) => e.stopPropagation()}
                style={{
                  left: `${layer.x * 100}%`,
                  top: `${layer.y * 100}%`,
                  width: `${layer.width * 100}%`,
                  height: `${layer.height * 100}%`,
                  transform: `translate(-50%, -50%) rotate(${layer.rotation}deg)`,
                  zIndex: layer.zIndex + 10,
                }}
                className={`pointer-events-auto absolute flex cursor-move select-none items-center justify-center ${
                  isSelected ? 'ring-2 ring-blue-500' : 'hover:ring-1 hover:ring-blue-400/70'
                }`}
              >
                {layer.type === 'text' ? (
                  <div
                    style={{
                      fontFamily: layer.fontFamily,
                      fontSize: `${(layer.fontSizePx / 1000) * boardWidth}px`,
                      color: layer.color,
                      fontWeight: layer.bold ? 700 : 400,
                      fontStyle: layer.italic ? 'italic' : 'normal',
                      textAlign: layer.align,
                      lineHeight: 1.15,
                    }}
                    className="whitespace-nowrap px-1"
                  >
                    {layer.text}
                  </div>
                ) : (
                  <img
                    src={layer.src}
                    alt={layer.name}
                    draggable={false}
                    style={{ opacity: layer.opacity }}
                    className="h-full w-full object-contain"
                  />
                )}

                {/* Transform Handles (8 Resize + Top Rotation) */}
                {isSelected && (
                  <>
                    <button
                      type="button"
                      aria-label="Rotate layer"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onBeginInteraction();
                        const parentRect = (
                          e.currentTarget.parentElement as HTMLElement
                        ).getBoundingClientRect();
                        setDragState({
                          kind: 'rotate',
                          layerId: layer.id,
                          centerPxX: parentRect.left + parentRect.width / 2,
                          centerPxY: parentRect.top + parentRect.height / 2,
                        });
                      }}
                      className="absolute -top-7 left-1/2 flex h-5 w-5 -translate-x-1/2 cursor-grab items-center justify-center rounded-full border border-zinc-300 bg-white text-zinc-800 shadow-sm hover:bg-zinc-50"
                    >
                      <RotateCw className="h-3 w-3" />
                    </button>

                    {(
                      [
                        ['nw', '-left-1.5 -top-1.5 cursor-nwse-resize'],
                        ['n', 'left-1/2 -top-1.5 -translate-x-1/2 cursor-ns-resize'],
                        ['ne', '-right-1.5 -top-1.5 cursor-nesw-resize'],
                        ['e', '-right-1.5 top-1/2 -translate-y-1/2 cursor-ew-resize'],
                        ['se', '-bottom-1.5 -right-1.5 cursor-nwse-resize'],
                        ['s', '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize'],
                        ['sw', '-bottom-1.5 -left-1.5 cursor-nesw-resize'],
                        ['w', '-left-1.5 top-1/2 -translate-y-1/2 cursor-ew-resize'],
                      ] as const
                    ).map(([handle, posClass]) => (
                      <div
                        key={handle}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onBeginInteraction();
                          setDragState({
                            kind: 'resize',
                            layerId: layer.id,
                            handle,
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            origX: layer.x,
                            origY: layer.y,
                            origW: layer.width,
                            origH: layer.height,
                          });
                        }}
                        className={`absolute h-2.5 w-2.5 rounded-sm border border-white bg-blue-600 shadow ${posClass}`}
                      />
                    ))}
                  </>
                )}
              </div>
            );
          })}
        </div>

        {/* Hovered Section Pill */}
        {hoveredSection && (
          <div className="pointer-events-none absolute left-3 top-3 rounded-full bg-zinc-900/80 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
            {product.sections.find((s) => s.id === hoveredSection)?.label}
          </div>
        )}
      </div>

      {/* Bottom Floating Controls (matching reference Undo/Redo | Zoom | Debug bar) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="mt-4 inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-white/95 px-2.5 py-1.5 text-xs font-medium text-zinc-700 shadow-md backdrop-blur"
      >
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo"
          className="rounded-full p-1.5 transition hover:bg-zinc-100 disabled:opacity-35"
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo"
          className="rounded-full p-1.5 transition hover:bg-zinc-100 disabled:opacity-35"
        >
          <Redo2 className="h-3.5 w-3.5" />
        </button>

        <span className="mx-1 h-4 w-px bg-zinc-200" />

        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.15).toFixed(2)))}
          title="Zoom Out"
          className="rounded-full p-1 hover:bg-zinc-100"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setZoom(1)}
          className="px-1.5 text-[11px] font-semibold text-zinc-600 hover:text-zinc-900"
        >
          Zoom: {zoom === 1 ? 'Fit' : `${Math.round(zoom * 100)}%`}
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.45, +(z + 0.15).toFixed(2)))}
          title="Zoom In"
          className="rounded-full p-1 hover:bg-zinc-100"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>

        <span className="mx-1 h-4 w-px bg-zinc-200" />

        <button
          type="button"
          onClick={onToggleDebug}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
            debugMode ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:bg-zinc-100'
          }`}
        >
          <Eye className="h-3.5 w-3.5" />
          Debug
        </button>
      </div>
    </div>
  );
}
