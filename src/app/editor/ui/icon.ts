import { Component, input } from '@angular/core';

const ICON_PATHS = {
  image: 'M4 3h16v18H4z M8 7h.01 M4 16l5-5 4 4 3-3 4 4',
  text: 'M4 5h16 M12 5v15 M8 20h8 M4 5v3 M20 5v3',
  layers: 'm12 3 9 5-9 5-9-5 9-5z M3 12l9 5 9-5 M3 16l9 5 9-5',
  history: 'M3 4v5h5 M3 9a9 9 0 1 1 0 6 M12 7v5l3 2',
  replay: 'M3 4v6h6 M3 10a9 9 0 1 1 2 8',
  undo: 'M8 4 3 9l5 5 M3 9h11a6 6 0 0 1 0 12',
  redo: 'm16 4 5 5-5 5 M21 9H10a6 6 0 0 0 0 12',
  file: 'M14 2H5v20h14V7l-5-5z M14 2v6h5',
  download: 'M12 3v12 m-5-5 5 5 5-5 M4 16v5h16v-5',
  upload: 'M12 21V9 m-5 5 5-5 5 5 M4 8V3h16v5',
  eye: 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  eyeOff:
    'M3 3l18 18 M10.6 6.1A11 11 0 0 1 12 6c6.5 0 10 6 10 6a15 15 0 0 1-3.2 3.7 M6.2 6.7C3.5 8.6 2 12 2 12s3.5 6 10 6c1.4 0 2.7-.3 3.9-.8 M9 9a3 3 0 0 0 4 4',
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
