import { computed, Injectable, signal } from '@angular/core';
import {
  addLayer,
  moveLayer,
  removeLayer,
  resizeImage,
  updateImage,
  updateText,
} from './model/layer-operations';
import {
  createEmptyTemplate,
  createImageLayer,
  createTextLayer,
  ImagePatch,
  TemplateState,
  TextPatch,
} from './model/template-state';

interface EditorState {
  readonly template: TemplateState;
  readonly selectedId: string | null;
}

/** Provided by Editor, so each editor instance owns its document. */
@Injectable()
export class EditorStore {
  private readonly state = signal<EditorState>({
    template: createEmptyTemplate(),
    selectedId: null,
  });
  readonly template = computed(() => this.state().template);
  readonly selectedId = computed(() => this.state().selectedId);
  readonly selectedLayer = computed(
    () => this.template().components.find((layer) => layer.id === this.selectedId()) ?? null,
  );
  readonly layers = computed(() => [...this.template().components].reverse());
  readonly canMoveUp = computed(() => {
    const index = this.selectedIndex();
    return index >= 0 && index < this.template().components.length - 1;
  });
  readonly canMoveDown = computed(() => this.selectedIndex() > 0);

  add(type: 'image' | 'text'): void {
    const id = crypto.randomUUID();
    const layer = type === 'image' ? createImageLayer(id) : createTextLayer(id);
    this.state.update((state) => ({ template: addLayer(state.template, layer), selectedId: id }));
  }
  select(id: string | null): void {
    if (id !== null && !this.template().components.some((layer) => layer.id === id)) return;
    this.state.update((state) => (state.selectedId === id ? state : { ...state, selectedId: id }));
  }
  remove(id: string): void {
    this.apply((state) => removeLayer(state, id));
  }
  move(id: string, direction: 'up' | 'down'): void {
    this.apply((state) => moveLayer(state, id, direction));
  }
  updateText(id: string, patch: TextPatch): void {
    this.apply((state) => updateText(state, id, patch));
  }
  updateImage(id: string, patch: Omit<ImagePatch, 'width' | 'height'>): void {
    this.apply((state) => updateImage(state, id, patch));
  }
  resizeImage(id: string, dimension: 'width' | 'height', value: number): void {
    this.apply((state) => resizeImage(state, id, dimension, value));
  }

  private selectedIndex(): number {
    return this.template().components.findIndex((layer) => layer.id === this.selectedId());
  }
  private apply(operation: (state: TemplateState) => TemplateState): void {
    this.state.update((state) => {
      const template = operation(state.template);
      if (template === state.template) return state;
      const selectedId = template.components.some((layer) => layer.id === state.selectedId)
        ? state.selectedId
        : null;
      return { template, selectedId };
    });
  }
}
