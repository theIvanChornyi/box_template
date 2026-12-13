import { loadExample } from '../testing/example-template';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { App } from '../../app';
import { Editor } from '../editor';
import { EditorStore } from '../editor-store';
import { IMAGE_LOADER, DecodedImage } from '../images/image-loader';

async function setup() {
  const fixture = TestBed.createComponent(App);
  await fixture.whenStable();
  const store = fixture.debugElement.query(By.directive(Editor)).injector.get(EditorStore);
  loadExample(store);
  store.select('example-coast');
  await fixture.whenStable();
  const screen = fixture.nativeElement as HTMLElement;
  const field = (name: string) => screen.querySelector<HTMLInputElement>(`[aria-label="${name}"]`)!;
  const input = async (name: string, value: string) => {
    const node = field(name);
    node.dispatchEvent(new FocusEvent('focus'));
    node.value = value;
    node.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    node.dispatchEvent(new FocusEvent('blur'));
    await fixture.whenStable();
  };
  return { fixture, store, screen, field, input };
}
describe('Image properties', () => {
  it('keeps a newer URL draft while a previous image finishes loading', async () => {
    let complete!: (image: DecodedImage) => void;
    const loading = new Promise<DecodedImage>((resolve) => {
      complete = resolve;
    });
    TestBed.configureTestingModule({
      providers: [{ provide: IMAGE_LOADER, useValue: { fromUrl: () => loading } }],
    });
    const { fixture, store, field } = await setup();
    const url = field('Image URL');
    const first = 'https://example.test/first.png';
    const next = 'https://example.test/next.png';
    url.value = first;
    url.dispatchEvent(new Event('input'));
    url.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await fixture.whenStable();
    url.value = next;
    url.dispatchEvent(new Event('input'));
    complete({ src: first, width: 100, height: 100 });
    await fixture.whenStable();
    await vi.waitFor(() => expect(store.selectedLayer()).toMatchObject({ src: first }));
    await fixture.whenStable();
    expect(url.value).toBe(next);
  });

  it('steps whole values and records one change per arrow click', async () => {
    const { fixture, store, screen, field, input } = await setup();
    const count = store.history().length;
    screen.querySelector<HTMLButtonElement>('[aria-label="Increase Width"]')!.click();
    await fixture.whenStable();
    expect(field('Width').value).toBe('301');
    expect(store.history()).toHaveLength(count + 1);
    await input('Rotate', '12.5');
    expect(field('Rotate').value).toBe('0');
    expect(store.history()).toHaveLength(count + 1);
  });
  it('restores both linked dimensions without rounding on invalid input', async () => {
    const { fixture, store, field } = await setup();
    store.resizeImage('example-coast', 'width', 151);
    await fixture.whenStable();
    const before = store.template();
    const history = store.history();
    const height = field('Height');
    height.dispatchEvent(new FocusEvent('focus'));
    for (const value of ['1', '1.5']) {
      height.value = value;
      height.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    }
    height.dispatchEvent(new FocusEvent('blur'));
    await fixture.whenStable();
    expect(store.template()).toBe(before);
    expect(store.history()).toBe(history);
  });

  it('synchronizes linked sizes, validates rotation and keeps a frame at zero opacity', async () => {
    const { fixture, store, screen, field, input } = await setup();
    await input('Width', '150');
    expect(store.selectedLayer()).toMatchObject({ width: 150, height: 192 });
    expect(Number(field('Height').value)).toBe(192);
    const check = screen.querySelector<HTMLInputElement>('[type="checkbox"]')!;
    check.checked = false;
    check.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    await input('Height', '1');
    expect(store.selectedLayer()).toMatchObject({ width: 150, height: 1 });
    await input('Rotate', '361');
    expect(field('Rotate').value).toBe('0');
    await input('Rotate', '-360');
    expect(store.selectedLayer()).toMatchObject({ rotate: -360 });
    const opacity = field('Opacity');
    opacity.dispatchEvent(new FocusEvent('focus'));
    opacity.value = '0';
    opacity.dispatchEvent(new Event('input'));
    opacity.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(store.selectedLayer()).toMatchObject({ opacity: 0 });
    expect(screen.querySelector('.selection-frame')).toBeTruthy();
    expect(screen.querySelector<HTMLImageElement>('.template img')?.style.opacity).toBe('0');
  });
  it('groups each slider gesture even when focus remains on the slider', async () => {
    const { fixture, store, field } = await setup();
    const opacity = field('Opacity');
    const initial = store.history().length;
    opacity.dispatchEvent(new FocusEvent('focus'));
    for (const value of ['60', '40', '20']) {
      opacity.value = value;
      opacity.dispatchEvent(new Event('input'));
    }
    opacity.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(store.history()).toHaveLength(initial + 1);
    for (const value of ['50', '75']) {
      opacity.value = value;
      opacity.dispatchEvent(new Event('input'));
    }
    opacity.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(store.history()).toHaveLength(initial + 2);
    store.undo();
    expect(store.selectedLayer()).toMatchObject({ opacity: 0.2 });
    store.undo();
    expect(store.selectedLayer()).toMatchObject({ opacity: 1 });
  });
  it('does not record a slider gesture that returns to its starting value', async () => {
    const { fixture, store, field } = await setup();
    store.updateImage('example-coast', { rotate: 10 });
    store.undo();
    const entries = store.history();
    const opacity = field('Opacity');
    opacity.dispatchEvent(new FocusEvent('focus'));
    for (const value of ['60', '100']) {
      opacity.value = value;
      opacity.dispatchEvent(new Event('input'));
    }
    opacity.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(store.history()).toBe(entries);
    expect(store.canRedo()).toBe(true);
    expect(store.selectedLayer()).toMatchObject({ opacity: 1 });
  });
});
