import { TemplateState } from '../model/template-state';

/** Download the visible document only. History and transient editor state stay out of the file. */
export function exportTemplate(template: TemplateState): void {
  const blob = new Blob([JSON.stringify(template, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'template.json';
  link.hidden = true;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    // Let the browser start the download before releasing the temporary resource.
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}
