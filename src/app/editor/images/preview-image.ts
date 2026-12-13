import { Directive, effect, input, signal } from '@angular/core';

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
    const scale = previewScale(width, height);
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

function previewScale(width: number, height: number): number {
  return Math.min(1, MAX_WIDTH / width, MAX_HEIGHT / height);
}

async function resizeUpload(src: string, signal: AbortSignal): Promise<Blob | null> {
  const image = new Image();
  image.src = src;
  await image.decode();
  const scale = previewScale(image.naturalWidth, image.naturalHeight);
  if (signal.aborted || scale === 1) return null;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

/** The original source stays in the model. A preview belongs to one mounted image. */
@Directive({
  selector: 'img[appPreviewImage]',
  host: { '[attr.src]': 'preview()' },
})
export class PreviewImage {
  readonly appPreviewImage = input.required<string>();
  protected readonly preview = signal<string | null>(null);

  constructor() {
    effect((onCleanup) => {
      const src = this.appPreviewImage();
      if (!/^data:image\/(png|jpeg|webp);base64,/i.test(src)) {
        this.preview.set(previewImageUrl(src));
        return;
      }

      this.preview.set(null);
      const controller = new AbortController();
      let objectUrl: string | undefined;
      onCleanup(() => {
        controller.abort();
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      });
      void resizeUpload(src, controller.signal)
        .catch(() => null)
        .then((blob) => {
          if (controller.signal.aborted) return;
          if (blob) objectUrl = URL.createObjectURL(blob);
          this.preview.set(objectUrl ?? src);
        });
    });
  }
}
