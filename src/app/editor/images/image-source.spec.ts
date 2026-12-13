import { TestBed } from '@angular/core/testing';
import { EditorStore } from '../editor-store';
import { DecodedImage, IMAGE_LOADER, ImageLoader } from './image-loader';
import { ImageSource } from './image-source';

function deferred() {
  let resolve!: (image: DecodedImage) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<DecodedImage>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
function setup() {
  const queue: ReturnType<typeof deferred>[] = [];
  const loader: ImageLoader = {
    fromUrl: vi.fn(() => {
      const item = deferred();
      queue.push(item);
      return item.promise;
    }),
    fromFile: vi.fn(() => {
      const item = deferred();
      queue.push(item);
      return item.promise;
    }),
  };
  TestBed.configureTestingModule({
    providers: [EditorStore, ImageSource, { provide: IMAGE_LOADER, useValue: loader }],
  });
  const store = TestBed.inject(EditorStore);
  const source = TestBed.inject(ImageSource);
  store.add('image');
  const id = store.selectedId()!;
  TestBed.tick();
  return { store, source, id, queue, loader };
}
const image = (src: string): DecodedImage => ({ src, width: 200, height: 100 });

describe('Image source requests', () => {
  it('keeps the latest source and ignores a late failure from the previous request', async () => {
    const { store, source, id, queue } = setup();
    const first = source.url(id, 'https://example.com/first.png');
    const second = source.url(id, 'https://example.com/second.png');
    queue[1].resolve(image('second'));
    await second;
    queue[0].reject(new Error('Old failure'));
    await first;
    expect(store.selectedLayer()).toMatchObject({ src: 'second', width: 160, height: 80 });
    expect(source.status(id)).toMatchObject({ loading: false, error: '' });
    expect(store.history()).toHaveLength(3);
  });
  it('applies to its original id, preserving edits made while loading', async () => {
    const { store, source, id, queue } = setup();
    const pending = source.url(id, 'https://example.com/a.png');
    store.updateImage(id, { rotate: 37 });
    store.resizeImage(id, 'width', 80);
    store.add('image');
    const selected = store.selectedId();
    queue[0].resolve(image('a'));
    await pending;
    expect(store.template().components[0]).toMatchObject({
      src: 'a',
      width: 80,
      height: 40,
      rotate: 37,
    });
    expect(store.selectedId()).toBe(selected);
    expect(store.selectedLayer()).not.toMatchObject({ src: 'a' });
  });
  it('ignores completion after deletion, undo or new blank', async () => {
    const { store, source, id, queue } = setup();
    let pending = source.url(id, 'https://example.com/a.png');
    store.remove(id);
    queue[0].resolve(image('deleted'));
    await pending;
    expect(store.template().components).toHaveLength(0);
    store.undo();
    pending = source.url(id, 'https://example.com/b.png');
    store.undo();
    store.redo();
    queue[1].resolve(image('stale'));
    await pending;
    expect(store.template().components[0]).not.toMatchObject({ src: 'stale' });
    pending = source.url(id, 'https://example.com/c.png');
    store.newBlank();
    queue[2].resolve(image('cleared'));
    await pending;
    expect(store.template().components).toHaveLength(0);
  });
  it('keeps the previous source and history on a failed replacement or invalid URL', async () => {
    const { store, source, id, queue, loader } = setup();
    const before = store.template();
    await source.url(id, 'javascript:alert(1)');
    expect(loader.fromUrl).not.toHaveBeenCalled();
    expect(source.status(id).error).toContain('HTTP');
    const pending = source.url(id, 'https://example.com/broken.png');
    queue[0].reject(new Error('Broken image'));
    await pending;
    expect(store.template()).toBe(before);
    expect(store.history()).toHaveLength(2);
    expect(source.status(id).error).toBe('Broken image');
  });
  it('waits for a field edit and then records replacement separately', async () => {
    const { store, source, id, queue } = setup();
    const pending = source.url(id, 'https://example.com/a.png');
    store.beginEdit('Rotate image');
    store.updateImage(id, { rotate: 90 });
    queue[0].resolve(image('new'));
    await Promise.resolve();
    TestBed.tick();
    expect(store.isEditing()).toBe(true);
    expect(store.history()).toHaveLength(2);
    expect(store.selectedLayer()).not.toMatchObject({ src: 'new' });
    store.updateImage(id, { rotate: 100 });
    store.commitEdit();
    TestBed.tick();
    await pending;
    expect(store.history()).toHaveLength(4);
    expect(store.selectedLayer()).toMatchObject({ src: 'new', rotate: 100 });
    store.undo();
    expect(store.selectedLayer()).toMatchObject({ rotate: 100 });
    store.undo();
    expect(store.selectedLayer()).toMatchObject({ rotate: 0 });
  });
  it('reuses the file path, checks the latest lock setting and releases requests on destroy', async () => {
    const { store, source, id, queue, loader } = setup();
    const file = new File(['data'], 'picture.png', { type: 'image/png' });
    const pending = source.file(id, file);
    expect(loader.fromFile).toHaveBeenCalled();
    store.updateImage(id, { keepAspectRatio: false });
    queue[0].resolve(image('data:image/png;base64,abc'));
    await pending;
    expect(store.selectedLayer()).toMatchObject({ height: 120, src: 'data:image/png;base64,abc' });
    const old = store.template();
    const next = source.file(id, file);
    source.ngOnDestroy();
    queue[1].resolve(image('late'));
    await next;
    expect(store.template()).toBe(old);
  });
  it('reports an unavailable displayed source only for the current image', () => {
    const { store, source, id } = setup();
    const current = store.selectedLayer();
    expect(current?.type).toBe('image');
    const src = current!.type === 'image' ? current!.src : '';
    source.reportDisplayError(id, 'old-source');
    expect(source.status(id).error).toBe('');
    source.reportDisplayError(id, src);
    expect(source.status(id).error).toContain('unavailable');
    store.newBlank();
    TestBed.tick();
    source.reportDisplayError(id, src);
    expect(source.status(id).error).toBe('');
  });
});
