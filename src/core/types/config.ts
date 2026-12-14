export interface SectionColorValue {
  hex: string;
  pantone?: string;
  swatchName?: string;
}

export interface BaseLayer {
  id: string;
  type: 'text' | 'image';
  name: string;
  /** Center X in normalized 0..1 2D artboard coordinates */
  x: number;
  /** Center Y in normalized 0..1 2D artboard coordinates */
  y: number;
  /** Width in normalized 0..1 2D artboard coordinates */
  width: number;
  /** Height in normalized 0..1 2D artboard coordinates */
  height: number;
  /** Rotation in degrees */
  rotation: number;
  zIndex: number;
  visible: boolean;
  /** Optional explicit section assignment for structured summary/pricing */
  assignedSectionId?: string;
}

export interface TextLayer extends BaseLayer {
  type: 'text';
  text: string;
  fontFamily: string;
  fontLabel: string;
  fontSizePx: number; // Logical font size at 1000px artboard scale (10..120)
  color: string;
  bold: boolean;
  italic: boolean;
  align: 'left' | 'center' | 'right';
}

export interface ImageLayer extends BaseLayer {
  type: 'image';
  src: string; // Data URL or object URL for instant rendering & PDF export
  originalFileName: string;
  mimeType: string;
  naturalWidth: number;
  naturalHeight: number;
  opacity: number;
}

export type DesignLayer = TextLayer | ImageLayer;

export interface ProductConfiguration {
  schemaVersion: '1.0';
  configurationId: string;
  productId: string;
  selectedOptions: Record<string, string>;
  sectionColors: Record<string, SectionColorValue>;
  layers: DesignLayer[];
  designNotes: string;
  updatedAt: string;
}
