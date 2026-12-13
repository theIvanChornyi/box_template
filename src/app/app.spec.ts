import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { App } from './app';
import { Editor } from './editor/editor';
import { EditorStore } from './editor/editor-store';

describe('Editor interactions', () => {
  beforeEach(() => {
    // Layout is verified in Chrome. jsdom has no ResizeObserver implementation.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  async function setup(blank = true) {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const screen = fixture.nativeElement as HTMLElement;
    const store = fixture.debugElement.query(By.directive(Editor)).injector.get(EditorStore);
    if (!blank) {
      store.initializeExample();
      await fixture.whenStable();
    }
    return { fixture, screen, store };
  }
  function click(screen: HTMLElement, text: string) {
    const button = [...screen.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === text,
    );
    expect(button).toBeTruthy();
    button!.click();
  }
  it('starts with an empty canvas, no changes and available add actions', async () => {
    const { screen, store } = await setup();
    expect(screen.querySelector('[aria-label="Layers"]')).toBeTruthy();
    expect(screen.querySelector('[aria-label="History"]')).toBeTruthy();
    const template = screen.querySelector<HTMLElement>('.template');
    expect(template?.style.width).toBe('300px');
    expect(template?.style.height).toBe('600px');
    expect(template?.children.length).toBe(0);
    expect(store.history()).toHaveLength(1);
    expect(screen.querySelectorAll('.history-entry')).toHaveLength(0);
    expect(screen.textContent).toContain('No changes yet');
    expect(screen.querySelector<HTMLButtonElement>('[aria-label="Undo"]')?.disabled).toBe(true);
    expect(screen.textContent).not.toContain('Saved locally');
  });
  it('opens the JSON picker from a standard toolbar button', async () => {
    const { screen } = await setup();
    const input = screen.querySelector<HTMLInputElement>('input[aria-label="Import JSON file"]')!;
    const open = vi.spyOn(input, 'click').mockImplementation(() => {});
    click(screen, 'Import JSON');
    expect(open).toHaveBeenCalledOnce();
  });
  it('focuses the matching Properties field after adding text or an image', async () => {
    const { fixture, screen, store } = await setup();
    const addText = [...screen.querySelectorAll<HTMLButtonElement>('button')].find(
      (button) => button.textContent?.trim() === 'Add text',
    )!;
    addText.focus();
    addText.click();
    await fixture.whenStable();
    expect(store.selectedLayer()?.type).toBe('text');
    const textField = screen.querySelector<HTMLTextAreaElement>('textarea[aria-label="Text"]')!;
    expect(document.activeElement).toBe(textField);
    expect(textField.value).toBe('New text');
    expect(textField.selectionStart).toBe(0);
    expect(textField.selectionEnd).toBe(textField.value.length);
    expect(store.history().at(-1)?.label).toBe('Add text');

    const addImage = [...screen.querySelectorAll<HTMLButtonElement>('button')].find(
      (button) => button.textContent?.trim() === 'Add image',
    )!;
    addImage.focus();
    addImage.click();
    await fixture.whenStable();
    expect(store.selectedLayer()?.type).toBe('image');
    expect(document.activeElement).toBe(screen.querySelector('input[aria-label="Image URL"]'));
    expect(store.history().at(-1)?.label).toBe('Add image');
  });
  it('adds native layers, selects them, reorders without recreating their DOM and deletes via a row', async () => {
    const { fixture, screen, store } = await setup();
    click(screen, 'Add image');
    await fixture.whenStable();
    const imageId = store.selectedId()!;
    const image = screen.querySelector('.template img');
    click(screen, 'Add text');
    await fixture.whenStable();
    const textId = store.selectedId();
    expect(screen.querySelectorAll('.template .layer')).toHaveLength(2);
    const up = [...screen.querySelectorAll<HTMLButtonElement>('.row-actions button')].find(
      (button) => button.getAttribute('aria-label')?.startsWith('Move up Image'),
    )!;
    up.click();
    await fixture.whenStable();
    expect(store.template().components.at(-1)?.id).toBe(imageId);
    expect(screen.querySelector('.template img')).toBe(image);
    expect(store.selectedId()).toBe(textId);
    const remove = [...screen.querySelectorAll<HTMLButtonElement>('.row-actions button')].find(
      (button) => button.getAttribute('aria-label')?.startsWith('Delete Image'),
    )!;
    remove.click();
    await fixture.whenStable();
    expect(store.selectedId()).toBe(textId);
    expect(screen.querySelectorAll('.template .layer')).toHaveLength(1);
    const text = screen.querySelector<HTMLElement>('.template .text-layer')!;
    text.click();
    expect(store.selectedId()).toBe(textId);
    screen.querySelector<HTMLElement>('.template')!.click();
    await fixture.whenStable();
    expect(store.selectedId()).toBeNull();
    expect(screen.querySelector('.selection-frame')).toBeNull();
  });
  it('keeps selection when clicking outside the banner', async () => {
    const { fixture, screen, store } = await setup();
    click(screen, 'Add text');
    await fixture.whenStable();
    const id = store.selectedId()!;
    screen.querySelector<HTMLTextAreaElement>('textarea[aria-label="Text"]')!.click();
    expect(store.selectedId()).toBe(id);
    screen.querySelector<HTMLElement>('.stage')!.click();
    expect(store.selectedId()).toBe(id);
    document.body.click();
    expect(store.selectedId()).toBe(id);
    expect(store.history().at(-1)?.label).toBe('Add text');
  });

  it('uses Escape to cancel a drag before clearing selection', async () => {
    const { fixture, screen, store } = await setup();
    click(screen, 'Add text');
    await fixture.whenStable();
    const id = store.selectedId()!;
    const before = store.selectedLayer()!;
    const count = store.history().length;
    const layer = screen.querySelector<HTMLElement>(`[data-layer-id="${id}"]`)!;
    layer.setPointerCapture = vi.fn();
    layer.hasPointerCapture = vi.fn(() => false);
    layer.dispatchEvent(new MouseEvent('pointerdown', { button: 0, bubbles: true }));
    screen
      .querySelector<HTMLElement>('.stage-paper')!
      .dispatchEvent(new MouseEvent('pointermove', { clientX: 10, bubbles: true }));
    expect(store.selectedLayer()?.x).toBe(before.x + 10);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(store.selectedId()).toBe(id);
    expect(store.selectedLayer()?.x).toBe(before.x);
    expect(store.history()).toHaveLength(count);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(store.selectedId()).toBeNull();
    expect(store.history()).toHaveLength(count);
    store.select(id);
    await fixture.whenStable();
    screen
      .querySelector<HTMLTextAreaElement>('textarea[aria-label="Text"]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(store.selectedId()).toBeNull();
  });
  it('reorders Layers by dragging a handle and preserves selection and undo', async () => {
    const { fixture, screen, store } = await setup();
    click(screen, 'Add image');
    const imageId = store.selectedId()!;
    click(screen, 'Add text');
    await fixture.whenStable();
    const textId = store.selectedId();
    const rows = screen.querySelectorAll<HTMLElement>('.layer-row');
    const handle = rows[0].querySelector<HTMLElement>('.layer-drag-handle')!;
    const start = new Event('dragstart', { bubbles: true });
    Object.defineProperty(start, 'dataTransfer', {
      value: { effectAllowed: '', setData: vi.fn() },
    });
    handle.dispatchEvent(start);
    const over = new Event('dragover', { bubbles: true, cancelable: true });
    Object.defineProperty(over, 'clientY', { value: 1 });
    rows[1].dispatchEvent(over);
    expect(over.defaultPrevented).toBe(true);
    rows[1].dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    expect(store.layers().map((layer) => layer.id)).toEqual([imageId, textId]);
    expect(store.selectedId()).toBe(textId);
    expect(screen.querySelectorAll('.layer-drag-handle')).toHaveLength(2);
    store.undo();
    expect(store.layers().map((layer) => layer.id)).toEqual([textId, imageId]);
  });
  it('hides and restores image and text layers while keeping them in Layers and History', async () => {
    const { fixture, screen, store } = await setup();
    click(screen, 'Add image');
    const imageId = store.selectedId()!;
    click(screen, 'Add text');
    const textId = store.selectedId()!;
    await fixture.whenStable();
    const hideText = [...screen.querySelectorAll<HTMLButtonElement>('.visibility-button')].find(
      (button) => button.getAttribute('aria-label') === 'Hide New text',
    )!;
    hideText.click();
    await fixture.whenStable();
    expect(store.selectedId()).toBe(textId);
    expect(store.selectedLayer()?.visible).toBe(false);
    expect(screen.querySelector(`[data-layer-id="${textId}"]`)).toBeNull();
    expect(screen.querySelector('.selection-frame')).toBeNull();
    expect(screen.querySelectorAll('.layer-row')).toHaveLength(2);
    expect(screen.querySelector(`[data-layer-id="${imageId}"]`)).toBeTruthy();
    expect(store.history().at(-1)?.label).toBe('Toggle layer visibility');
    store.undo();
    await fixture.whenStable();
    expect(screen.querySelector(`[data-layer-id="${textId}"]`)).toBeTruthy();
    store.redo();
    await fixture.whenStable();
    const showText = screen.querySelector<HTMLButtonElement>('[aria-label="Show New text"]')!;
    showText.click();
    await fixture.whenStable();
    expect(screen.querySelector(`[data-layer-id="${textId}"]`)).toBeTruthy();
    const hideImage = [...screen.querySelectorAll<HTMLButtonElement>('.visibility-button')].find(
      (button) => button.getAttribute('aria-label')?.startsWith('Hide Image'),
    )!;
    hideImage.click();
    await fixture.whenStable();
    expect(screen.querySelector(`[data-layer-id="${imageId}"]`)).toBeNull();
  });
  it('handles Delete and undo shortcuts only outside editable fields and IME input', async () => {
    const { fixture, screen, store } = await setup();
    click(screen, 'Add text');
    await fixture.whenStable();
    const input = document.createElement('textarea');
    screen.append(input);
    for (const event of [
      new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }),
      new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }),
    ])
      input.dispatchEvent(event);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', isComposing: true }));
    expect(store.template().components).toHaveLength(1);
    input.remove();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' }));
    expect(store.template().components).toHaveLength(0);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }));
    expect(store.template().components).toHaveLength(1);
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'z', metaKey: true, shiftKey: true }),
    );
    expect(store.template().components).toHaveLength(0);
  });
  it('moves selected text and images one pixel with arrow keys and groups a held key', async () => {
    const { store, screen } = await setup();
    click(screen, 'Add text');
    const textId = store.selectedId()!;
    const before = store.selectedLayer()!;
    const count = store.history().length;
    const left = new KeyboardEvent('keydown', {
      key: 'ArrowLeft',
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(left);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', repeat: true }));
    expect(left.defaultPrevented).toBe(true);
    expect(store.selectedLayer()?.x).toBe(before.x - 2);
    expect(store.history()).toHaveLength(count);
    document.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowLeft' }));
    expect(store.history()).toHaveLength(count + 1);
    store.undo();
    expect(store.selectedLayer()?.x).toBe(before.x);

    click(screen, 'Add image');
    const imageId = store.selectedId()!;
    const imageBefore = store.selectedLayer()!;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    document.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowDown' }));
    expect(store.selectedLayer()?.y).toBe(imageBefore.y + 1);
    expect(store.selectedId()).toBe(imageId);
    store.select(textId);
    expect(store.selectedLayer()?.x).toBe(before.x);
  });

  it('leaves native arrow handling in editable fields and does nothing without selection', async () => {
    const { fixture, store, screen } = await setup();
    const emptyArrow = new KeyboardEvent('keydown', {
      key: 'ArrowRight',
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(emptyArrow);
    expect(emptyArrow.defaultPrevented).toBe(false);
    click(screen, 'Add text');
    await fixture.whenStable();
    const before = store.selectedLayer()!;
    const field = screen.querySelector<HTMLTextAreaElement>('textarea')!;
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(store.selectedLayer()?.x).toBe(before.x);
    const panel = screen.querySelector<HTMLElement>('[aria-label="Layers content"]')!;
    const scrollArrow = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      bubbles: true,
      cancelable: true,
    });
    panel.dispatchEvent(scrollArrow);
    expect(scrollArrow.defaultPrevented).toBe(false);
    expect(store.selectedLayer()?.y).toBe(before.y);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true }));
    expect(store.selectedLayer()?.x).toBe(before.x);
  });
  it('restores states by clicking history and keeps future actions until a new change', async () => {
    const { fixture, screen, store } = await setup();
    click(screen, 'Add image');
    click(screen, 'Add text');
    await fixture.whenStable();
    screen.querySelectorAll<HTMLButtonElement>('.history-entry')[1].click();
    await fixture.whenStable();
    expect(store.template().components).toHaveLength(1);
    expect(screen.querySelectorAll('.history-entry')).toHaveLength(3);
    expect(screen.querySelectorAll('.future')).toHaveLength(1);
    expect(store.canRedo()).toBe(true);
    click(screen, 'Add image');
    await fixture.whenStable();
    expect(store.canRedo()).toBe(false);
    expect(store.template().components.every((layer) => layer.type === 'image')).toBe(true);
  });
  it('commits an active text field and releases its focus when selecting the canvas', async () => {
    const { fixture, screen, store } = await setup(false);
    const field = screen.querySelector<HTMLTextAreaElement>('textarea')!;
    field.focus();
    field.value = 'Updated title';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    const layer = screen.querySelector<HTMLElement>('[data-layer-id="example-title"]')!;
    layer.setPointerCapture = vi.fn();
    layer.hasPointerCapture = vi.fn(() => false);
    layer.dispatchEvent(new MouseEvent('pointerdown', { button: 0, bubbles: true }));
    layer.dispatchEvent(new MouseEvent('pointerup', { button: 0, bubbles: true }));
    await fixture.whenStable();
    expect(document.activeElement).not.toBe(field);
    expect(store.history()).toHaveLength(2);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' }));
    expect(store.template().components.some((item) => item.id === 'example-title')).toBe(false);
  });
});
