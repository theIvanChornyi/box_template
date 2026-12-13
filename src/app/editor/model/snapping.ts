import { Point } from './image-geometry';

export interface SnapGeometry extends Point {
  readonly width: number;
  readonly height: number;
  readonly rotate: number;
}

export interface SnapResult extends Point {
  readonly guideX: number | null;
  readonly guideY: number | null;
}

const SNAP_DISTANCE = 4;

function snapAxis(
  start: number,
  extent: number,
  canvasExtent: number,
): { offset: number; guide: number | null } {
  const targets = [0, canvasExtent / 2, canvasExtent];
  const positions = [start, start + extent / 2, start + extent];
  let offset = 0;
  let guide: number | null = null;
  let nearest = SNAP_DISTANCE + 1;
  // On equal corrections prefer the center, then the starting edge.
  for (const index of [1, 0, 2]) {
    const correction = targets[index] - positions[index];
    if (Math.abs(correction) < nearest && Math.abs(correction) <= SNAP_DISTANCE) {
      nearest = Math.abs(correction);
      offset = correction;
      guide = targets[index];
    }
  }
  return { offset, guide };
}

/** Snap visible outer bounds; coordinates remain unrounded CSS pixels. */
export function snapPosition(
  free: SnapGeometry,
  canvas: { readonly width: number; readonly height: number },
  enabled = true,
): SnapResult {
  if (!enabled) return { x: free.x, y: free.y, guideX: null, guideY: null };
  const radians = (free.rotate * Math.PI) / 180;
  const cosine = Math.abs(Math.cos(radians));
  const sine = Math.abs(Math.sin(radians));
  const outerWidth = free.width * cosine + free.height * sine;
  const outerHeight = free.width * sine + free.height * cosine;
  const left = free.x + (free.width - outerWidth) / 2;
  const top = free.y + (free.height - outerHeight) / 2;
  const horizontal = snapAxis(left, outerWidth, canvas.width);
  const vertical = snapAxis(top, outerHeight, canvas.height);
  return {
    x: free.x + horizontal.offset,
    y: free.y + vertical.offset,
    guideX: horizontal.guide,
    guideY: vertical.guide,
  };
}
