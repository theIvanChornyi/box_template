import { afterRenderEffect, Directive, ElementRef, inject, input } from '@angular/core';

/** Reveal only a newly active row, preserving manual scrolling afterward. */
@Directive({ selector: '[appRevealActive]' })
export class RevealActive {
  readonly appRevealActive = input.required<boolean>();
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  constructor() {
    afterRenderEffect(() => {
      if (this.appRevealActive()) {
        const row = this.element.nativeElement;
        const viewport = row.closest('.panel-content');
        if (!viewport) return;
        const bounds = viewport.getBoundingClientRect();
        const item = row.getBoundingClientRect();
        if (item.top < bounds.top) viewport.scrollTop -= bounds.top - item.top;
        else if (item.bottom > bounds.bottom) viewport.scrollTop += item.bottom - bounds.bottom;
      }
    });
  }
}
