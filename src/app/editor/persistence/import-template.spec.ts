import { EditorStore } from '../editor-store';
import { createTextLayer } from '../model/template-state';
import { importTemplateFile } from './import-template';

function file(name: string, contents: string): File {
  return new File([contents], name, { type: 'application/json' });
}

describe('Import JSON', () => {
  it('reads an exported document and starts a fresh history', async () => {
    const store = new EditorStore();
    store.add('image');
    const template = {
      schemaVersion: 1,
      container: { width: 300, height: 600 },
      components: [{ ...createTextLayer('imported'), text: 'Imported title' }],
    };
    store.importTemplate(await importTemplateFile(file('template.json', JSON.stringify(template))));
    expect(store.template().components).toMatchObject([{ id: 'imported', text: 'Imported title' }]);
    expect(store.history()).toHaveLength(1);
    expect(store.canUndo()).toBe(false);
    expect(store.selectedId()).toBeNull();
  });

  it('rejects wrong extension, invalid JSON, and invalid document structure', async () => {
    await expect(importTemplateFile(file('template.txt', '{}'))).rejects.toThrow('.json');
    await expect(importTemplateFile(file('template.json', '{'))).rejects.toThrow('valid JSON');
    await expect(importTemplateFile(file('template.json', '{}'))).rejects.toThrow(
      'valid Template Editor document',
    );
  });
});
