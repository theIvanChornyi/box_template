import { Component, inject } from '@angular/core';
import { EditorStore } from './editor-store';
import { EditorPanel } from './ui/editor-panel';
import { Icon } from './ui/icon';

@Component({
  selector: 'app-editor',
  imports: [EditorPanel, Icon],
  providers: [EditorStore],
  templateUrl: './editor.html',
  styleUrl: './editor.css',
})
export class Editor {
  protected readonly store = inject(EditorStore);
  protected readonly template = this.store.template;
}
