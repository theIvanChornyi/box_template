import { imageCorner, resizeFromCorner, Corner } from './image-geometry';
import { createImageLayer, ImageLayer } from './template-state';

const opposite: Record<Corner, Corner> = { nw: 'se', ne: 'sw', se: 'nw', sw: 'ne' };
const corners: Corner[] = ['nw', 'ne', 'se', 'sw'];

describe('Rotated image resize', () => {
  it.each([0, 37, 90])('keeps every opposite corner fixed at %i°', (rotate) => {
    for (const keepAspectRatio of [true, false]) {
      const image: ImageLayer = {
        ...createImageLayer('image'),
        x: 23,
        y: -14,
        rotate,
        keepAspectRatio,
      };
      for (const corner of corners) {
        const fixed = imageCorner(image, opposite[corner]);
        for (const delta of [
          { x: 45, y: -25 },
          { x: -250, y: -200 },
        ]) {
          const next = resizeFromCorner(image, corner, delta);
          const after = imageCorner({ ...next, rotate }, opposite[corner]);
          expect(after.x).toBeCloseTo(fixed.x, 9);
          expect(after.y).toBeCloseTo(fixed.y, 9);
          expect(next.width).toBeGreaterThanOrEqual(1);
          expect(next.height).toBeGreaterThanOrEqual(1);
          if (keepAspectRatio) expect(next.width / next.height).toBeCloseTo(4 / 3, 9);
        }
      }
    }
  });

  it('uses the initial ratio and clamps crossing without mirroring', () => {
    const image = createImageLayer('image');
    expect(resizeFromCorner(image, 'se', { x: 40, y: 30 })).toEqual({
      x: 20,
      y: 20,
      width: 200,
      height: 150,
    });
    const crossed = resizeFromCorner(image, 'se', { x: -500, y: -500 });
    expect(crossed.width).toBeGreaterThanOrEqual(1);
    expect(crossed.height).toBeGreaterThanOrEqual(1);
    expect(imageCorner({ ...crossed, rotate: 0 }, 'nw')).toEqual(imageCorner(image, 'nw'));
    const unlocked = resizeFromCorner({ ...image, keepAspectRatio: false }, 'se', {
      x: 20,
      y: -10,
    });
    expect(unlocked).toEqual({ x: 20, y: 20, width: 180, height: 110 });
  });
});
