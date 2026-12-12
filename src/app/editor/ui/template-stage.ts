import {
  afterRenderEffect,
  Component,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Layer, TemplateState } from '../model/template-state';
import { ImageFade } from './image-fade';

@Component({
  selector: 'app-template-stage',
  imports: [ImageFade],
  templateUrl: './template-stage.html',
  styleUrl: './template-stage.css',
})
export class TemplateStage {
  readonly template = input.required<TemplateState>();
  readonly selected = input<Layer | null>(null);
  readonly selectLayer = output<string | null>();
  protected readonly content = viewChild.required<ElementRef<HTMLElement>>('content');
  protected readonly frameHeight = signal(0);
  constructor() {
    afterRenderEffect((onCleanup) => {
      const layer = this.selected();
      this.template();
      if (!layer) return;
      const node = [...this.content().nativeElement.children].find(
        (node) => (node as HTMLElement).dataset['layerId'] === layer.id,
      );
      if (!(node instanceof HTMLElement)) return;
      const measure = () => this.frameHeight.set(node.offsetHeight);
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(node);
      onCleanup(() => observer.disconnect());
    });
  }
}
