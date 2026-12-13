import {
  Component,
  computed,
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
import { PreviewImage } from '../images/preview-image';
import { Icon } from './icon';
import { snapPosition } from '../model/snapping';

interface Gesture {
  readonly id: string;
  readonly layer: Layer;
  readonly pointerId: number;
  readonly target: HTMLElement;
  readonly start: Point;
  last: Point;
  readonly corner: Corner | null;
  readonly rotate: boolean;
  active: boolean;
}

@Component({
  selector: 'app-template-stage',
  imports: [ImageFade, PreviewImage, Icon],
  templateUrl: './template-stage.html',
  styleUrl: './template-stage.css',
})
export class TemplateStage implements OnDestroy {
  readonly template = input.required<TemplateState>();
  readonly selected = input<Layer | null>(null);
  readonly selectLayer = output<string | null>();
  readonly imageError = output<{ id: string; src: string }>();
  protected readonly replayId = signal(0);
  protected readonly canReplay = computed(() =>
    this.template().components.some(
      (layer) => layer.visible && layer.type === 'image' && layer.animation.type === 'fade-in',
    ),
  );
  protected readonly corners: readonly Corner[] = ['nw', 'ne', 'se', 'sw'];
  protected readonly content = viewChild.required<ElementRef<HTMLElement>>('content');
  protected readonly guides = signal<{ x: number | null; y: number | null }>({ x: null, y: null });
  private readonly store = inject(EditorStore);
  private gesture: Gesture | null = null;
  private suppressClick = false;
  hasActiveGesture(): boolean {
    return this.gesture !== null;
  }
  constructor() {
    effect(() => {
      const selectedId = this.selected()?.id;
      const ids = this.template()
        .components.filter((layer) => layer.visible)
        .map((layer) => layer.id);
      if (this.gesture && (this.gesture.id !== selectedId || !ids.includes(this.gesture.id))) {
        this.stopGesture(true);
      }
    });
  }
  protected replay(): void {
    this.replayId.update((id) => id + 1);
  }
  protected startMove(layer: Layer, event: PointerEvent): void {
    this.startGesture(layer, null, false, event);
  }
  protected clearSelection(event: MouseEvent): void {
    if (this.suppressClick) {
      this.suppressClick = false;
      return;
    }
    if (event.target === event.currentTarget || event.target === this.content().nativeElement)
      this.selectLayer.emit(null);
  }
  protected startResize(layer: Layer, corner: Corner, event: PointerEvent): void {
    this.startGesture(layer, corner, false, event);
  }
  protected startRotate(layer: Layer, event: PointerEvent): void {
    this.startGesture(layer, null, true, event);
  }
  private startGesture(
    layer: Layer,
    corner: Corner | null,
    rotate: boolean,
    event: PointerEvent,
  ): void {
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
      corner,
      rotate,
      active: false,
    };
    target.setPointerCapture?.(event.pointerId);
  }
  protected move(event: PointerEvent): void {
    const gesture = this.gesture;
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    const point = this.canvasPoint(event);
    this.applyGesture(gesture, point, event.altKey);
    gesture.last = point;
  }
  private applyGesture(gesture: Gesture, point: Point, altKey: boolean): void {
    const delta = { x: point.x - gesture.start.x, y: point.y - gesture.start.y };
    if (!gesture.active) {
      if (Math.hypot(delta.x, delta.y) < 3) return;
      gesture.active = true;
      this.store.beginEdit(
        gesture.rotate
          ? `Rotate ${gesture.layer.type}`
          : gesture.corner
            ? `Resize ${gesture.layer.type}`
            : 'Move layer',
        'gesture',
      );
    }
    if (gesture.rotate) {
      this.guides.set({ x: null, y: null });
      const center = {
        x: gesture.layer.x + gesture.layer.width / 2,
        y: gesture.layer.y + gesture.layer.height / 2,
      };
      const from = Math.atan2(gesture.last.y - center.y, gesture.last.x - center.x);
      const to = Math.atan2(point.y - center.y, point.x - center.x);
      const deltaAngle = ((((to - from) * 180) / Math.PI + 540) % 360) - 180;
      const current = this.store.template().components.find((item) => item.id === gesture.id);
      if (!current) return;
      const angle = current.rotate + deltaAngle;
      const rotate = angle > 360 ? angle - 360 : angle < -360 ? angle + 360 : angle;
      if (gesture.layer.type === 'image') this.store.updateImage(gesture.id, { rotate });
      else this.store.updateText(gesture.id, { rotate });
    } else if (gesture.corner) {
      this.guides.set({ x: null, y: null });
      const geometry = resizeFromCorner(
        {
          ...gesture.layer,
          keepAspectRatio: gesture.layer.type === 'image' && gesture.layer.keepAspectRatio,
        },
        gesture.corner,
        delta,
      );
      if (gesture.layer.type === 'image') this.store.setImageGeometry(gesture.id, geometry);
      else this.store.updateText(gesture.id, geometry);
    } else {
      const snapped = snapPosition(
        {
          x: gesture.layer.x + delta.x,
          y: gesture.layer.y + delta.y,
          width: gesture.layer.width,
          height: gesture.layer.height,
          rotate: gesture.layer.rotate,
        },
        this.template().container,
        !altKey,
      );
      this.guides.set({ x: snapped.guideX, y: snapped.guideY });
      const position = { x: Math.round(snapped.x), y: Math.round(snapped.y) };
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
    } else if (
      event.key === 'Alt' &&
      this.gesture?.active &&
      !this.gesture.corner &&
      !this.gesture.rotate
    ) {
      event.preventDefault();
      this.applyGesture(this.gesture, this.gesture.last, true);
    }
  }
  @HostListener('document:keyup', ['$event'])
  protected keyup(event: KeyboardEvent): void {
    if (
      event.key === 'Alt' &&
      this.gesture?.active &&
      !this.gesture.corner &&
      !this.gesture.rotate
    ) {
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
    else if (gesture.active) {
      this.suppressClick = true;
      setTimeout(() => (this.suppressClick = false), 0);
      if (gesture.corner) {
        const layer = this.store.template().components.find((item) => item.id === gesture.id);
        if (layer) {
          const geometry = {
            x: Math.round(layer.x),
            y: Math.round(layer.y),
            width:
              layer.type === 'image' && layer.keepAspectRatio
                ? layer.width
                : Math.max(1, Math.round(layer.width)),
            height:
              layer.type === 'image' && layer.keepAspectRatio
                ? layer.height
                : Math.max(1, Math.round(layer.height)),
          };
          if (layer.type === 'image') this.store.setImageGeometry(gesture.id, geometry);
          else this.store.updateText(gesture.id, geometry);
        }
      }
      this.store.commitEdit();
    }
    if (gesture.target.hasPointerCapture?.(gesture.pointerId)) {
      gesture.target.releasePointerCapture(gesture.pointerId);
    }
  }
  private canvasPoint(event: PointerEvent): Point {
    const rect = this.content().nativeElement.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
}
