import {
  addLayer,
  moveLayer,
  placeLayer,
  removeLayer,
  resizeImage,
  updateImage,
  updateText,
} from './layer-operations';
import {
  createEmptyTemplate,
  createImageLayer,
  createTextLayer,
  ImageLayer,
  TextPatch,
} from './template-state';

function example() {
  return ['A', 'B', 'C'].reduce(
    (state, id) => addLayer(state, createImageLayer(id)),
    createEmptyTemplate(),
  );
}

describe('Document operations', () => {
  it('places layers by the visible panel order without changing layer objects', () => {
    const state = example(); // Panel shows C, B, A.
    const moved = placeLayer(state, 'A', 'C', 'before');
    expect(moved.components.map((layer) => layer.id)).toEqual(['B', 'C', 'A']);
    expect(moved.components[2]).toBe(state.components[0]);
    expect(placeLayer(moved, 'A', 'C', 'before')).toBe(moved);
    expect(placeLayer(state, 'A', 'missing', 'after')).toBe(state);
    expect(placeLayer(state, 'A', 'A', 'before')).toBe(state);
  });
  it('adds independent layers, preserves inputs and rejects duplicate ids', () => {
    const empty = createEmptyTemplate();
    const first = addLayer(empty, createImageLayer('A'));
    const second = addLayer(first, createImageLayer('B'));
    expect(empty.components).toEqual([]);
    expect(first.components).toHaveLength(1);
    expect(second.components).toHaveLength(2);
    expect(second.components[0]).toBe(first.components[0]);
    expect(addLayer(second, createTextLayer('A'))).toBe(second);
    expect(JSON.parse(JSON.stringify(second))).toEqual(second);
  });

  it('moves B above C without mutating A B C and respects list boundaries', () => {
    const state = example();
    const moved = moveLayer(state, 'B', 'up');
    expect(moved.components.map((layer) => layer.id)).toEqual(['A', 'C', 'B']);
    expect([...moved.components].reverse().map((layer) => layer.id)).toEqual(['B', 'C', 'A']);
    expect(state.components.map((layer) => layer.id)).toEqual(['A', 'B', 'C']);
    expect(moveLayer(moved, 'B', 'up')).toBe(moved);
    expect(moveLayer(state, 'A', 'down')).toBe(state);
    expect(moveLayer(state, 'missing', 'up')).toBe(state);
    expect(moveLayer(moved, 'B', 'down')).toEqual(state);
  });

  it('removes only the requested id and ignores missing ids', () => {
    const state = example();
    expect(removeLayer(state, 'B').components.map((layer) => layer.id)).toEqual(['A', 'C']);
    expect(removeLayer(state, 'missing')).toBe(state);
  });

  it('updates the requested type and preserves exact values and empty text', () => {
    const state = addLayer(example(), createTextLayer('text'));
    const changed = updateText(state, 'text', { text: '', x: -20, y: 590, fontSize: 120 });
    expect(changed.components[3]).toMatchObject({ text: '', x: -20, y: 590, fontSize: 120 });
    expect(changed.components[0]).toBe(state.components[0]);
    expect(updateText(state, 'A', { text: 'wrong type' })).toBe(state);
    expect(updateImage(state, 'text', { opacity: 0 })).toBe(state);
    expect(updateText(state, 'text', { id: 'changed' } as TextPatch)).toBe(state);
    expect(updateText(state, 'text', { height: 0 } as TextPatch)).toBe(state);
    expect(updateText(state, 'text', { text: 'New text' })).toBe(state);
  });

  it.each([0, -1, NaN, Infinity])('rejects invalid dimension %s', (value) => {
    const state = example();
    expect(resizeImage(state, 'A', 'width', value)).toBe(state);
  });

  it('scales both dimensions atomically and allows independent resizing when unlocked', () => {
    const state = example();
    const narrower = resizeImage(state, 'A', 'width', 80);
    expect(narrower.components[0]).toMatchObject({ width: 80, height: 60 });
    const taller = resizeImage(narrower, 'A', 'height', 90);
    expect(taller.components[0]).toMatchObject({ width: 120, height: 90 });
    const unlocked = updateImage(taller, 'A', { keepAspectRatio: false });
    expect(resizeImage(unlocked, 'A', 'width', 1).components[0]).toMatchObject({
      width: 1,
      height: 90,
    });
    expect(state.components[0]).toMatchObject({ width: 160, height: 120 });
  });

  it('preserves ratio through repeated edits and enforces both minimum dimensions', () => {
    let state = example();
    for (let i = 1; i < 200; i++)
      state = resizeImage(state, 'A', i % 2 ? 'height' : 'width', i * 1.31);
    const image = state.components[0] as ImageLayer;
    expect(image.width / image.height).toBeCloseTo(4 / 3, 12);
    const minimum = resizeImage(state, 'A', 'width', 1).components[0] as ImageLayer;
    expect(minimum.width).toBeGreaterThanOrEqual(1);
    expect(minimum.height).toBeGreaterThanOrEqual(1);
    expect(minimum.width / minimum.height).toBeCloseTo(4 / 3, 12);
  });

  it('validates numeric limits and keeps no-op edits stable', () => {
    const state = addLayer(example(), createTextLayer('text'));
    for (const rotate of [-360, 360])
      expect(updateImage(state, 'A', { rotate }).components[0]).toMatchObject({ rotate });
    for (const opacity of [0, 1])
      expect(updateImage(state, 'A', { opacity }).components[0]).toMatchObject({ opacity });
    for (const rotate of [-361, 361, NaN]) expect(updateImage(state, 'A', { rotate })).toBe(state);
    expect(
      updateImage(state, 'A', { animation: { type: 'fade-in', duration: -1, delay: 0 } }),
    ).toBe(state);
    for (const fontSize of [7, 121, Infinity])
      expect(updateText(state, 'text', { fontSize })).toBe(state);
    expect(updateText(state, 'text', { fontSize: 8 }).components[3]).toMatchObject({ fontSize: 8 });
    expect(updateText(state, 'text', { color: 'red' })).toBe(state);
    expect(updateImage(state, 'A', { opacity: 1 })).toBe(state);
  });
});
