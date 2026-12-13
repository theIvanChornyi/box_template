import { afterRenderEffect, Directive, ElementRef, inject, input, untracked } from '@angular/core';
import { ImageAnimation } from '../model/template-state';

@Directive({ selector: 'img[appImageFade]' })
export class ImageFade {
  readonly appImageFade = input.required<ImageAnimation>();
  readonly baseOpacity = input.required<number>();
  readonly replayId = input.required<number>();
  private readonly element = inject<ElementRef<HTMLImageElement>>(ElementRef);
  private current: Animation | null = null;

  constructor() {
    afterRenderEffect((onCleanup) => {
      const settings = this.appImageFade();
      if (settings.type !== 'fade-in') return;
      // All visible fades restart in the same render pass, including their delays.
      this.replayId();

      const animation = this.element.nativeElement.animate(
        this.frames(untracked(this.baseOpacity)),
        {
          duration: settings.duration,
          delay: settings.delay,
          fill: 'both',
          easing: 'linear',
        },
      );
      this.current = animation;
      onCleanup(() => {
        animation.cancel();
        if (this.current === animation) this.current = null;
      });
    });

    afterRenderEffect(() => {
      const opacity = this.baseOpacity();
      const effect = this.current?.effect as KeyframeEffect | null | undefined;
      effect?.setKeyframes(this.frames(opacity));
    });
  }

  private frames(opacity: number): Keyframe[] {
    return [{ opacity: 0 }, { opacity }];
  }
}
