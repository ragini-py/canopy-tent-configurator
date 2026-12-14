import { useCallback, useMemo, useState } from 'react';
import type {
  DesignLayer,
  ImageLayer,
  ProductConfiguration,
  SectionColorValue,
  TextLayer,
} from '../types/config';
import type { ProductDefinition } from '../types/product';

const MAX_HISTORY = 40;

function createId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}

export function createInitialConfiguration(
  product: ProductDefinition,
  initialOptions?: Record<string, string>,
): ProductConfiguration {
  const selectedOptions: Record<string, string> = {};
  for (const group of product.optionGroups) {
    selectedOptions[group.id] = initialOptions?.[group.id] ?? group.defaultValue;
  }
  // Enforce compatibility constraints on initial state
  for (const group of product.optionGroups) {
    const currentVal = selectedOptions[group.id];
    const choice = group.choices.find((c) => c.value === currentVal);
    if (choice?.disabledWhen) {
      const depVal = selectedOptions[choice.disabledWhen.optionId];
      if (choice.disabledWhen.inValues.includes(depVal)) {
        selectedOptions[group.id] = group.defaultValue;
      }
    }
  }

  const sectionColors: Record<string, SectionColorValue> = {};
  for (const sec of product.sections) {
    sectionColors[sec.id] = {
      hex: product.defaultColor.hex,
      pantone: product.defaultColor.pantone,
      swatchName: 'MVP Gold',
    };
  }

  return {
    schemaVersion: '1.0',
    configurationId: createId('CFG'),
    productId: product.id,
    selectedOptions,
    sectionColors,
    layers: [],
    designNotes: '',
    updatedAt: new Date().toISOString(),
  };
}

