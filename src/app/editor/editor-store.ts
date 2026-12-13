import { computed, Injectable, signal } from '@angular/core';
import { fitTextHeight } from './ui/text-layout';
import { createExampleTemplate } from './model/example-template';
import {
  addLayer,
  layersEqual,
  moveLayer,
  placeLayer,
  removeLayer,
  resizeImage,
  setImageGeometry,
  setTextGeometry,
  replaceImageSource,
  updateImage,
  updateText,
  toggleLayerVisibility,
} from './model/layer-operations';
import {
  createEmptyTemplate,
  createImageLayer,
  createTextLayer,
  ImagePatch,
  TemplateState,
  TextPatch,
} from './model/template-state';
import { ImageGeometry } from './model/image-geometry';

export interface HistoryEntry {
  readonly id: number;
  readonly label: string;
  readonly template: TemplateState;
}
export interface HistorySnapshot {
  readonly entries: readonly HistoryEntry[];
  readonly position: number;
}
interface Edit {
  readonly label: string;
  readonly template: TemplateState;
}
interface EditorState {
  readonly entries: readonly HistoryEntry[];
  readonly position: number;
  readonly edit: Edit | null;
  readonly selectedId: string | null;
}

function equalDocuments(a: TemplateState, b: TemplateState): boolean {
  return (
    a === b ||
    (a.components.length === b.components.length &&
      a.components.every((layer, i) => layersEqual(layer, b.components[i])))
  );
}

/** One instance per editor. Only completed actions become history entries. */
@Injectable()
export class EditorStore {
  private nextEntryId = 1;
  private readonly revision = signal(0);
  readonly documentRevision = this.revision.asReadonly();
  private readonly state = signal<EditorState>({
    entries: [{ id: 0, label: 'Empty template', template: createEmptyTemplate() }],
    position: 0,
    edit: null,
    selectedId: null,
  });
  readonly isEditing = computed(() => this.state().edit !== null);
  readonly hasUncommittedChange = computed(
    () =>
      this.state().edit !== null &&
      !equalDocuments(this.template(), this.history()[this.historyPosition()].template),
  );
  readonly history = computed(() => this.state().entries);
  readonly historyPosition = computed(() => this.state().position);
  readonly historySnapshot = computed<HistorySnapshot>(() => ({
    entries: this.history(),
    position: this.historyPosition(),
  }));
  readonly recoverySnapshot = computed<HistorySnapshot>(() => {
    const snapshot = this.historySnapshot();
    const edit = this.state().edit;
    if (!edit || !this.hasUncommittedChange()) return snapshot;
    const entries = [
      ...snapshot.entries.slice(0, snapshot.position + 1),
      { id: this.nextEntryId, label: edit.label, template: edit.template },
    ].slice(-200);
    return { entries, position: entries.length - 1 };
  });
  readonly currentEntryId = computed(() => this.history()[this.historyPosition()].id);
  readonly template = computed(
    () => this.state().edit?.template ?? this.history()[this.historyPosition()].template,
  );
  readonly selectedId = computed(() => this.state().selectedId);
  readonly selectedLayer = computed(
    () => this.template().components.find((layer) => layer.id === this.selectedId()) ?? null,
  );
  readonly layers = computed(() => [...this.template().components].reverse());
  readonly canUndo = computed(
    () =>
      this.state().position > 0 ||
      (this.state().edit !== null &&
        !equalDocuments(this.template(), this.history()[this.historyPosition()].template)),
  );
  readonly canRedo = computed(
    () =>
      this.state().position < this.history().length - 1 &&
      (this.state().edit === null ||
        equalDocuments(this.template(), this.history()[this.historyPosition()].template)),
  );
  readonly canMoveUp = computed(() => {
    const index = this.selectedIndex();
    return index >= 0 && index < this.template().components.length - 1;
  });
  readonly canMoveDown = computed(() => this.selectedIndex() > 0);

  initializeExample(): void {
    if (this.history().length !== 1 || this.template().components.length) return;
    this.state.set({
      entries: [
        { id: this.nextEntryId++, label: 'Open example', template: createExampleTemplate() },
      ],
      position: 0,
      edit: null,
      selectedId: 'example-title',
    });
  }
  restore(snapshot: HistorySnapshot): void {
    this.nextEntryId = snapshot.entries.reduce((max, entry) => Math.max(max, entry.id), 0) + 1;
    this.revision.update((value) => value + 1);
    this.state.set({
      entries: snapshot.entries,
      position: snapshot.position,
      edit: null,
      selectedId: null,
    });
  }
  newBlank(): void {
    if (this.history().length === 1 && !this.template().components.length && !this.state().edit)
      return;
    this.revision.update((value) => value + 1);
    this.nextEntryId = 1;
    this.state.set({
      entries: [{ id: 0, label: 'Empty template', template: createEmptyTemplate() }],
      position: 0,
      edit: null,
      selectedId: null,
    });
  }

  importTemplate(template: TemplateState): void {
    this.revision.update((value) => value + 1);
    this.nextEntryId = 1;
    this.state.set({
      entries: [{ id: 0, label: 'Import JSON', template }],
      position: 0,
      edit: null,
      selectedId: null,
    });
  }

