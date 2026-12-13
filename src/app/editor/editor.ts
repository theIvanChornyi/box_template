import { Component, inject } from '@angular/core';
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

@Component({
  selector: 'app-editor',
  imports: [EditorPanel, Icon, RevealActive, TemplateStage, TextProperties, ImageProperties],
  providers: [EditorStore, ImageSource, HistoryPersistence],
  templateUrl: './editor.html',
  styleUrl: './editor.css',
  host: { '(document:keydown)': 'onKeydown($event)' },
})
export class Editor {
  protected readonly store = inject(EditorStore);
  protected readonly template = this.store.template;
  protected readonly persistence = inject(HistoryPersistence);
  protected readonly sources = inject(ImageSource);
  constructor() {
    void this.persistence.initialize();
  }
  protected exportJson(): void {
    exportTemplate(this.template());
  }
  protected layerName(layer: Layer): string {
    if (layer.type === 'text')
      return layer.text.trim().replace(/\s+/g, ' ').slice(0, 50) || 'Empty text';
    return `Image ${
      this.template()
        .components.filter((item) => item.type === 'image')
        .findIndex((item) => item.id === layer.id) + 1
    }`;
  }
  protected onKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.isComposing) return;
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
}
