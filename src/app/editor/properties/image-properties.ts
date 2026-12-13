import {
  ElementRef,
  viewChild,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { EditorStore } from '../editor-store';
import { ImageSource } from '../images/image-source';
import { ImageLayer, ImagePatch } from '../model/template-state';
import { NumberField } from './number-field';

@Component({
  selector: 'app-image-properties',
  imports: [NumberField],
  templateUrl: './image-properties.html',
  styleUrl: './property-fields.css',
})
export class ImageProperties {
  private readonly primaryField = viewChild<ElementRef<HTMLInputElement>>('primaryField');
  focusPrimary(): void {
    this.primaryField()?.nativeElement.focus();
  }
  readonly layer = input.required<ImageLayer>();
  protected readonly store = inject(EditorStore);
  protected readonly sources = inject(ImageSource);
  private changingOpacity = false;
  protected readonly urlDraft = signal<string | null>(null);
  protected readonly urlValue = computed(
    () => this.urlDraft() ?? (this.layer().src.startsWith('http') ? this.layer().src : ''),
  );
  constructor() {
    effect(() => {
      this.store.documentRevision();
      this.urlDraft.set(null);
    });
  }
  protected update(patch: Omit<ImagePatch, 'width' | 'height'>): void {
    this.store.updateImage(this.layer().id, patch);
  }
  protected resize(dimension: 'width' | 'height', value: number): void {
    this.store.resizeImage(this.layer().id, dimension, value);
  }
  protected async loadUrl(): Promise<void> {
    const id = this.layer().id;
    const url = this.urlValue();
    await this.sources.url(id, url);
    const status = this.sources.status(id);
    if (this.layer().id === id && this.urlDraft() === url && !status.error && !status.loading)
      this.urlDraft.set(null);
  }
  protected file(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) {
      this.urlDraft.set(null);
      void this.sources.file(this.layer().id, file);
    }
  }
  protected beginOpacity(): void {
    if (this.changingOpacity) return;
    this.changingOpacity = true;
    this.store.beginEdit('Change opacity', 'gesture');
  }
  protected endOpacity(): void {
    this.changingOpacity = false;
    this.store.commitEdit();
  }
  protected opacity(event: Event): void {
    this.beginOpacity();
    this.update({ opacity: Number((event.target as HTMLInputElement).value) / 100 });
  }
  protected keepRatio(event: Event): void {
    this.update({ keepAspectRatio: (event.target as HTMLInputElement).checked });
  }
  protected inputUrl(event: Event): void {
    this.urlDraft.set((event.target as HTMLInputElement).value);
  }
  protected animationType(event: Event): void {
    const type = (event.target as HTMLSelectElement).value;
    if (type === 'none' || type === 'fade-in') {
      this.update({ animation: { ...this.layer().animation, type } });
    }
  }
  protected animationTime(key: 'duration' | 'delay', value: number): void {
    this.update({ animation: { ...this.layer().animation, [key]: value } });
  }
}
