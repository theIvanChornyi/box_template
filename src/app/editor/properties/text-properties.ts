import { ElementRef, viewChild, Component, inject, input } from '@angular/core';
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
  private readonly primaryField =
    viewChild<ElementRef<HTMLInputElement | HTMLTextAreaElement>>('primaryField');
  focusPrimary(): void {
    this.primaryField()?.nativeElement.focus();
  }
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
    const text = (event.target as HTMLTextAreaElement).value;
    this.update({ text });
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
