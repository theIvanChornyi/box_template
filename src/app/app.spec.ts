import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('Editor shell', () => {
  it('shows both document panels with an empty template and unavailable actions', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const screen = fixture.nativeElement as HTMLElement;
    expect(screen.querySelector('[aria-label="Layers"]')).toBeTruthy();
    expect(screen.querySelector('[aria-label="History"]')).toBeTruthy();
    const template = screen.querySelector<HTMLElement>('.template');
    expect(template?.style.width).toBe('300px');
    expect(template?.style.height).toBe('600px');
    expect(template?.children.length).toBe(0);
    expect([...screen.querySelectorAll('button')].every((button) => button.disabled)).toBe(true);
    expect(screen.textContent).not.toContain('Saved locally');
  });
});
