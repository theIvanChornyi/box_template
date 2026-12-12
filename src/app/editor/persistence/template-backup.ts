import { InjectionToken } from '@angular/core';
import { TemplateState } from '../model/template-state';
import { validateTemplateState } from './history-repository';

export interface TemplateBackup {
  read(): TemplateState | null;
  write(template: TemplateState): void;
}

export const TEMPLATE_BACKUP = new InjectionToken<TemplateBackup>('Template backup', {
  providedIn: 'root',
  factory: () => new LocalStorageTemplateBackup(),
});

export const BACKUP_KEY = 'html-template-editor:v1';

export class LocalStorageTemplateBackup implements TemplateBackup {
  read(): TemplateState | null {
    const json = localStorage.getItem(BACKUP_KEY);
    if (json === null) return null;
    let value: unknown;
    try {
      value = JSON.parse(json);
    } catch {
      throw new Error('The local backup is damaged.');
    }
    return validateTemplateState(value);
  }
  write(template: TemplateState): void {
    localStorage.setItem(BACKUP_KEY, JSON.stringify(template));
  }
}
