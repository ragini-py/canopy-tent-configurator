import { Box, Eye, Loader2 } from 'lucide-react';
import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import { ThreeProductScene } from '../core/engine/ThreeProductScene';
import {
  compositeModelUVTexture,
  preloadLayerImage,
} from '../core/engine/textureCompositor';
import type { ProductConfiguration } from '../core/types/config';
import type { ProductDefinition } from '../core/types/product';

export interface Viewport3DHandle {
  captureSnapshots: () => Array<{ label: string; dataUrl: string }>;
  captureCurrent: () => string | undefined;
  focusCameraPreset: (presetId: string) => void;
}

interface Viewport3DHostProps {
  product: ProductDefinition;
  configuration: ProductConfiguration;
  viewMode: '2d' | '3d';
  debugMode: boolean;
  onToggleDebug: () => void;
  onExpandTo3D: () => void;
}

/**
 * Single persistent WebGL Three.js scene that seamlessly morphs between:
 *  - Top-Right 3D Picture-in-Picture live thumbnail (when viewMode === '2d')
 *  - Full-Viewport Interactive 3D Orbit View with camera presets (when viewMode === '3d')
 */
export const Viewport3DHost = forwardRef<Viewport3DHandle, Viewport3DHostProps>(
  function Viewport3DHost(
    { product, configuration, viewMode, debugMode, onToggleDebug, onExpandTo3D },
    ref,
  ) {
    const mountRef = useRef<HTMLDivElement>(null);
    const sceneRef = useRef<ThreeProductScene | null>(null);
    const uvCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const artCanvasRef = useRef<HTMLCanvasElement | null>(null);

    const [activePreset, setActivePreset] = useState<string>('orbit');
    const [loadingModel, setLoadingModel] = useState<boolean>(true);
    const [modelError, setModelError] = useState<string | null>(null);

    const modelKey =
      configuration.selectedOptions[product.modelSelectorOptionId] ??
      Object.keys(product.models)[0];
    const activeModel = product.models[modelKey] ?? Object.values(product.models)[0];
    const frameOption = configuration.selectedOptions.frame ?? 'standard_alu';

    useImperativeHandle(ref, () => ({
      captureSnapshots: () => {
        if (!sceneRef.current) return [];
        const presets = product.cameraPresets.filter((p) => p.id !== 'top');
        return sceneRef.current.captureMultiAngleSnapshots(presets);
      },
      captureCurrent: () => {
        return sceneRef.current?.captureCurrentDataUrl();
      },
      focusCameraPreset: (presetId: string) => {
        const preset = product.cameraPresets.find((p) => p.id === presetId);
        if (preset && sceneRef.current) {
          setActivePreset(preset.id);
          sceneRef.current.setCameraPreset(preset);
        }
      },
    }));

    // Mount Three.js scene once
    useEffect(() => {
      if (!mountRef.current) return;
      uvCanvasRef.current = document.createElement('canvas');
      artCanvasRef.current = document.createElement('canvas');

      const scene = new ThreeProductScene(mountRef.current, { interactive: true });
      sceneRef.current = scene;

      return () => {
        scene.dispose();
        sceneRef.current = null;
      };
    }, []);

    // Load or swap GLB model when size variant changes
    useEffect(() => {
      let cancelled = false;
      const scene = sceneRef.current;
      if (!scene || !activeModel) return;

      setLoadingModel(true);
      setModelError(null);

      scene
        .loadModel(activeModel)
        .then(() => {
          if (cancelled) return;
          scene.applyFrameOptions(frameOption);
          if (uvCanvasRef.current && artCanvasRef.current) {
            compositeModelUVTexture(
              uvCanvasRef.current,
              artCanvasRef.current,
              product,
              activeModel,
              configuration,
              debugMode,
            );
            scene.updateFabricTexture(uvCanvasRef.current);
          }
          setLoadingModel(false);
        })
        .catch((err) => {
          if (cancelled) return;
          setModelError(err instanceof Error ? err.message : 'Failed to load 3D model');
          setLoadingModel(false);
        });

      return () => {
        cancelled = true;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeModel.id]);

    // Sync frame visibility / LED accent
    useEffect(() => {
      sceneRef.current?.applyFrameOptions(frameOption);
    }, [frameOption]);

    // Sync 2D configuration -> 3D CanvasTexture whenever colors, layers, or debug changes
    useEffect(() => {
      let cancelled = false;
      const scene = sceneRef.current;
      if (!scene || !uvCanvasRef.current || !artCanvasRef.current) return;

      const imageSrcs = configuration.layers
        .filter((l) => l.type === 'image' && l.visible)
        .map((l) => (l.type === 'image' ? l.src : ''));

      const syncTexture = () => {
        if (cancelled || !uvCanvasRef.current || !artCanvasRef.current) return;
        compositeModelUVTexture(
          uvCanvasRef.current,
          artCanvasRef.current,
          product,
          activeModel,
          configuration,
          debugMode,
        );
        scene.updateFabricTexture(uvCanvasRef.current);
      };

      if (imageSrcs.length > 0) {
        Promise.allSettled(imageSrcs.map((src) => preloadLayerImage(src))).then(syncTexture);
      }
      // Also run immediately so text & colors update at 60fps
      syncTexture();

      return () => {
        cancelled = true;
      };
    }, [configuration, activeModel, product, debugMode]);

    // Reset to Orbit framing nicely when entering 2D PiP
    useEffect(() => {
      if (viewMode === '2d' && sceneRef.current) {
        const orbit = product.cameraPresets[0];
        if (orbit) sceneRef.current.setCameraPreset(orbit, true);
      }
    }, [viewMode, product.cameraPresets]);

    const isPiP = viewMode === '2d';

    return (
      <div
        className={
          isPiP
            ? 'group absolute right-4 top-4 z-10 h-36 w-36 overflow-hidden rounded-2xl border border-zinc-200/90 bg-zinc-50/90 shadow-lg backdrop-blur transition-all hover:border-zinc-400 hover:shadow-xl sm:h-44 sm:w-44'
            : 'absolute inset-0 z-10'
        }
      >
        <div ref={mountRef} className="h-full w-full" />

        {loadingModel && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-white/70 backdrop-blur-xs">
            <div className="flex items-center gap-2 rounded-full bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white shadow">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {!isPiP && <span>Loading 3D Model…</span>}
            </div>
          </div>
        )}

        {modelError && (
          <div className="absolute inset-0 flex items-center justify-center bg-rose-50/90 p-3 text-center text-xs font-semibold text-rose-700">
            {modelError}
          </div>
        )}

        {/* PiP Overlay Badge & Click to Open 3D */}
        {isPiP && (
          <button
            type="button"
            onClick={onExpandTo3D}
            title="Switch to Full 3D Preview"
            className="absolute inset-0 flex flex-col justify-between bg-transparent p-2.5 text-left transition hover:bg-zinc-900/5"
          >
            <div className="flex justify-end">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-extrabold text-zinc-800 shadow-sm">
                <Box className="h-3 w-3" />
                3D
              </span>
            </div>
            <span className="self-start rounded-full bg-zinc-900/80 px-2 py-0.5 text-[10px] font-medium text-white opacity-0 transition group-hover:opacity-100">
              Expand 3D →
            </span>
          </button>
        )}

        {/* Full 3D Camera Preset Bar & Bottom Hint */}
        {!isPiP && (
          <>
            <div className="absolute right-4 top-4 flex flex-wrap items-center gap-1 rounded-full border border-zinc-200 bg-white/95 p-1 shadow-md backdrop-blur">
              {product.cameraPresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setActivePreset(preset.id);
                    sceneRef.current?.setCameraPreset(preset);
                  }}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    activePreset === preset.id
                      ? 'bg-zinc-900 text-white shadow-sm'
                      : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
              <span className="mx-0.5 h-4 w-px bg-zinc-200" />
              <button
                type="button"
                onClick={onToggleDebug}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                  debugMode ? 'bg-amber-400 text-zinc-950' : 'text-zinc-600 hover:bg-zinc-100'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                UV
              </button>
            </div>

            <div className="pointer-events-none absolute bottom-5 left-1/2 hidden -translate-x-1/2 rounded-full border border-zinc-200 bg-white/90 px-4 py-1.5 text-[11px] font-medium text-zinc-500 shadow-sm backdrop-blur md:block">
              Left-Click &amp; Drag to Rotate &nbsp;|&nbsp; Scroll to Zoom &nbsp;|&nbsp; Right-Click
              &amp; Drag to Pan
            </div>
          </>
        )}
      </div>
    );
  },
);
