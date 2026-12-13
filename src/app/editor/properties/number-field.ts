import { Component, computed, inject, input, output, signal } from '@angular/core';
import { EditorStore } from '../editor-store';

@Component({
  selector: 'app-number-field',
  template: `
    <label
      ><span
        >{{ label() }} <small>{{ unit() }}</small></span
      >
      <div class="number-control">
        <input
          type="text"
          inputmode="numeric"
          role="spinbutton"
          [attr.aria-valuenow]="value()"
          [attr.aria-valuemin]="Number.isFinite(min()) ? min() : null"
          [attr.aria-valuemax]="Number.isFinite(max()) ? max() : null"
          [value]="display()"
          [attr.aria-label]="label()"
          [attr.aria-invalid]="error() ? 'true' : null"
          [attr.aria-describedby]="error() ? errorId : null"
          [disabled]="disabled()"
          (focus)="begin()"
          (input)="change($event)"
          (blur)="finish($event)"
          (keydown.enter)="confirm($event)"
          (keydown.escape)="cancel($event)"
          (keydown.arrowup)="$event.preventDefault(); step(1)"
          (keydown.arrowdown)="$event.preventDefault(); step(-1)"
        />
        <div class="number-steps">
          <button
            type="button"
            [disabled]="disabled()"
            [attr.aria-label]="'Increase ' + label()"
            (click)="step(1)"
          >
            ▲
          </button>
          <button
            type="button"
            [disabled]="disabled()"
            [attr.aria-label]="'Decrease ' + label()"
            (click)="step(-1)"
          >
            ▼
          </button>
        </div>
      </div>
    </label>
    @if (error()) {
      <p class="error" [id]="errorId">{{ error() }}</p>
    }
  `,
  styleUrl: './property-fields.css',
})
export class NumberField {
  private readonly store = inject(EditorStore);
  readonly label = input.required<string>();
  readonly value = input.required<number>();
  readonly unit = input('px');
  readonly min = input(-Infinity);
  readonly max = input(Infinity);
  readonly editLabel = input.required<string>();
  readonly disabled = input(false);
  readonly edited = output<number>();
  readonly errorId = `number-error-${crypto.randomUUID()}`;
  private readonly draft = signal<string | null>(null);
  private initialDisplay = '';
  protected readonly Number = Number;
  protected readonly display = computed(() => this.draft() ?? String(Math.round(this.value())));
  protected readonly error = computed(() => {
    const text = this.draft();
    if (text === null || this.parse(text) !== null) return '';
    if (Number.isFinite(this.max()))
      return `Enter a whole number from ${this.min()} to ${this.max()} ${this.unit()}`;
    if (Number.isFinite(this.min()))
      return `Enter a whole number of at least ${this.min()} ${this.unit()}`;
    return 'Enter a whole number';
  });
  protected begin(): void {
    this.initialDisplay = String(Math.round(this.value()));
    this.draft.set(this.initialDisplay);
    this.store.beginEdit(this.editLabel());
  }
  protected change(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.draft.set(text);
    const value = this.parse(text);
    if (value === null) this.store.resetEdit();
    else this.edited.emit(value);
  }
  protected finish(event: Event): void {
    const draft = this.draft();
    if (draft !== null && this.parse(draft) === null)
      (event.target as HTMLInputElement).value = this.initialDisplay;
    this.draft.set(null);
    this.store.commitEdit();
  }
  protected confirm(event: Event): void {
    (event.target as HTMLInputElement).blur();
  }
  protected cancel(event: Event): void {
    event.preventDefault();
    this.store.cancelEdit();
    this.draft.set(null);
    (event.target as HTMLInputElement).value = this.initialDisplay;
    this.confirm(event);
  }
  protected step(direction: number): void {
    const draft = this.draft();
    const value = draft === null ? Math.round(this.value()) : this.parse(draft);
    if (value === null) return;
    const next = Math.min(this.max(), Math.max(this.min(), value + direction));
    if (next === value || !Number.isSafeInteger(next)) return;
    if (draft === null) this.store.beginEdit(this.editLabel());
    else this.draft.set(String(next));
    this.edited.emit(next);
    if (draft === null) this.store.commitEdit();
  }
  private parse(text: string): number | null {
    if (!/^[+-]?\d+$/.test(text.trim())) return null;
    const value = Number(text);
    return Number.isSafeInteger(value) && value >= this.min() && value <= this.max() ? value : null;
  }
}
