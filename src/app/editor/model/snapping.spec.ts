import { snapPosition } from './snapping';

const canvas = { width: 300, height: 600 };
const title = (x: number, y = 400) => ({ x, y, width: 252, height: 62.4, rotate: 0 });

describe('Canvas snapping', () => {
  it('snaps the title to center and edges at the inclusive 4 px threshold', () => {
    for (let x = 20; x <= 28; x++) {
      expect(snapPosition(title(x), canvas)).toMatchObject({ x: 24, guideX: 150 });
    }
    expect(snapPosition(title(29), canvas)).toMatchObject({ x: 29, guideX: null });
    expect(snapPosition(title(48), canvas)).toMatchObject({ x: 48, guideX: 300 });
    expect(snapPosition(title(-4), canvas)).toMatchObject({ x: 0, guideX: 0 });
    expect(snapPosition(title(-5), canvas)).toMatchObject({ x: -5, guideX: null });
    expect(snapPosition(title(25), canvas, false)).toEqual({
      x: 25,
      y: 400,
      guideX: null,
      guideY: null,
    });
  });

  it('snaps both axes independently using the actual text height', () => {
    const result = snapPosition({ ...title(22, 268), height: 64 }, canvas);
    expect(result).toEqual({ x: 24, y: 268, guideX: 150, guideY: 300 });
    expect(snapPosition({ ...title(24, -4), height: 64 }, canvas)).toMatchObject({
      y: 0,
      guideY: 0,
    });
  });

  it('uses the outer bounds of a rotated image before clipping', () => {
    const rotate = 37;
    const width = 160;
    const height = 120;
    const radians = (rotate * Math.PI) / 180;
    const outerWidth = width * Math.abs(Math.cos(radians)) + height * Math.abs(Math.sin(radians));
    const outerHeight = width * Math.abs(Math.sin(radians)) + height * Math.abs(Math.cos(radians));
    const free = {
      x: (outerWidth - width) / 2 + 3,
      y: (outerHeight - height) / 2 - 4,
      width,
      height,
      rotate,
    };
    const result = snapPosition(free, canvas);
    expect(result.x).toBeCloseTo(free.x - 3, 9);
    expect(result.y).toBeCloseTo(free.y + 4, 9);
    expect(result.guideX).toBe(0);
    expect(result.guideY).toBe(0);
  });

  it('prefers the center when a full-size layer matches all three lines', () => {
    expect(snapPosition({ x: 0, y: 0, width: 300, height: 600, rotate: 0 }, canvas)).toEqual({
      x: 0,
      y: 0,
      guideX: 150,
      guideY: 300,
    });
  });
});
