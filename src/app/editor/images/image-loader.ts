import { InjectionToken } from '@angular/core';
import { previewImageUrl } from './preview-image';

export interface DecodedImage {
  readonly src: string;
  readonly width: number;
  readonly height: number;
}
export interface ImageLoader {
  fromUrl(url: string, signal: AbortSignal): Promise<DecodedImage>;
  fromFile(file: File, signal: AbortSignal): Promise<DecodedImage>;
}

function decode(src: string, signal: AbortSignal): Promise<DecodedImage> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const cleanup = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      image.onload = null;
      image.onerror = null;
    };
    const fail = (message: string) => {
      cleanup();
      image.src = '';
      reject(new Error(message));
    };
    const abort = () => fail('Image loading cancelled.');
    const timer = setTimeout(
      () => fail('Image loading timed out. Check the URL and try again.'),
      15000,
    );
    image.onload = () => {
      if (!image.naturalWidth || !image.naturalHeight) {
        fail('The image could not be decoded.');
        return;
      }
      cleanup();
      resolve({ src, width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => fail('The image could not be loaded. Check the source and try again.');
    if (signal.aborted) {
      abort();
      return;
    }
    signal.addEventListener('abort', abort, { once: true });
    image.src = previewImageUrl(src);
  });
}

function readFile(file: File, signal: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const cleanup = () => signal.removeEventListener('abort', abort);
    const abort = () => {
      reader.abort();
      cleanup();
      reject(new Error('File reading cancelled.'));
    };
    reader.onload = () => {
      cleanup();
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('The file could not be read.'));
    };
    reader.onerror = () => {
      cleanup();
      reject(new Error('The file could not be read.'));
    };
    if (signal.aborted) {
      abort();
      return;
    }
    signal.addEventListener('abort', abort, { once: true });
    reader.readAsDataURL(file);
  });
}

export const IMAGE_LOADER = new InjectionToken<ImageLoader>('ImageLoader', {
  providedIn: 'root',
  factory: () => ({
    fromUrl: (url, signal) => decode(url, signal),
    fromFile: async (file, signal) => {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
        throw new Error('Choose a PNG, JPEG or WebP image.');
      return decode(await readFile(file, signal), signal);
    },
  }),
});
