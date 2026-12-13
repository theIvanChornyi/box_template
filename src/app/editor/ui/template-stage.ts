import {
  afterRenderEffect,
  Component,
  ElementRef,
  effect,
  HostListener,
  inject,
  input,
  OnDestroy,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Layer, TemplateState } from '../model/template-state';
import { EditorStore } from '../editor-store';
import { Corner, Point, resizeFromCorner } from '../model/image-geometry';
import { ImageFade } from './image-fade';
import { snapPosition } from '../model/snapping';

interface Gesture {
  readonly id: string;
  readonly layer: Layer;
  readonly pointerId: number;
  readonly target: HTMLElement;
  readonly start: Point;
  last: Point;
  readonly height: number;
  readonly corner: Corner | null;
  active: boolean;
}

@Component({
  selector: 'app-template-stage',
  imports: [ImageFade],
  templateUrl: './template-stage.html',
  styleUrl: './template-stage.css',
})
export class TemplateStage implements OnDestroy {
  readonly template = input.required<TemplateState>();
  readonly selected = input<Layer | null>(null);
  readonly selectLayer = output<string | null>();
  readonly imageError = output<{ id: string; src: string }>();
  protected readonly corners: readonly Corner[] = ['nw', 'ne', 'se', 'sw'];
  protected readonly content = viewChild.required<ElementRef<HTMLElement>>('content');
  protected readonly frameHeight = signal(0);
  protected readonly guides = signal<{ x: number | null; y: number | null }>({ x: null, y: null });
  private readonly store = inject(EditorStore);
  private gesture: Gesture | null = null;
  constructor() {
    effect(() => {
      const selectedId = this.selected()?.id;
      const ids = this.template().components.map((layer) => layer.id);
      if (this.gesture && (this.gesture.id !== selectedId || !ids.includes(this.gesture.id))) {
        this.stopGesture(true);
      }
    });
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
  protected startMove(layer: Layer, event: PointerEvent): void {
    this.startGesture(layer, null, event);
  }
  protected startResize(layer: Layer, corner: Corner, event: PointerEvent): void {
    if (layer.type === 'image') this.startGesture(layer, corner, event);
  }
  private startGesture(layer: Layer, corner: Corner | null, event: PointerEvent): void {
    if (event.button !== 0 || event.isPrimary === false || this.gesture) return;
    const active = document.activeElement;
    if (
      active instanceof HTMLElement &&
      (active.matches('input, textarea, select') || active.isContentEditable)
    )
      active.blur();
    event.preventDefault();
    event.stopPropagation();
    this.selectLayer.emit(layer.id);
    const target = event.currentTarget as HTMLElement;
    const point = this.canvasPoint(event);
    this.gesture = {
      id: layer.id,
      layer,
      pointerId: event.pointerId,
      target,
      start: point,
      last: point,
      height: layer.type === 'image' ? layer.height : target.getBoundingClientRect().height,
      corner,
      active: false,
    };
    target.setPointerCapture?.(event.pointerId);
  }
  protected move(event: PointerEvent): void {
    const gesture = this.gesture;
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    const point = this.canvasPoint(event);
    gesture.last = point;
    this.applyGesture(gesture, point, event.altKey);
  }
  private applyGesture(gesture: Gesture, point: Point, altKey: boolean): void {
    const delta = { x: point.x - gesture.start.x, y: point.y - gesture.start.y };
    if (!gesture.active) {
      if (Math.hypot(delta.x, delta.y) < 3) return;
      gesture.active = true;
      this.store.beginEdit(gesture.corner ? 'Resize image' : 'Move layer');
    }
    if (gesture.corner && gesture.layer.type === 'image') {
      this.guides.set({ x: null, y: null });
      this.store.setImageGeometry(
        gesture.id,
        resizeFromCorner(gesture.layer, gesture.corner, delta),
      );
    } else {
      const snapped = snapPosition(
        {
          x: gesture.layer.x + delta.x,
          y: gesture.layer.y + delta.y,
          width: gesture.layer.width,
          height: gesture.height,
          rotate: gesture.layer.type === 'image' ? gesture.layer.rotate : 0,
        },
        this.template().container,
        !altKey,
      );
      this.guides.set({ x: snapped.guideX, y: snapped.guideY });
      const position = { x: snapped.x, y: snapped.y };
      if (gesture.layer.type === 'image') this.store.updateImage(gesture.id, position);
      else this.store.updateText(gesture.id, position);
    }
  }
  protected end(event: PointerEvent): void {
    if (this.gesture?.pointerId === event.pointerId) this.stopGesture(false);
  }
  protected cancel(event: PointerEvent): void {
    if (this.gesture?.pointerId === event.pointerId) this.stopGesture(true);
  }
  protected lostCapture(event: PointerEvent): void {
    if (this.gesture?.pointerId === event.pointerId) this.stopGesture(true);
  }
  @HostListener('document:keydown', ['$event'])
  protected keydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.gesture) {
      event.preventDefault();
      this.stopGesture(true);
    } else if (event.key === 'Alt' && this.gesture?.active && !this.gesture.corner) {
      event.preventDefault();
      this.applyGesture(this.gesture, this.gesture.last, true);
    }
  }
  @HostListener('document:keyup', ['$event'])
  protected keyup(event: KeyboardEvent): void {
    if (event.key === 'Alt' && this.gesture?.active && !this.gesture.corner) {
      this.applyGesture(this.gesture, this.gesture.last, false);
    }
  }
  @HostListener('window:blur')
  protected blur(): void {
    this.stopGesture(true);
  }
  ngOnDestroy(): void {
    this.stopGesture(true);
  }
  private stopGesture(cancel: boolean): void {
    const gesture = this.gesture;
    if (!gesture) return;
    this.gesture = null;
    this.guides.set({ x: null, y: null });
    if (cancel) this.store.cancelEdit();
    else if (gesture.active) this.store.commitEdit();
    if (gesture.target.hasPointerCapture?.(gesture.pointerId)) {
      gesture.target.releasePointerCapture(gesture.pointerId);
    }
  }
  private canvasPoint(event: PointerEvent): Point {
    const rect = this.content().nativeElement.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
}
