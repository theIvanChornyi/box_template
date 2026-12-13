import { ImageLayer } from './template-state';

export interface Point {
  readonly x: number;
  readonly y: number;
}
export interface ImageGeometry extends Point {
  readonly width: number;
  readonly height: number;
}
export type ResizableGeometry = ImageGeometry & Pick<ImageLayer, 'rotate' | 'keepAspectRatio'>;
export type Corner = 'nw' | 'ne' | 'se' | 'sw';

const signs: Record<Corner, Point> = {
  nw: { x: -1, y: -1 },
  ne: { x: 1, y: -1 },
  se: { x: 1, y: 1 },
  sw: { x: -1, y: 1 },
};
const oppositeCorner: Record<Corner, Corner> = { nw: 'se', ne: 'sw', se: 'nw', sw: 'ne' };

function rotate(point: Point, degrees: number): Point {
  const radians = (degrees * Math.PI) / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  return { x: point.x * cosine - point.y * sine, y: point.x * sine + point.y * cosine };
}

export function imageCorner(
  image: ImageGeometry & Pick<ImageLayer, 'rotate'>,
  corner: Corner,
): Point {
  const sign = signs[corner];
  const offset = rotate(
    { x: (sign.x * image.width) / 2, y: (sign.y * image.height) / 2 },
    image.rotate,
  );
  return { x: image.x + image.width / 2 + offset.x, y: image.y + image.height / 2 + offset.y };
}

/** One minimum-size rule for numeric fields and pointer gestures. */
export function constrainedImageSize(
  image: ResizableGeometry,
  width: number,
  height: number,
): Pick<ImageGeometry, 'width' | 'height'> {
  if (image.keepAspectRatio) {
    const scale = Math.max(
      width / image.width,
      height / image.height,
      1 / image.width,
      1 / image.height,
    );
    return { width: image.width * scale, height: image.height * scale };
  }
  return { width: Math.max(1, width), height: Math.max(1, height) };
}

export function resizeImageDimension(
  image: ImageLayer,
  dimension: 'width' | 'height',
  value: number,
): Pick<ImageGeometry, 'width' | 'height'> {
  if (image.keepAspectRatio) {
    const scale = value / image[dimension];
    return constrainedImageSize(image, image.width * scale, image.height * scale);
  }
  return constrainedImageSize(
    image,
    dimension === 'width' ? value : image.width,
    dimension === 'height' ? value : image.height,
  );
}

/** Delta is measured in unrotated canvas axes; the opposite corner stays fixed. */
export function resizeFromCorner(
  image: ResizableGeometry,
  corner: Corner,
  delta: Point,
): ImageGeometry {
  const sign = signs[corner];
  const local = rotate(delta, -image.rotate);
  const projectedWidth = image.width + sign.x * local.x;
  const projectedHeight = image.height + sign.y * local.y;
  let size: Pick<ImageGeometry, 'width' | 'height'>;
  if (image.keepAspectRatio) {
    const denominator = image.width ** 2 + image.height ** 2;
    const scale =
      1 + (sign.x * local.x * image.width + sign.y * local.y * image.height) / denominator;
    size = constrainedImageSize(image, image.width * scale, image.height * scale);
  } else {
    size = constrainedImageSize(image, projectedWidth, projectedHeight);
  }
  const opposite = signs[oppositeCorner[corner]];
  const fixed = imageCorner(image, oppositeCorner[corner]);
  const offset = rotate(
    { x: (opposite.x * size.width) / 2, y: (opposite.y * size.height) / 2 },
    image.rotate,
  );
  const center = { x: fixed.x - offset.x, y: fixed.y - offset.y };
  return { x: center.x - size.width / 2, y: center.y - size.height / 2, ...size };
}
