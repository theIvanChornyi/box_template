import { FONT_FAMILIES, ImagePatch, Layer, TemplateState, TextPatch } from './template-state';
import { ImageGeometry, resizeImageDimension } from './image-geometry';

const finite = (value: number) => Number.isFinite(value);
const range = (value: number, min: number, max = Infinity) =>
  finite(value) && value >= min && value <= max;

export function isValidLayer(layer: Layer): boolean {
  if (
    !layer.id.trim() ||
    typeof layer.visible !== 'boolean' ||
    !finite(layer.x) ||
    !finite(layer.y) ||
    !range(layer.width, 1)
  )
    return false;
  if (layer.type === 'image') {
    return (
      typeof layer.src === 'string' &&
      typeof layer.keepAspectRatio === 'boolean' &&
      range(layer.height, 1) &&
      range(layer.rotate, -360, 360) &&
      range(layer.opacity, 0, 1) &&
      ['none', 'fade-in'].includes(layer.animation.type) &&
      Number.isInteger(layer.animation.duration) &&
      range(layer.animation.duration, 0) &&
      Number.isInteger(layer.animation.delay) &&
      range(layer.animation.delay, 0)
    );
  }
  return (
    typeof layer.text === 'string' &&
    range(layer.height, 1) &&
    range(layer.rotate, -360, 360) &&
    range(layer.fontSize, 8, 120) &&
    FONT_FAMILIES.includes(layer.fontFamily) &&
    ['normal', 'bold'].includes(layer.fontWeight) &&
    ['normal', 'italic'].includes(layer.fontStyle) &&
    ['none', 'underline', 'line-through'].includes(layer.textDecoration) &&
    /^#[\da-f]{6}$/i.test(layer.color) &&
    ['left', 'center', 'right'].includes(layer.textAlign)
  );
}

export function layersEqual(a: Layer, b: Layer): boolean {
  if (a.id !== b.id || a.type !== b.type) return false;
  return (
    a === b ||
    Object.keys(b).every((key) => {
      const field = key as keyof Layer;
      if (key === 'animation' && a.type === 'image' && b.type === 'image') {
        return (
          a.animation.type === b.animation.type &&
          a.animation.duration === b.animation.duration &&
          a.animation.delay === b.animation.delay
        );
      }
      return a[field] === b[field];
    })
  );
}

function replaceLayer(state: TemplateState, next: Layer): TemplateState {
  const current = state.components.find((layer) => layer.id === next.id);
  if (!current || !isValidLayer(next)) return state;
  if (layersEqual(current, next)) return state;
  return {
    ...state,
    components: state.components.map((layer) => (layer.id === next.id ? next : layer)),
  };
}

export function addLayer(state: TemplateState, layer: Layer): TemplateState {
  if (!isValidLayer(layer) || state.components.some((item) => item.id === layer.id)) return state;
  return { ...state, components: [...state.components, layer] };
}

export function removeLayer(state: TemplateState, id: string): TemplateState {
  if (!state.components.some((layer) => layer.id === id)) return state;
  return { ...state, components: state.components.filter((layer) => layer.id !== id) };
}

export function toggleLayerVisibility(state: TemplateState, id: string): TemplateState {
  const layer = state.components.find((item) => item.id === id);
  if (!layer) return state;
  return replaceLayer(state, { ...layer, visible: !layer.visible });
}

export function moveLayer(
  state: TemplateState,
  id: string,
  direction: 'up' | 'down',
): TemplateState {
  const index = state.components.findIndex((layer) => layer.id === id);
  const target = index + (direction === 'up' ? 1 : -1);
  if (index < 0 || target < 0 || target >= state.components.length) return state;
  const components = [...state.components];
  [components[index], components[target]] = [components[target], components[index]];
  return { ...state, components };
}

/** Place a layer above or below another row in the top-to-bottom Layers panel. */
export function placeLayer(
  state: TemplateState,
  id: string,
  targetId: string,
  side: 'before' | 'after',
): TemplateState {
  if (id === targetId) return state;
  const from = state.components.findIndex((layer) => layer.id === id);
  if (from < 0) return state;
  const components = [...state.components];
  const [layer] = components.splice(from, 1);
  const target = components.findIndex((item) => item.id === targetId);
  if (target < 0) return state;
  components.splice(target + (side === 'before' ? 1 : 0), 0, layer);
  return components.every((item, index) => item === state.components[index])
    ? state
    : { ...state, components };
}

/** Only declared editable fields may be changed, including at runtime. */
function acceptsPatch(layer: Layer, patch: ImagePatch | TextPatch): boolean {
  return Object.keys(patch).every(
    (key) => key !== 'id' && key !== 'type' && Object.hasOwn(layer, key),
  );
}

export function updateText(state: TemplateState, id: string, patch: TextPatch): TemplateState {
  const layer = state.components.find((layer) => layer.id === id);
  if (layer?.type !== 'text' || !acceptsPatch(layer, patch)) return state;
  return replaceLayer(state, { ...layer, ...patch });
}

export function setTextGeometry(
  state: TemplateState,
  id: string,
  geometry: ImageGeometry,
): TemplateState {
  const layer = state.components.find((item) => item.id === id);
  if (layer?.type !== 'text') return state;
  return replaceLayer(state, { ...layer, ...geometry });
}

/** Size changes use resizeImage so aspect-ratio constraints have a single implementation. */
export function updateImage(
  state: TemplateState,
  id: string,
  patch: Omit<ImagePatch, 'width' | 'height'>,
): TemplateState {
  const layer = state.components.find((layer) => layer.id === id);
  if (
    layer?.type !== 'image' ||
    !acceptsPatch(layer, patch) ||
    Object.hasOwn(patch, 'width') ||
    Object.hasOwn(patch, 'height')
  )
    return state;
  return replaceLayer(state, { ...layer, ...patch });
}

export function resizeImage(
  state: TemplateState,
  id: string,
  dimension: 'width' | 'height',
  value: number,
): TemplateState {
  const layer = state.components.find((layer) => layer.id === id);
  if (layer?.type !== 'image' || !range(value, 1)) return state;
  const size = resizeImageDimension(layer, dimension, value);
  return replaceLayer(state, { ...layer, ...size });
}

export function setImageGeometry(
  state: TemplateState,
  id: string,
  geometry: ImageGeometry,
): TemplateState {
  const layer = state.components.find((item) => item.id === id);
  if (layer?.type !== 'image') return state;
  return replaceLayer(state, { ...layer, ...geometry });
}

/** Apply a decoded source atomically, using the current width and lock setting. */
export function replaceImageSource(
  state: TemplateState,
  id: string,
  src: string,
  naturalWidth: number,
  naturalHeight: number,
): TemplateState {
  const layer = state.components.find((item) => item.id === id);
  if (layer?.type !== 'image' || !src || !range(naturalWidth, 1) || !range(naturalHeight, 1))
    return state;
  const ratio = naturalWidth / naturalHeight;
  const width = layer.keepAspectRatio ? Math.max(layer.width, ratio) : layer.width;
  const height = layer.keepAspectRatio ? width / ratio : layer.height;
  return replaceLayer(state, { ...layer, src, width, height });
}
