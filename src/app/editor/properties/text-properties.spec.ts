import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { App } from '../../app';
import { Editor } from '../editor';
import { EditorStore } from '../editor-store';

beforeEach(() =>
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  ),
);
afterEach(() => vi.unstubAllGlobals());

async function setup() {
  const fixture = TestBed.createComponent(App);
  await fixture.whenStable();
  const screen = fixture.nativeElement as HTMLElement;
  const store = fixture.debugElement.query(By.directive(Editor)).injector.get(EditorStore);
  store.initializeExample();
  await fixture.whenStable();
  const field = (label: string) =>
    screen.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[aria-label="${label}"]`)!;
  const input = async (label: string, value: string) => {
    const node = field(label);
    node.value = value;
    node.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
  };
  const focus = (label: string) => field(label).dispatchEvent(new FocusEvent('focus'));
  const blur = async (label: string) => {
    field(label).dispatchEvent(new FocusEvent('blur'));
    await fixture.whenStable();
  };
  return { fixture, screen, store, field, input, focus, blur };
}

describe('Text property editing', () => {
  it('updates literal multi-line text live and records one completed field edit', async () => {
    const { fixture, screen, store, input, focus, blur } = await setup();
    focus('Text');
    await input('Text', 'Hello');
    await input('Text', '<b>Hello</b>\n  coast');
    expect(store.history()).toHaveLength(1);
    const rendered = screen.querySelector('[data-layer-id="example-title"]')!;
    expect(rendered.textContent).toBe('<b>Hello</b>\n  coast');
    expect(rendered.querySelector('b')).toBeNull();
    await blur('Text');
    expect(store.history()).toHaveLength(2);
    store.undo();
    await fixture.whenStable();
    expect(store.selectedLayer()).toMatchObject({ text: 'Amalfi' });
    store.redo();
    await fixture.whenStable();
    expect(store.selectedLayer()).toMatchObject({ text: '<b>Hello</b>\n  coast' });
  });

  it('rejects invalid numbers, keeps local drafts and restores accepted values on blur', async () => {
    const { store, field, input, focus, blur } = await setup();
    focus('Font size');
    await input('Font size', '120');
    await input('Font size', '121');
    expect(field('Font size').value).toBe('121');
    expect(field('Font size').getAttribute('aria-invalid')).toBe('true');
    expect(store.selectedLayer()).toMatchObject({ fontSize: 120 });
    await input('Font size', '');
    expect(store.selectedLayer()).toMatchObject({ fontSize: 120 });
    await blur('Font size');
    expect(field('Font size').value).toBe('120');
    focus('X');
    await input('X', '-');
    expect(store.selectedLayer()).toMatchObject({ x: 24 });
    await input('X', '-20');
    await blur('X');
    expect(store.selectedLayer()).toMatchObject({ x: -20 });
    focus('Width');
    await input('Width', '0');
    await blur('Width');
    expect(field('Width').value).toBe('252');
  });

  it('clears an invalid draft when switching to another text layer', async () => {
    const { fixture, store, field, input, focus } = await setup();
    focus('Font size');
    await input('Font size', '121');
    store.select('example-subtitle');
    await fixture.whenStable();
    expect(field('Font size').value).toBe('22');
    expect(field('Font size').hasAttribute('aria-invalid')).toBe(false);
    expect(store.template().components[1]).toMatchObject({ fontSize: 52 });
    expect(store.history()).toHaveLength(1);
  });

  it('combines font styles, changes decoration independently and preserves empty text', async () => {
    const { fixture, screen, store, field, input, focus, blur } = await setup();
    const click = async (name: string) => {
      screen.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!.click();
      await fixture.whenStable();
    };
    await click('Italic');
    await click('Underline');
    await click('Strikethrough');
    await click('center align');
    expect(store.selectedLayer()).toMatchObject({
      fontWeight: 'bold',
      fontStyle: 'italic',
      textDecoration: 'line-through',
      textAlign: 'center',
    });
    const fonts = field('Font family') as unknown as HTMLSelectElement;
    fonts.value = 'Verdana';
    fonts.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(store.selectedLayer()).toMatchObject({ fontFamily: 'Verdana' });
    focus('Text');
    await input('Text', '');
    await blur('Text');
    expect(store.selectedLayer()).toMatchObject({ text: '' });
    expect(screen.querySelector('[data-layer-id="example-title"]')).toBeTruthy();
  });
});
