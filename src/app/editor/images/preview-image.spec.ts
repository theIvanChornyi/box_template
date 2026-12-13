import { previewImageUrl } from './preview-image';

describe('Preview image URLs', () => {
  it('bounds a width-only Unsplash photo without cropping or dropping its identifier', () => {
    const url = new URL(
      previewImageUrl('https://plus.unsplash.com/premium_photo-1?w=1587&fit=crop&ixid=x%3D&q=80'),
    );
    expect(url.searchParams.get('w')).toBe('600');
    expect(url.searchParams.get('h')).toBe('1200');
    expect(url.searchParams.get('fit')).toBe('max');
    expect(url.searchParams.get('ixid')).toBe('x=');
    expect(url.searchParams.get('q')).toBe('80');
  });

  it('preserves an explicit crop ratio and avoids multiplying the output size by DPR', () => {
    const url = new URL(
      previewImageUrl('https://images.unsplash.com/photo-1?w=2400&h=1600&fit=crop&dpr=2'),
    );
    expect(url.searchParams.get('w')).toBe('600');
    expect(url.searchParams.get('h')).toBe('400');
    expect(url.searchParams.get('fit')).toBe('crop');
    expect(url.searchParams.has('dpr')).toBe(false);
  });

  it('only applies CDN query parameters to unsigned Unsplash links', () => {
    for (const src of [
      'data:image/png;base64,abc',
      'https://images.unsplash.com/photo-2?w=2000&s=signature',
      'https://example.com/image?w=1587',
    ])
      expect(previewImageUrl(src)).toBe(src);
  });
});