export function useConfiguratorStore(
  product: ProductDefinition,
  initialOptions?: Record<string, string>,
) {
  const [present, setPresent] = useState<ProductConfiguration>(() =>
    createInitialConfiguration(product, initialOptions),
  );
  const [past, setPast] = useState<ProductConfiguration[]>([]);
  const [future, setFuture] = useState<ProductConfiguration[]>([]);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [activeSectionTarget, setActiveSectionTarget] = useState<string>('all');

  const commit = useCallback((updater: (prev: ProductConfiguration) => ProductConfiguration) => {
    setPresent((prev) => {
      const next = updater(prev);
      if (next === prev) return prev;
      const stamped: ProductConfiguration = {
        ...next,
        updatedAt: new Date().toISOString(),
      };
      setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), prev]);
      setFuture([]);
      return stamped;
    });
  }, []);

  /** Live transient update during pointer drag/resize without flooding undo stack */
  const updateTransient = useCallback((updater: (prev: ProductConfiguration) => ProductConfiguration) => {
    setPresent((prev) => {
      const next = updater(prev);
      if (next === prev) return prev;
      return {
        ...next,
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const pushHistorySnapshot = useCallback((snapshot: ProductConfiguration) => {
    setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), snapshot]);
    setFuture([]);
  }, []);

  const undo = useCallback(() => {
    setPast((p) => {
      if (p.length === 0) return p;
      const previous = p[p.length - 1];
      setPresent((curr) => {
        setFuture((f) => [curr, ...f]);
        return previous;
      });
      return p.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setPresent((curr) => {
        setPast((p) => [...p, curr]);
        return next;
      });
      return f.slice(1);
    });
  }, []);

  const setOption = useCallback(
    (optionId: string, value: string) => {
      commit((prev) => {
        const nextOptions = { ...prev.selectedOptions, [optionId]: value };
        // Re-validate compatibility constraints across all option groups
        for (const group of product.optionGroups) {
          const val = nextOptions[group.id];
          const choice = group.choices.find((c) => c.value === val);
          if (choice?.disabledWhen) {
            const depVal = nextOptions[choice.disabledWhen.optionId];
            if (choice.disabledWhen.inValues.includes(depVal)) {
              nextOptions[group.id] = group.defaultValue;
            }
          }
        }
        return { ...prev, selectedOptions: nextOptions };
      });
    },
    [commit, product.optionGroups],
  );

  const setSelectedOptionsBatch = useCallback(
    (options: Record<string, string>) => {
      commit((prev) => {
        const nextOptions = { ...prev.selectedOptions, ...options };
        for (const group of product.optionGroups) {
          const val = nextOptions[group.id];
          const choice = group.choices.find((c) => c.value === val);
          if (choice?.disabledWhen) {
            const depVal = nextOptions[choice.disabledWhen.optionId];
            if (choice.disabledWhen.inValues.includes(depVal)) {
              nextOptions[group.id] = group.defaultValue;
            }
          }
        }
        return { ...prev, selectedOptions: nextOptions };
      });
    },
    [commit, product.optionGroups],
  );

  const applyColorToTarget = useCallback(
    (targetId: string, color: SectionColorValue) => {
      commit((prev) => {
        const nextColors = { ...prev.sectionColors };
        const groupMatch = product.sectionGroups.find((g) => g.id === targetId);
        if (groupMatch) {
          for (const secId of groupMatch.sectionIds) {
            nextColors[secId] = { ...color };
          }
        } else if (nextColors[targetId] !== undefined) {
          nextColors[targetId] = { ...color };
        }
        return { ...prev, sectionColors: nextColors };
      });
    },
    [commit, product.sectionGroups],
  );

  const addTextLayer = useCallback(
    (targetSectionId?: string) => {
      const section = targetSectionId
        ? product.sections.find((s) => s.id === targetSectionId)
        : product.sections.find((s) => s.id === 'front_valance');

      const defaultFont = product.fonts[0];
      const maxZ = present.layers.reduce((m, l) => Math.max(m, l.zIndex), 0);

      const cx = section ? section.dielineBounds.x + section.dielineBounds.width / 2 : 0.5;
      const cy = section ? section.dielineBounds.y + section.dielineBounds.height / 2 : 0.929;
      const isVertical = section ? section.dielineRotationDeg === 90 || section.dielineRotationDeg === 270 : false;

      const newLayer: TextLayer = {
        id: createId('txt'),
        type: 'text',
        name: `Text ${present.layers.filter((l) => l.type === 'text').length + 1}`,
        text: 'YOUR BRAND',
        fontFamily: defaultFont.cssFamily,
        fontLabel: defaultFont.label,
        fontSizePx: 32,
        color: '#18181b',
        bold: true,
        italic: false,
        align: 'center',
        x: cx,
        y: cy,
        width: isVertical ? 0.065 : 0.24,
        height: isVertical ? 0.24 : 0.065,
        rotation: section?.dielineRotationDeg ?? 0,
        zIndex: maxZ + 1,
        visible: true,
        assignedSectionId: section?.id,
      };

      commit((prev) => ({
        ...prev,
        layers: [...prev.layers, newLayer],
      }));
      setSelectedLayerId(newLayer.id);
      return newLayer.id;
    },
    [commit, present.layers, product.fonts, product.sections],
  );

  const addImageLayer = useCallback(
    (
      payload: {
        src: string;
        fileName: string;
        mimeType: string;
        naturalWidth: number;
        naturalHeight: number;
      },
      targetSectionId?: string,
    ) => {
      const section = targetSectionId
        ? product.sections.find((s) => s.id === targetSectionId)
        : product.sections.find((s) => s.id === 'front_peak');

      const maxZ = present.layers.reduce((m, l) => Math.max(m, l.zIndex), 0);
      const aspect = payload.naturalWidth > 0 && payload.naturalHeight > 0
        ? payload.naturalWidth / payload.naturalHeight
        : 1;

      const baseSize = section?.group === 'valance' ? 0.062 : 0.11;
      const w = aspect >= 1 ? baseSize * Math.min(aspect, 2.2) : baseSize;
      const h = aspect >= 1 ? baseSize : baseSize / Math.max(aspect, 0.45);

      const cx = section ? section.dielineBounds.x + section.dielineBounds.width / 2 : 0.5;
      const cy = section
        ? section.group === 'peak'
          ? section.id === 'front_peak'
            ? section.dielineBounds.y + section.dielineBounds.height * 0.68
            : section.id === 'back_peak'
              ? section.dielineBounds.y + section.dielineBounds.height * 0.32
              : section.dielineBounds.y + section.dielineBounds.height / 2
          : section.dielineBounds.y + section.dielineBounds.height / 2
        : 0.72;

      const newLayer: ImageLayer = {
        id: createId('img'),
        type: 'image',
        name: payload.fileName,
        src: payload.src,
        originalFileName: payload.fileName,
        mimeType: payload.mimeType,
        naturalWidth: payload.naturalWidth,
        naturalHeight: payload.naturalHeight,
        opacity: 1,
        x: cx,
        y: cy,
        width: Math.min(w, 0.35),
        height: Math.min(h, 0.35),
        rotation: section?.dielineRotationDeg ?? 0,
        zIndex: maxZ + 1,
        visible: true,
        assignedSectionId: section?.id,
      };

      commit((prev) => ({
        ...prev,
        layers: [...prev.layers, newLayer],
      }));
      setSelectedLayerId(newLayer.id);
      return newLayer.id;
    },
    [commit, present.layers, product.sections],
  );

  const updateLayer = useCallback(
    (layerId: string, patch: Partial<DesignLayer>, transient = false) => {
      const fn = transient ? updateTransient : commit;
      fn((prev) => ({
        ...prev,
        layers: prev.layers.map((l) => (l.id === layerId ? ({ ...l, ...patch } as DesignLayer) : l)),
      }));
    },
    [commit, updateTransient],
  );

  const centerLayerOnSection = useCallback(
    (layerId: string, sectionId: string) => {
      const section = product.sections.find((s) => s.id === sectionId);
      if (!section) return;
      const cx = section.dielineBounds.x + section.dielineBounds.width / 2;
      const cy =
        section.group === 'peak'
          ? section.id === 'front_peak'
            ? section.dielineBounds.y + section.dielineBounds.height * 0.62
            : section.id === 'back_peak'
              ? section.dielineBounds.y + section.dielineBounds.height * 0.38
              : section.dielineBounds.y + section.dielineBounds.height / 2
          : section.dielineBounds.y + section.dielineBounds.height / 2;

      const adjustedX =
        section.id === 'left_peak'
          ? section.dielineBounds.x + section.dielineBounds.width * 0.38
          : section.id === 'right_peak'
            ? section.dielineBounds.x + section.dielineBounds.width * 0.62
            : cx;

      updateLayer(layerId, {
        x: adjustedX,
        y: cy,
        rotation: section.dielineRotationDeg,
        assignedSectionId: section.id,
      });
    },
    [product.sections, updateLayer],
  );

  const bringToFront = useCallback(
    (layerId: string) => {
      commit((prev) => {
        const maxZ = prev.layers.reduce((m, l) => Math.max(m, l.zIndex), 0);
        return {
          ...prev,
          layers: prev.layers.map((l) => (l.id === layerId ? { ...l, zIndex: maxZ + 1 } : l)),
        };
      });
    },
    [commit],
  );

  const deleteLayer = useCallback(
    (layerId: string) => {
      commit((prev) => ({
        ...prev,
        layers: prev.layers.filter((l) => l.id !== layerId),
      }));
      setSelectedLayerId((curr) => (curr === layerId ? null : curr));
    },
    [commit],
  );

  const setDesignNotes = useCallback(
    (notes: string) => {
      updateTransient((prev) => ({ ...prev, designNotes: notes }));
    },
    [updateTransient],
  );

  const loadConfiguration = useCallback(
    (cfg: ProductConfiguration) => {
      commit(() => cfg);
      setSelectedLayerId(null);
    },
    [commit],
  );

  const selectedLayer = useMemo(
    () => present.layers.find((l) => l.id === selectedLayerId) ?? null,
    [present.layers, selectedLayerId],
  );

  return {
    configuration: present,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    selectedLayerId,
    selectedLayer,
    activeSectionTarget,
    setActiveSectionTarget,
    setSelectedLayerId,
    setOption,
    setSelectedOptionsBatch,
    applyColorToTarget,
    addTextLayer,
    addImageLayer,
    updateLayer,
    centerLayerOnSection,
    bringToFront,
    deleteLayer,
    setDesignNotes,
    loadConfiguration,
    pushHistorySnapshot,
    undo,
    redo,
  };
}
