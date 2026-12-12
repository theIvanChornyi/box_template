import { TestBed } from '@angular/core/testing';
import { EditorStore } from './editor-store';

describe('EditorStore', () => {
  it('selects each new layer and keeps selection separate from serializable state', () => {
    const store = TestBed.runInInjectionContext(() => new EditorStore());
    store.add('image');
    const first = store.selectedId()!;
    store.add('text');
    const second = store.selectedId()!;
    expect(second).not.toBe(first);
    expect(store.layers().map((layer) => layer.id)).toEqual([second, first]);
    expect(store.selectedLayer()?.type).toBe('text');
    expect(store.canMoveUp()).toBe(false);
    expect(store.canMoveDown()).toBe(true);
    const document = store.template();
    store.select(first);
    expect(store.template()).toBe(document);
    store.select('missing');
    expect(store.selectedId()).toBe(first);
    expect(store.canMoveUp()).toBe(true);
    store.remove(second);
    expect(store.selectedId()).toBe(first);
    store.remove(first);
    expect(store.selectedId()).toBeNull();
    expect(store.selectedLayer()).toBeNull();
    expect(store.canMoveUp()).toBe(false);
    expect(store.canMoveDown()).toBe(false);
    expect(JSON.stringify(store.template())).not.toContain('selectedId');
  });
});
