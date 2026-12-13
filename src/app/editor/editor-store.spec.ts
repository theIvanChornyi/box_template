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

describe('Editor history', () => {
  function setup() {
    const store = new EditorStore();
    store.add('image');
    const imageId = store.selectedId()!;
    store.add('text');
    return { store, imageId, textId: store.selectedId()! };
  }

  it('records one reorder action and restores the layer order with undo and redo', () => {
    const { store, imageId, textId } = setup();
    const before = store.template();
    const count = store.history().length;
    store.place(imageId, textId, 'before');
    expect(store.layers().map((layer) => layer.id)).toEqual([imageId, textId]);
    expect(store.history()).toHaveLength(count + 1);
    expect(store.history().at(-1)?.label).toBe('Reorder layers');
    store.undo();
    expect(store.template()).toBe(before);
    store.redo();
    expect(store.layers().map((layer) => layer.id)).toEqual([imageId, textId]);
  });

  it('restores deleted ids, content and layer order, keeping redo after selection', () => {
    const { store, imageId, textId } = setup();
    store.updateImage(imageId, { x: -20 });
    const before = store.template();
    store.remove(imageId);
    store.undo();
    expect(store.template()).toBe(before);
    store.select(imageId);
    expect(store.canRedo()).toBe(true);
    store.redo();
    expect(store.selectedId()).toBeNull();
    expect(store.layers().map((layer) => layer.id)).toEqual([textId]);
    store.undo();
    store.updateText(textId, { color: '#123456' });
    expect(store.canRedo()).toBe(false);
    expect(store.history().at(-1)?.label).toBe('Edit text');
  });

  it('groups repeated changes and keeps live geometry in sync', () => {
    const { store, imageId } = setup();
    const before = store.template();
    const count = store.history().length;
    store.beginEdit('Resize image');
    for (let width = 80; width < 100; width++) store.resizeImage(imageId, 'width', width);
    const resized = store.template().components[0];
    expect(resized.width).toBeCloseTo(99, 10);
    expect(resized.type === 'image' && resized.height).toBeCloseTo(74.25, 10);
    expect(store.history()).toHaveLength(count);
    store.commitEdit();
    store.commitEdit();
    const after = store.template();
    expect(store.history()).toHaveLength(count + 1);
    store.undo();
    expect(store.template()).toBe(before);
    store.redo();
    expect(store.template()).toBe(after);
  });

  it('preserves the redo branch for cancelled, empty, invalid and reverted edits', () => {
    const { store, imageId } = setup();
    store.updateImage(imageId, { x: 70 });
    store.undo();
    const entries = store.history();
    const position = store.historyPosition();
    store.beginEdit('Move image');
    store.updateImage(imageId, { x: 40 });
    store.cancelEdit();
    store.beginEdit('Empty');
    store.commitEdit();
    store.beginEdit('Invalid');
    store.updateImage(imageId, { opacity: -1 });
    store.commitEdit();
    store.beginEdit('Reverted');
    store.updateImage(imageId, { x: 40 });
    store.updateImage(imageId, { x: 20 });
    store.commitEdit();
    expect(store.history()).toBe(entries);
    expect(store.historyPosition()).toBe(position);
    expect(store.canRedo()).toBe(true);
    store.redo();
    expect(store.template().components[0]).toMatchObject({ x: 70 });
  });

  it('undoes active edits with one command and finalizes before a separate action', () => {
    const { store, textId } = setup();
    store.beginEdit('Edit title');
    store.updateText(textId, { text: 'Hello' });
    store.updateText(textId, { text: 'Hello world' });
    store.undo();
    expect(store.selectedLayer()).toMatchObject({ text: 'New text' });
    store.redo();
    expect(store.selectedLayer()).toMatchObject({ text: 'Hello world' });
    store.beginEdit('Edit title');
    store.updateText(textId, { text: 'New title' });
    store.add('image');
    store.undo();
    expect(store.template().components[1]).toMatchObject({ text: 'New title' });
    store.undo();
    expect(store.template().components[1]).toMatchObject({ text: 'Hello world' });
  });

  it('navigates by stable entry ids without recording or resurrecting selection', () => {
    const { store, imageId } = setup();
    const entries = store.history();
    store.jumpTo(entries[0].id);
    expect(store.template().components).toEqual([]);
    expect(store.selectedLayer()).toBeNull();
    expect(store.canUndo()).toBe(false);
    store.jumpTo(entries[1].id);
    expect(store.template().components[0].id).toBe(imageId);
    store.jumpTo(entries[2].id);
    expect(store.history()).toBe(entries);
    store.jumpTo(-100);
    expect(store.historyPosition()).toBe(2);
    expect(store.canRedo()).toBe(false);
  });
});

describe('Example document', () => {
  it('clears the document and all history when starting a new blank project', () => {
    const store = new EditorStore();
    store.initializeExample();
    expect(store.history().map((entry) => entry.label)).toEqual(['Open example']);
    expect(store.template().components).toHaveLength(4);
    expect(store.selectedLayer()).toMatchObject({ id: 'example-title', text: 'Amalfi' });
    store.updateText('example-title', { text: 'A different coast' });
    store.newBlank();
    expect(store.selectedId()).toBeNull();
    const entries = store.history();
    expect(entries).toHaveLength(1);
    expect(entries[0].template.components).toHaveLength(0);
    store.newBlank();
    expect(store.history()).toBe(entries);
    store.undo();
    expect(store.template().components).toHaveLength(0);
    store.redo();
    expect(store.template().components).toEqual([]);
    expect(store.canUndo()).toBe(false);
    expect(store.canRedo()).toBe(false);
  });
});

describe('History retention', () => {
  it('keeps undo, redo and branch replacement valid after pruning old entries', () => {
    const store = new EditorStore();
    store.add('image');
    const id = store.selectedId()!;
    for (let x = 21; x <= 240; x++) store.updateImage(id, { x });
    expect(store.history()).toHaveLength(200);
    expect(new Set(store.history().map((entry) => entry.id)).size).toBe(200);
    store.beginEdit('Move image');
    store.updateImage(id, { y: 99 });
    const recovered = new EditorStore();
    recovered.restore(store.recoverySnapshot());
    expect(recovered.history()).toHaveLength(200);
    expect(recovered.template().components[0].y).toBe(99);
    recovered.undo();
    expect(recovered.template().components[0].y).toBe(20);
    store.cancelEdit();
    store.jumpTo(store.history()[0].id);
    expect(store.canUndo()).toBe(false);
    expect(store.canRedo()).toBe(true);
    store.redo();
    store.updateImage(id, { y: 77 });
    expect(store.canRedo()).toBe(false);
    store.undo();
    expect(store.template().components[0].y).toBe(20);
  });
});
