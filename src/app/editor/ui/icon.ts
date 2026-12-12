import { Component, input } from '@angular/core';

const ICON_PATHS = {
  image: 'M4 3h16v18H4z M8 7h.01 M4 16l5-5 4 4 3-3 4 4',
  text: 'M4 5h16 M12 5v15 M8 20h8 M4 5v3 M20 5v3',
  layers: 'm12 3 9 5-9 5-9-5 9-5z M3 12l9 5 9-5 M3 16l9 5 9-5',
  history: 'M3 4v5h5 M3 9a9 9 0 1 1 0 6 M12 7v5l3 2',
  undo: 'M8 4 3 9l5 5 M3 9h11a6 6 0 0 1 0 12',
  redo: 'm16 4 5 5-5 5 M21 9H10a6 6 0 0 0 0 12',
  file: 'M14 2H5v20h14V7l-5-5z M14 2v6h5',
  download: 'M12 3v12 m-5-5 5 5 5-5 M4 16v5h16v-5',
  cursor: 'm5 3 14 10-7 1-3 7-4-18z',
} as const;
export type IconName = keyof typeof ICON_PATHS;

@Component({
  selector: 'app-icon',
  template: `
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path [attr.d]="paths[name()]" />
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      width: 20px;
      height: 20px;
      flex: 0 0 auto;
    }
    svg {
      width: 100%;
      height: 100%;
    }
  `,
})
export class Icon {
  readonly name = input.required<IconName>();
  protected readonly paths = ICON_PATHS;
}
