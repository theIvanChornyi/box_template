import { loadExample } from '../testing/example-template';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { App } from '../../app';
import { Editor } from '../editor';
import { EditorStore } from '../editor-store';

const plays: {
  node: Element;
  frames: Keyframe[];
  options: KeyframeAnimationOptions;
  cancel: ReturnType<typeof vi.fn>;
  set: ReturnType<typeof vi.fn>;
}[] = [];

beforeEach(() => {
  plays.length = 0;
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    value: vi.fn(function (this: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
      const cancel = vi.fn();
      const set = vi.fn();
      plays.push({ node: this, frames, options, cancel, set });
      return { cancel, effect: { setKeyframes: set } };
    }),
  });
});
afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'animate');
});

async function setup() {
  const fixture = TestBed.createComponent(App);
  await fixture.whenStable();
  const store = fixture.debugElement.query(By.directive(Editor)).injector.get(EditorStore);
  loadExample(store);
  store.select('example-coast');
  await fixture.whenStable();
  return { fixture, store };
}

describe('Image fade-in', () => {
  it('restarts visible fades together without changing history or selection', async () => {
    const { fixture, store } = await setup();
    const replay = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button[aria-label="Replay all animations"]',
    )!;
    expect(replay.disabled).toBe(true);
    store.updateImage('example-coast', {
      animation: { type: 'fade-in', duration: 800, delay: 0 },
    });
    store.toggleVisibility('example-coast');
    await fixture.whenStable();
    expect(replay.disabled).toBe(true);
    store.toggleVisibility('example-coast');
    store.add('image');
    store.updateImage(store.selectedId()!, {
      animation: { type: 'fade-in', duration: 300, delay: 500 },
    });
    store.add('image');
    await fixture.whenStable();
    expect(replay.disabled).toBe(false);
    const history = store.historySnapshot();
    const selection = store.selectedId();
    expect(plays).toHaveLength(2);
    replay.click();
    await fixture.whenStable();
    expect(plays).toHaveLength(4);
    expect(plays[0].cancel).toHaveBeenCalledOnce();
    expect(plays[1].cancel).toHaveBeenCalledOnce();
    expect(plays.slice(2).map((play) => play.options.delay)).toEqual([0, 500]);
    expect(store.historySnapshot()).toBe(history);
    expect(store.selectedId()).toBe(selection);
  });

  it('replays only when animation settings change and manages each image independently', async () => {
    const { fixture, store } = await setup();
    const first = (fixture.nativeElement as HTMLElement).querySelector<HTMLImageElement>(
      '.template img',
    )!;
    store.updateImage('example-coast', { opacity: 0.4 });
    store.updateImage('example-coast', {
      animation: { type: 'fade-in', duration: 800, delay: 200 },
    });
    await fixture.whenStable();
    expect(plays).toHaveLength(1);
    expect(plays[0]).toMatchObject({
      node: first,
      frames: [{ opacity: 0 }, { opacity: 0.4 }],
      options: { duration: 800, delay: 200, fill: 'both' },
    });

    store.add('image');
    const secondId = store.selectedId()!;
    store.updateImage(secondId, { animation: { type: 'fade-in', duration: 300, delay: 0 } });
    await fixture.whenStable();
    expect(plays).toHaveLength(2);
    const firstCycle = plays[0];
    store.select('example-title');
    store.move('example-coast', 'up');
    store.updateText('example-title', { text: 'Changed' });
    store.updateImage('example-coast', { x: 12, opacity: 0.6 });
    await fixture.whenStable();
    expect(plays).toHaveLength(2);
    expect(firstCycle.cancel).not.toHaveBeenCalled();
    expect(firstCycle.set).toHaveBeenLastCalledWith([{ opacity: 0 }, { opacity: 0.6 }]);

    store.updateImage('example-coast', {
      animation: { type: 'fade-in', duration: 800, delay: 100 },
    });
    await fixture.whenStable();
    expect(plays).toHaveLength(3);
    expect(firstCycle.cancel).toHaveBeenCalledTimes(1);
    expect(plays[1].cancel).not.toHaveBeenCalled();
    expect(plays[2].options.delay).toBe(100);

    store.updateImage('example-coast', { animation: { type: 'none', duration: 800, delay: 100 } });
    await fixture.whenStable();
    expect(plays[2].cancel).toHaveBeenCalledTimes(1);
    expect(first.style.opacity).toBe('0.6');
    store.remove(secondId);
    await fixture.whenStable();
    expect(plays[1].cancel).toHaveBeenCalledTimes(1);
  });

  it('validates and groups duration edits while preserving values when disabled', async () => {
    const { fixture, store } = await setup();
    const screen = fixture.nativeElement as HTMLElement;
    const effect = screen.querySelector<HTMLSelectElement>('[aria-label="Animation effect"]')!;
    const duration = screen.querySelector<HTMLInputElement>('[aria-label="Duration"]')!;
    const delay = screen.querySelector<HTMLInputElement>('[aria-label="Delay"]')!;
    expect(duration.disabled).toBe(true);
    effect.value = 'fade-in';
    effect.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(duration.disabled).toBe(false);
    const original = store.history().length;
    duration.dispatchEvent(new FocusEvent('focus'));
    for (const value of ['900', '1000']) {
      duration.value = value;
      duration.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    }
    duration.dispatchEvent(new FocusEvent('blur'));
    duration.dispatchEvent(new FocusEvent('focus'));
    duration.value = '1.5';
    duration.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(duration.getAttribute('aria-invalid')).toBe('true');
    duration.dispatchEvent(new FocusEvent('blur'));
    await fixture.whenStable();
    expect(store.selectedLayer()).toMatchObject({ animation: { duration: 1000 } });
    expect(store.history()).toHaveLength(original + 1);
    expect(plays.length).toBe(3);

    delay.dispatchEvent(new FocusEvent('focus'));
    delay.value = '200';
    delay.dispatchEvent(new Event('input'));
    delay.dispatchEvent(new FocusEvent('blur'));
    await fixture.whenStable();
    effect.value = 'none';
    effect.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(duration.disabled).toBe(true);
    expect(store.selectedLayer()).toMatchObject({
      animation: { type: 'none', duration: 1000, delay: 200 },
    });
  });
});
