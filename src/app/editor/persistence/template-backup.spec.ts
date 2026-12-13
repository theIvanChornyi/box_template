import { createEmptyTemplate, createImageLayer, createTextLayer } from '../model/template-state';
import { BACKUP_KEY, LocalStorageTemplateBackup } from './template-backup';

describe('Standalone template backup', () => {
  beforeEach(() => localStorage.removeItem(BACKUP_KEY));
  afterEach(() => localStorage.removeItem(BACKUP_KEY));

  it('stores only a valid document and retains its image data', () => {
    const backup = new LocalStorageTemplateBackup();
    const template = {
      ...createEmptyTemplate(),
      components: [createImageLayer('image'), createTextLayer('text')],
    };
    backup.write(template);
    expect(backup.read()).toEqual(template);
    expect(JSON.parse(localStorage.getItem(BACKUP_KEY)!)).not.toHaveProperty('entries');
  });

  it('opens older text layers with editable height and rotation defaults', () => {
    const oldText = createTextLayer('old');
    const { height: _height, rotate: _rotate, visible: _visible, ...legacy } = oldText;
    localStorage.setItem(
      BACKUP_KEY,
      JSON.stringify({ ...createEmptyTemplate(), components: [legacy] }),
    );
    expect(new LocalStorageTemplateBackup().read()?.components[0]).toMatchObject({
      id: 'old',
      height: 40,
      rotate: 0,
      visible: true,
    });
  });

  it('preserves hidden layers and treats older images as visible', () => {
    const backup = new LocalStorageTemplateBackup();
    const image = createImageLayer('image');
    backup.write({ ...createEmptyTemplate(), components: [{ ...image, visible: false }] });
    expect(backup.read()?.components[0].visible).toBe(false);
    const { visible: _visible, ...legacyImage } = image;
    localStorage.setItem(
      BACKUP_KEY,
      JSON.stringify({ ...createEmptyTemplate(), components: [legacyImage] }),
    );
    expect(backup.read()?.components[0].visible).toBe(true);
  });

  it.each([
    '{broken',
    JSON.stringify({ ...createEmptyTemplate(), schemaVersion: 2 }),
    JSON.stringify({
      ...createEmptyTemplate(),
      components: [createTextLayer('a'), createTextLayer('a')],
    }),
    JSON.stringify({
      ...createEmptyTemplate(),
      components: [{ ...createImageLayer('a'), opacity: 2 }],
    }),
  ])('rejects damaged or incompatible backup without deleting it', (raw) => {
    localStorage.setItem(BACKUP_KEY, raw);
    expect(() => new LocalStorageTemplateBackup().read()).toThrow();
    expect(localStorage.getItem(BACKUP_KEY)).toBe(raw);
  });
});