  add(type: 'image' | 'text'): void {
    this.commitEdit();
    const id = crypto.randomUUID();
    this.apply(type === 'image' ? 'Add image' : 'Add text', (state) =>
      addLayer(state, type === 'image' ? createImageLayer(id) : createTextLayer(id)),
    );
    this.select(id);
  }
  select(id: string | null): void {
    if (id !== null && !this.template().components.some((layer) => layer.id === id)) return;
    if (id === this.selectedId()) return;
    this.commitEdit();
    this.state.update((state) => ({ ...state, selectedId: id }));
  }
  remove(id: string): void {
    this.command('Delete layer', (state) => removeLayer(state, id));
  }
  toggleVisibility(id: string): void {
    this.command('Toggle layer visibility', (state) => toggleLayerVisibility(state, id));
  }
  move(id: string, direction: 'up' | 'down'): void {
    this.command(direction === 'up' ? 'Move layer up' : 'Move layer down', (state) =>
      moveLayer(state, id, direction),
    );
  }
  nudgeSelected(dx: number, dy: number): void {
    const layer = this.selectedLayer();
    if (!layer || (!dx && !dy)) return;
    const patch = { x: layer.x + dx, y: layer.y + dy };
    this.apply('Move layer', (state) =>
      layer.type === 'image'
        ? updateImage(state, layer.id, patch)
        : updateText(state, layer.id, patch),
    );
  }
  place(id: string, targetId: string, side: 'before' | 'after'): void {
    this.command('Reorder layers', (state) => placeLayer(state, id, targetId, side));
  }
  updateText(id: string, patch: TextPatch): void {
    const layer = this.template().components.find((item) => item.id === id);
    if (layer?.type !== 'text') return;
    const next = { ...layer, ...patch };
    const affectsLayout = [
      'text',
      'width',
      'height',
      'fontSize',
      'fontFamily',
      'fontWeight',
      'fontStyle',
    ].some((key) => Object.hasOwn(patch, key));
    const height = affectsLayout ? fitTextHeight(next) : layer.height;
    this.apply('Edit text', (state) => updateText(state, id, { ...patch, height }));
  }
  updateImage(id: string, patch: Omit<ImagePatch, 'width' | 'height'>): void {
    this.apply('Edit image', (state) => updateImage(state, id, patch));
  }
  resizeImage(id: string, dimension: 'width' | 'height', value: number): void {
    this.apply('Resize image', (state) => resizeImage(state, id, dimension, value));
  }
  setImageGeometry(id: string, geometry: ImageGeometry): void {
    this.apply('Resize image', (state) => setImageGeometry(state, id, geometry));
  }
  setTextGeometry(id: string, geometry: ImageGeometry): void {
    const layer = this.template().components.find((item) => item.id === id);
    if (layer?.type !== 'text') return;
    const height = fitTextHeight({ ...layer, ...geometry });
    this.apply('Resize text', (state) => setTextGeometry(state, id, { ...geometry, height }));
  }

  replaceImageSource(id: string, src: string, width: number, height: number): void {
    this.command('Replace image', (state) => replaceImageSource(state, id, src, width, height));
  }

  beginEdit(label: string): void {
    this.commitEdit();
    this.state.update((state) => ({ ...state, edit: { label, template: this.template() } }));
  }
  commitEdit(): void {
    const edit = this.state().edit;
    if (!edit) return;
    this.state.update((state) => ({ ...state, edit: null }));
    this.record(edit.label, edit.template);
  }
  cancelEdit(): void {
    this.state.update((state) => this.withValidSelection({ ...state, edit: null }));
  }
  undo(): void {
    this.commitEdit();
    this.navigate(this.state().position - 1);
  }
  redo(): void {
    this.commitEdit();
    this.navigate(this.state().position + 1);
  }
  jumpTo(entryId: number): void {
    this.commitEdit();
    this.navigate(this.history().findIndex((entry) => entry.id === entryId));
  }
  private navigate(position: number): void {
    if (position < 0 || position >= this.history().length) return;
    this.revision.update((value) => value + 1);
    this.state.update((state) => this.withValidSelection({ ...state, position }));
  }
  private selectedIndex(): number {
    return this.template().components.findIndex((layer) => layer.id === this.selectedId());
  }
  private withValidSelection(state: EditorState): EditorState {
    const template = state.edit?.template ?? state.entries[state.position].template;
    return template.components.some((layer) => layer.id === state.selectedId)
      ? state
      : { ...state, selectedId: null };
  }
  private command(label: string, operation: (state: TemplateState) => TemplateState): void {
    this.commitEdit();
    this.apply(label, operation);
  }
  private apply(label: string, operation: (state: TemplateState) => TemplateState): void {
    const template = operation(this.template());
    if (template === this.template()) return;
    const edit = this.state().edit;
    if (edit)
      this.state.update((state) =>
        this.withValidSelection({ ...state, edit: { ...edit, template } }),
      );
    else this.record(label, template);
  }
  private record(label: string, template: TemplateState): void {
    if (equalDocuments(template, this.history()[this.historyPosition()].template)) return;
    const entry: HistoryEntry = { id: this.nextEntryId++, label, template };
    this.state.update((state) => {
      const entries = [...state.entries.slice(0, state.position + 1), entry].slice(-200);
      return this.withValidSelection({ ...state, entries, position: entries.length - 1 });
    });
  }
}
