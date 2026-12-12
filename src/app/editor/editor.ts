import { Component } from '@angular/core';
import { createEmptyTemplate } from './model/template-state';
import { EditorPanel } from './ui/editor-panel';
import { Icon } from './ui/icon';

@Component({
  selector: 'app-editor',
  imports: [EditorPanel, Icon],
  templateUrl: './editor.html',
  styleUrl: './editor.css',
})
export class Editor {
  protected readonly template = createEmptyTemplate();
}
