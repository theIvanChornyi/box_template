import {
  afterNextRender,
  computed,
  Component,
  effect,
  inject,
  Injector,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { EditorStore } from './editor-store';
import { Layer } from './model/template-state';
import { EditorPanel } from './ui/editor-panel';
import { Icon } from './ui/icon';
import { RevealActive } from './ui/reveal-active';
import { TemplateStage } from './ui/template-stage';
import { ImageProperties } from './properties/image-properties';
import { ImageSource } from './images/image-source';
import { TextProperties } from './properties/text-properties';
import { HistoryPersistence } from './persistence/history-persistence';
import { exportTemplate } from './persistence/export-template';
import { importTemplateFile } from './persistence/import-template';

@Component({
  selector: 'app-editor',
  imports: [EditorPanel, Icon, RevealActive, TemplateStage, TextProperties, ImageProperties],
  providers: [EditorStore, ImageSource, HistoryPersistence],
  templateUrl: './editor.html',
  styleUrl: './editor.css',
  host: {
    '(document:keydown)': 'onKeydown($event)',
    '(document:keyup)': 'onKeyup($event)',
    '(window:blur)': 'finishKeyboardMove()',
  },
})
export class Editor {
  protected readonly store = inject(EditorStore);
  protected readonly template = this.store.template;
  protected readonly persistence = inject(HistoryPersistence);
  protected readonly sources = inject(ImageSource);
  private readonly textProperties = viewChild(TextProperties);
  private readonly imageProperties = viewChild(ImageProperties);
  private readonly injector = inject(Injector);
  private readonly stage = viewChild(TemplateStage);
  protected readonly importError = signal('');
  protected readonly draggedLayerId = signal<string | null>(null);
  protected readonly dropTarget = signal<{ id: string; side: 'before' | 'after' } | null>(null);
  private keyboardMoveKey: string | null = null;
  protected readonly pageSize = 4;
  protected readonly layerPage = signal(0);
  protected readonly historyPage = signal(0);
  protected readonly layerPageCount = computed(() =>
    Math.max(1, Math.ceil(this.store.layers().length / this.pageSize)),
  );
  protected readonly historyPageCount = computed(() =>
    Math.max(1, Math.ceil(this.store.history().length / this.pageSize)),
  );
  protected readonly visibleLayers = computed(() =>
    this.store
      .layers()
      .slice(this.layerPage() * this.pageSize, (this.layerPage() + 1) * this.pageSize),
  );
  protected readonly visibleHistory = computed(() =>
    this.store
      .history()
      .slice(this.historyPage() * this.pageSize, (this.historyPage() + 1) * this.pageSize),
  );
  constructor() {
    void this.persistence.initialize();
    effect(() => {
      const id = this.store.selectedId();
      if (id) {
        const index = this.store.layers().findIndex((layer) => layer.id === id);
        if (index >= 0) this.layerPage.set(Math.floor(index / this.pageSize));
      } else if (untracked(this.layerPage) >= this.layerPageCount()) {
        this.layerPage.set(this.layerPageCount() - 1);
      }
    });
    effect(() => {
      this.historyPage.set(Math.floor(this.store.historyPosition() / this.pageSize));
    });
  }
  protected exportJson(): void {
    exportTemplate(this.template());
  }
  protected addLayer(type: 'text' | 'image'): void {
    this.store.add(type);
    const id = this.store.selectedId();
    afterNextRender(
      () => {
        if (this.store.selectedId() !== id) return;
        if (type === 'text') this.textProperties()?.focusPrimary();
        else this.imageProperties()?.focusPrimary();
      },
      { injector: this.injector },
    );
  }
  protected newBlank(): void {
    if (!this.confirmReplace()) return;
    this.importError.set('');
    this.store.newBlank();
  }
  protected async importJson(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.importError.set('');
    try {
      const template = await importTemplateFile(file);
      if (this.confirmReplace()) this.store.importTemplate(template);
    } catch (error: unknown) {
      this.importError.set(
        error instanceof Error ? error.message : 'The file could not be imported.',
      );
    }
  }
  private confirmReplace(): boolean {
    return (
      (!this.template().components.length && this.store.history().length === 1) ||
      window.confirm(
        'Replace this document and clear its history? Export JSON first to keep a copy.',
      )
    );
  }
  private readonly layerNames = computed(() => {
    let image = 0;
    return new Map(
      this.template().components.map((layer) => [
        layer.id,
        layer.type === 'text'
          ? layer.text.trim().replace(/\s+/g, ' ').slice(0, 50) || 'Empty text'
          : `Image ${++image}`,
      ]),
    );
  });
  protected layerName(layer: Layer): string {
    return this.layerNames().get(layer.id) ?? '';
  }

  protected startLayerDrag(id: string, event: DragEvent): void {
    if (!event.dataTransfer) return;
    this.draggedLayerId.set(id);
    this.dropTarget.set(null);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', id);
  }
  protected overLayer(id: string, event: DragEvent): void {
    const source = this.draggedLayerId();
    if (!source || source === id) {
      this.dropTarget.set(null);
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    const row = event.currentTarget as HTMLElement;
    const side =
      event.clientY < row.getBoundingClientRect().top + row.offsetHeight / 2 ? 'before' : 'after';
    this.dropTarget.set({ id, side });
  }
  protected dropLayer(id: string, event: DragEvent): void {
    const source = this.draggedLayerId();
    if (source && source !== id) {
      event.preventDefault();
      const side = this.dropTarget()?.id === id ? this.dropTarget()!.side : 'before';
      this.store.place(source, id, side);
    }
    this.endLayerDrag();
  }
  protected endLayerDrag(): void {
    this.draggedLayerId.set(null);
    this.dropTarget.set(null);
  }
  protected onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.isComposing) return;
    if (event.key === 'Escape') {
      if (this.stage()?.hasActiveGesture()) return;
      if (this.store.selectedId()) {
        this.finishKeyboardMove();
        this.store.select(null);
        event.preventDefault();
      }
      return;
    }
    if (
      event
        .composedPath()
        .some(
          (target) =>
            target instanceof HTMLElement &&
            (target.matches('input, textarea, select') || target.isContentEditable),
        )
    )
      return;
    const key = event.key.toLowerCase();
    const directions: Record<string, readonly [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const direction = directions[event.key];
    if (direction && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey) {
      if (event.target instanceof HTMLElement && event.target.matches('.panel-content')) return;
      if (!this.store.selectedLayer()) return;
      if (this.keyboardMoveKey && this.keyboardMoveKey !== event.key) this.finishKeyboardMove();
      if (!this.keyboardMoveKey) {
        this.store.beginEdit('Move layer', 'gesture');
        this.keyboardMoveKey = event.key;
      }
      this.store.nudgeSelected(...direction);
      event.preventDefault();
      return;
    }
    if ((event.metaKey || event.ctrlKey) && !event.altKey && key === 'z') {
      if (event.shiftKey) this.store.redo();
      else this.store.undo();
      event.preventDefault();
    } else if (event.key === 'Delete' && !event.metaKey && !event.ctrlKey && !event.altKey) {
      const id = this.store.selectedId();
      if (id) {
        this.store.remove(id);
        event.preventDefault();
      }
    }
  }
  protected onKeyup(event: KeyboardEvent): void {
    if (event.key === this.keyboardMoveKey) this.finishKeyboardMove();
  }
  protected finishKeyboardMove(): void {
    if (!this.keyboardMoveKey) return;
    this.keyboardMoveKey = null;
    this.store.commitEdit();
  }
}
