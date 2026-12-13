import { Component, inject, input } from '@angular/core';
import { EditorStore } from '../editor-store';
import { FONT_FAMILIES, TextLayer, TextPatch } from '../model/template-state';
import { NumberField } from './number-field';

@Component({
  selector: 'app-text-properties',
  imports: [NumberField],
  templateUrl: './text-properties.html',
  styleUrl: './property-fields.css',
})
export class TextProperties {
  readonly layer = input.required<TextLayer>();
  protected readonly store = inject(EditorStore);
  protected readonly fonts = FONT_FAMILIES;
  protected readonly alignments: readonly TextLayer['textAlign'][] = ['left', 'center', 'right'];
  protected begin(label: string): void {
    this.store.beginEdit(label);
  }
  protected focusText(event: FocusEvent): void {
    this.begin('Edit text');
    if (this.layer().text === 'New text') (event.target as HTMLTextAreaElement).select();
  }
  protected finish(): void {
    this.store.commitEdit();
  }
  protected update(patch: TextPatch): void {
    this.store.updateText(this.layer().id, patch);
  }
  protected text(event: Event): void {
    const id = this.layer().id;
    const text = (event.target as HTMLTextAreaElement).value;
    const node = [...document.querySelectorAll<HTMLElement>('.text-layer')].find(
      (element) => element.dataset['layerId'] === id,
    );
    if (!node) {
      this.update({ text });
      return;
    }
    const measure = node.cloneNode(false) as HTMLElement;
    measure.textContent = text;
    measure.style.position = 'fixed';
    measure.style.left = '-10000px';
    measure.style.top = '0';
    measure.style.width = `${this.layer().width}px`;
    measure.style.height = 'auto';
    measure.style.transform = 'none';
    measure.style.visibility = 'hidden';
    document.body.append(measure);
    const height = Math.max(this.layer().height, Math.ceil(measure.getBoundingClientRect().height));
    measure.remove();
    this.update({ text, height });
  }
  protected font(event: Event): void {
    const family = (event.target as HTMLSelectElement).value;
    const font = this.fonts.find((font) => font === family);
    if (font) this.update({ fontFamily: font });
  }
  protected color(event: Event): void {
    this.update({ color: (event.target as HTMLInputElement).value });
  }
}
