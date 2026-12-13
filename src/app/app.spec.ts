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
    if (blank) {
      store.newBlank();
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
  it('starts with both document panels, a selected example title and available add actions', async () => {
    const { screen } = await setup(false);
    expect(screen.querySelector('[aria-label="Layers"]')).toBeTruthy();
    expect(screen.querySelector('[aria-label="History"]')).toBeTruthy();
    const template = screen.querySelector<HTMLElement>('.template');
    expect(template?.style.width).toBe('300px');
    expect(template?.style.height).toBe('600px');
    expect(template?.children.length).toBe(4);
    expect(screen.querySelector<HTMLTextAreaElement>('textarea')?.value).toBe('Amalfi');
    expect(screen.querySelector<HTMLSelectElement>('select')?.value).toBe('Georgia');
    expect(screen.querySelector<HTMLButtonElement>('[aria-label="Undo"]')?.disabled).toBe(true);
    expect(screen.textContent).not.toContain('Saved locally');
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
  it('restores states by clicking history and keeps future actions until a new change', async () => {
    const { fixture, screen, store } = await setup();
    click(screen, 'Add image');
    click(screen, 'Add text');
    await fixture.whenStable();
    screen.querySelectorAll<HTMLButtonElement>('.history-entry')[2].click();
    await fixture.whenStable();
    expect(store.template().components).toHaveLength(1);
    expect(screen.querySelectorAll('.history-entry')).toHaveLength(4);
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
