import { TextLayer } from '../model/template-state';

/** Match the preview's text layout without depending on its DOM or visibility. */
export function fitTextHeight(layer: TextLayer): number {
  if (!Number.isFinite(layer.width) || layer.width < 1 || !Number.isFinite(layer.fontSize))
    return layer.height;
  const measure = document.createElement('div');
  Object.assign(measure.style, {
    position: 'fixed',
    left: '-100000px',
    top: '0',
    visibility: 'hidden',
    pointerEvents: 'none',
    width: `${layer.width}px`,
    height: 'auto',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
    lineHeight: '1.2',
    fontSize: `${layer.fontSize}px`,
    fontFamily: layer.fontFamily,
    fontWeight: layer.fontWeight,
    fontStyle: layer.fontStyle,
  });
  measure.textContent = layer.text;
  document.body.append(measure);
  try {
    return Math.max(layer.height, Math.ceil(measure.getBoundingClientRect().height));
  } finally {
    measure.remove();
  }
}
