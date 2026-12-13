import { Component, computed, input, output, signal } from '@angular/core';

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
          [attr.min]="Number.isFinite(min()) ? min() : null"
          [attr.max]="Number.isFinite(max()) ? max() : null"
          [value]="display()"
          [attr.aria-label]="label()"
          [attr.aria-invalid]="error() ? 'true' : null"
          [attr.aria-describedby]="error() ? errorId : null"
          [disabled]="disabled()"
          (focus)="begin()"
          (input)="change($event)"
          (blur)="finish()"
          (keydown.enter)="confirm($event)"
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
  readonly label = input.required<string>();
  readonly value = input.required<number>();
  readonly unit = input('px');
  readonly min = input(-Infinity);
  readonly max = input(Infinity);
  readonly integer = input(true);
  readonly disabled = input(false);
  readonly edited = output<number>();
  readonly started = output<void>();
  readonly finished = output<void>();
  readonly errorId = `number-error-${crypto.randomUUID()}`;
  private readonly draft = signal<string | null>(null);
  protected readonly Number = Number;
  protected readonly display = computed(() => this.draft() ?? String(Math.round(this.value())));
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
    this.draft.set(String(Math.round(this.value())));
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
  protected step(direction: number): void {
    const current = this.parse(this.draft() ?? '');
    const value = current.valid ? current.value : Math.round(this.value());
    const next = Math.min(this.max(), Math.max(this.min(), value + direction));
    if (next === value) return;
    this.started.emit();
    this.draft.set(String(next));
    this.edited.emit(next);
    this.draft.set(null);
    this.finished.emit();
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
