import { Pipe, PipeTransform } from '@angular/core';

// A single 2x banner rendition avoids a fresh download on every pointer move.
const MAX_WIDTH = 600;
const MAX_HEIGHT = 1200;

export function previewImageUrl(src: string): string {
  if (!/^https?:\/\/(images|plus)\.unsplash\.com\//i.test(src)) return src;
  const url = new URL(src);
  const params = url.searchParams;
  // A signed transformation cannot be changed without invalidating its signature.
  if (params.has('s')) return src;
  const width = Number(params.get('w'));
  const height = Number(params.get('h'));
  if (width > 0 && height > 0) {
    // Preserve the aspect ratio of an explicitly cropped image.
    const scale = Math.min(1, MAX_WIDTH / width, MAX_HEIGHT / height);
    params.set('w', String(Math.max(1, Math.round(width * scale))));
    params.set('h', String(Math.max(1, Math.round(height * scale))));
  } else {
    params.set('w', String(width > 0 ? Math.min(width, MAX_WIDTH) : MAX_WIDTH));
    params.set('h', String(height > 0 ? Math.min(height, MAX_HEIGHT) : MAX_HEIGHT));
    params.set('fit', 'max');
  }
  params.delete('dpr');
  return url.href;
}

@Pipe({ name: 'previewImage' })
export class PreviewImage implements PipeTransform {
  transform(src: string): string {
    return previewImageUrl(src);
  }
}
