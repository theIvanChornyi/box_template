import { Component, computed, input, output, signal } from '@angular/core';

@Component({
  selector: 'app-number-field',
  template: `
    <label
      ><span
        >{{ label() }} <small>{{ unit() }}</small></span
      >
      <input
        type="text"
        inputmode="decimal"
        [value]="display()"
        [attr.aria-label]="label()"
        [attr.aria-invalid]="error() ? 'true' : null"
        [attr.aria-describedby]="error() ? errorId : null"
        [disabled]="disabled()"
        (focus)="begin()"
        (input)="change($event)"
        (blur)="finish()"
        (keydown.enter)="confirm($event)"
      />
    </label>
    @if (error()) {
      <p class="error" [id]="errorId">{{ error() }}</p>
    }
  `,
  styleUrl: './property-fields.css',
})
export class NumberField {
  readonly label = input.required<string>();
  readonly value = input.required<number>();
  readonly unit = input('px');
  readonly min = input(-Infinity);
  readonly max = input(Infinity);
  readonly integer = input(false);
  readonly disabled = input(false);
  readonly edited = output<number>();
  readonly started = output<void>();
  readonly finished = output<void>();
  readonly errorId = `number-error-${crypto.randomUUID()}`;
  private readonly draft = signal<string | null>(null);
  protected readonly display = computed(() => this.draft() ?? String(this.value()));
  protected readonly error = computed(() => {
    const text = this.draft();
    if (text === null) return '';
    if (!this.parse(text).valid)
      return Number.isFinite(this.min()) && Number.isFinite(this.max())
        ? `Enter ${this.min()}–${this.max()} ${this.unit()}`
        : Number.isFinite(this.min())
          ? `Enter at least ${this.min()} ${this.unit()}`
          : 'Enter a valid number';
    return '';
  });
  protected begin(): void {
    this.draft.set(String(this.value()));
    this.started.emit();
  }
  protected change(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.draft.set(text);
    const result = this.parse(text);
    if (result.valid) this.edited.emit(result.value);
  }
  protected finish(): void {
    this.draft.set(null);
    this.finished.emit();
  }
  protected confirm(event: Event): void {
    (event.target as HTMLInputElement).blur();
  }
  private parse(text: string): { valid: boolean; value: number } {
    const value = Number(text);
    return {
      valid:
        /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(text.trim()) &&
        Number.isFinite(value) &&
        (!this.integer() || Number.isInteger(value)) &&
        value >= this.min() &&
        value <= this.max(),
      value,
    };
  }
}
