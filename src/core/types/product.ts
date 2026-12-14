export interface Point2D {
  x: number; // Normalized 0..1 in 2D die-line artboard
  y: number; // Normalized 0..1 in 2D die-line artboard
}

export interface UVBounds {
  uMin: number;
  uMax: number;
  vMin: number; // 0 = top of texture image, 1 = bottom of texture image
  vMax: number;
  /** Clockwise rotation in degrees applied when projecting from upright 2D section into UV island */
  uvRotationDeg: 0 | 90 | 180 | 270;
  /** Bleed padding in normalized UV units to prevent seam artifacts on curved/folded edges */
  bleed?: {
    uMin: number;
    uMax: number;
    vMin: number;
    vMax: number;
  };
}

export interface SectionDef {
  id: string;
  label: string;
  shortLabel: string;
  group: string;
  /** Upright polygon in normalized 0..1 2D artboard space */
  dielinePolygon: Point2D[];
  /** Bounding box of this section in normalized 0..1 2D artboard space */
  dielineBounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  /** Orientation of the section in the unfolded 2D artboard (degrees clockwise from upright) */
  dielineRotationDeg: 0 | 90 | 180 | 270;
  /** Default camera preset when focusing this section in 3D */
  recommendedCameraPreset: string;
}

export interface SectionGroupDef {
  id: string;
  label: string;
  sectionIds: string[];
}

export interface OptionChoiceDef {
  value: string;
  label: string;
  description?: string;
  badge?: string;
  /** Shopify variant/option metadata (pricing itself is resolved by PricingService, not hardcoded in UI) */
  skuSegment: string;
  /** Optional rule disabling this choice when another option has specific values */
  disabledWhen?: {
    optionId: string;
    inValues: string[];
    reason: string;
  };
}

export interface OptionGroupDef {
  id: string;
  label: string;
  displayStyle: 'pills' | 'cards' | 'select';
  defaultValue: string;
  choices: OptionChoiceDef[];
}

export interface ProductModelVariant {
  id: string;
  label: string;
  glbUrl: string;
  customizableMaterialNames: string[];
  innerMaterialNames?: string[];
  frameNodePatterns: string[];
  uvMap: Record<string, UVBounds>;
  cameraDistance: number;
  cameraTargetY: number;
}

export interface CameraPreset {
  id: string;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export interface ColorSwatch {
  id: string;
  name: string;
  hex: string;
  pantone?: string;
}

export interface FontOption {
  id: string;
  label: string;
  cssFamily: string;
  category: string;
}

export interface ProductDefinition {
  id: string;
  skuPrefix: string;
  name: string;
  subtitle: string;
  tagline: string;
  defaultColor: {
    hex: string;
    pantone?: string;
  };
  /** Key in selectedOptions that selects which GLB model to load */
  modelSelectorOptionId: string;
  models: Record<string, ProductModelVariant>;
  optionGroups: OptionGroupDef[];
  sections: SectionDef[];
  sectionGroups: SectionGroupDef[];
  swatches: ColorSwatch[];
  fonts: FontOption[];
  cameraPresets: CameraPreset[];
}
