import { Component, input } from '@angular/core';
import { Icon, IconName } from './icon';

@Component({
  selector: 'app-editor-panel',
  imports: [Icon],
  template: `
    <section class="glass panel" [attr.aria-label]="heading()">
      <header>
        @if (icon(); as name) {
          <app-icon [name]="name" />
        }
        <h2>{{ heading() }}</h2>
        @if (hint()) {
          <span class="panel-hint">{{ hint() }}</span>
        }
      </header>
      <div
        class="panel-content"
        [class.paged]="paged()"
        [attr.tabindex]="paged() ? null : 0"
        [attr.aria-label]="heading() + ' content'"
      >
        <ng-content />
      </div>
      @if (paged()) {
        <footer><ng-content select="[panel-footer]" /></footer>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
      height: 100%;
    }
    .panel {
      height: 100%;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    header {
      display: flex;
      align-items: center;
      gap: 10px;
      height: 56px;
      flex: 0 0 auto;
      padding: 0 20px;
      border-bottom: 1px solid var(--line);
    }
    h2 {
      margin: 0;
      font-size: 14px;
      font-weight: 650;
      letter-spacing: -0.2px;
    }
    .panel-hint {
      margin-left: auto;
      color: var(--muted);
      font-size: 12px;
    }
    .panel-content {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
      scrollbar-gutter: stable;
      margin: 8px 8px 8px 0;
      padding: 8px 8px 8px 20px;
    }
    .panel-content.paged {
      overflow: visible;
      margin: 0;
      padding: 12px 16px;
    }
    footer {
      flex: 0 0 auto;
      border-top: 1px solid var(--line);
      padding: 6px 16px;
    }
  `,
})
export class EditorPanel {
  readonly heading = input.required<string>();
  readonly icon = input<IconName>();
  readonly hint = input<string>();
  readonly paged = input(false);
}
