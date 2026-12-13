export const FONT_FAMILIES = [
  'Arial',
  'Georgia',
  'Times New Roman',
  'Courier New',
  'Verdana',
] as const;
export type FontFamily = (typeof FONT_FAMILIES)[number];

interface LayerGeometry {
  readonly id: string;
  readonly visible: boolean;
  readonly x: number;
  readonly y: number;
  readonly width: number;
}

export interface ImageAnimation {
  readonly type: 'none' | 'fade-in';
  readonly duration: number;
  readonly delay: number;
}

export interface ImageLayer extends LayerGeometry {
  readonly type: 'image';
  readonly src: string;
  readonly height: number;
  readonly keepAspectRatio: boolean;
  readonly rotate: number;
  readonly opacity: number;
  readonly animation: ImageAnimation;
}

export interface TextLayer extends LayerGeometry {
  readonly type: 'text';
  readonly height: number;
  readonly rotate: number;
  readonly text: string;
  readonly fontSize: number;
  readonly fontFamily: FontFamily;
  readonly fontWeight: 'normal' | 'bold';
  readonly fontStyle: 'normal' | 'italic';
  readonly textDecoration: 'none' | 'underline' | 'line-through';
  readonly color: string;
  readonly textAlign: 'left' | 'center' | 'right';
}

export type Layer = ImageLayer | TextLayer;
export type ImagePatch = Partial<Omit<ImageLayer, 'id' | 'type'>>;
export type TextPatch = Partial<Omit<TextLayer, 'id' | 'type'>>;

export interface TemplateState {
  readonly schemaVersion: 1;
  readonly container: { readonly width: 300; readonly height: 600 };
  /** Bottom to top. The last element is the frontmost layer. */
  readonly components: readonly Layer[];
}

export function createEmptyTemplate(): TemplateState {
  return { schemaVersion: 1, container: { width: 300, height: 600 }, components: [] };
}

const PLACEHOLDER =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120"><rect width="160" height="120" fill="#e8edf3"/><path d="m0 120 55-65 35 35 30-25 40 55" fill="#a6b5c8"/><circle cx="115" cy="30" r="12" fill="#fff"/></svg>',
  );

export function createImageLayer(id: string): ImageLayer {
  return {
    id,
    visible: true,
    type: 'image',
    x: 20,
    y: 20,
    width: 160,
    height: 120,
    src: PLACEHOLDER,
    keepAspectRatio: true,
    rotate: 0,
    opacity: 1,
    animation: { type: 'none', duration: 800, delay: 0 },
  };
}

export const DEFAULT_TEXT_HEIGHT = 40;

export function createTextLayer(id: string): TextLayer {
  return {
    id,
    visible: true,
    type: 'text',
    x: 20,
    y: 20,
    width: 240,
    height: DEFAULT_TEXT_HEIGHT,
    rotate: 0,
    text: 'New text',
    fontSize: 24,
    fontFamily: 'Arial',
    fontWeight: 'normal',
    fontStyle: 'normal',
    textDecoration: 'none',
    color: '#111111',
    textAlign: 'left',
  };
}
