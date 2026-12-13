import { loadExample } from '../testing/example-template';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { App } from '../../app';
import { Editor } from '../editor';
import { EditorStore, HistorySnapshot } from '../editor-store';
import { HistoryPersistence } from './history-persistence';
import { HISTORY_REPOSITORY, HistoryRepository } from './history-repository';
import { TEMPLATE_BACKUP, TemplateBackup } from './template-backup';
import { TemplateState } from '../model/template-state';

class ControlledRepository implements HistoryRepository {
  readResult: Promise<HistorySnapshot | null> = Promise.resolve(null);
  readonly writes: {
    snapshot: HistorySnapshot;
    resolve: () => void;
    reject: (error: Error) => void;
  }[] = [];
  readonly positions: number[] = [];
  read(): Promise<HistorySnapshot | null> {
    return this.readResult;
  }
  write(snapshot: HistorySnapshot): Promise<void> {
    return new Promise((resolve, reject) => {
      this.writes.push({ snapshot, resolve, reject });
    });
  }
  writePosition(position: number): Promise<void> {
    this.positions.push(position);
    return Promise.resolve();
  }
}
class ControlledBackup implements TemplateBackup {
  value: TemplateState | null = null;
  failWrite = false;
  reads = 0;
  readonly writes: TemplateState[] = [];
  read(): TemplateState | null {
    this.reads++;
    return this.value;
  }
  write(template: TemplateState): void {
    if (this.failWrite) throw new Error('Quota exceeded');
    this.writes.push(template);
  }
}

async function setup(repository: ControlledRepository, backup = new ControlledBackup()) {
  TestBed.configureTestingModule({
    providers: [
      { provide: HISTORY_REPOSITORY, useValue: repository },
      { provide: TEMPLATE_BACKUP, useValue: backup },
    ],
  });
  const fixture = TestBed.createComponent(App);
  await fixture.whenStable();
  const editor = fixture.debugElement.query(By.directive(Editor));
  return {
    fixture,
    store: editor.injector.get(EditorStore),
    persistence: editor.injector.get(HistoryPersistence),
    backup,
  };
}

describe('History persistence queue', () => {
  it('preserves a backup when the journal is absent', async () => {
    const repository = new ControlledRepository();
    const backup = new ControlledBackup();
    const original = new EditorStore();
    original.add('text');
    backup.value = original.template();
    const { fixture, persistence, store } = await setup(repository, backup);
    expect(persistence.status()).toBe('unavailable');
    expect(persistence.canRestoreBackup()).toBe(true);
    expect(backup.reads).toBe(1);
    expect(repository.writes).toHaveLength(0);
    expect(backup.writes).toHaveLength(0);
    persistence.restoreBackup();
    await fixture.whenStable();
    expect(store.template()).toEqual(backup.value);
    expect(repository.writes).toHaveLength(1);
    repository.writes[0].resolve();
  });

  it('replaces only an untouched auto-created example with an empty first document', async () => {
    const repository = new ControlledRepository();
    const old = new EditorStore();
    loadExample(old);
    repository.readResult = Promise.resolve(old.historySnapshot());
    const { store } = await setup(repository);
    expect(store.template().components).toHaveLength(0);
    expect(store.history()).toHaveLength(1);
    expect(repository.writes).toHaveLength(1);
    expect(repository.writes[0].snapshot.entries[0].template.components).toHaveLength(0);
    repository.writes[0].resolve();
  });
  it('saves active edits as one recovery step and marks only the latest transaction saved', async () => {
    const repository = new ControlledRepository();
    const original = new EditorStore();
    loadExample(original);
    original.updateImage('example-coast', { x: 19 });
    repository.readResult = Promise.resolve(original.historySnapshot());
    const { fixture, store, persistence, backup } = await setup(repository);
    store.updateImage('example-coast', { x: 21 });
    await fixture.whenStable();
    expect(repository.writes).toHaveLength(1);
    expect(persistence.status()).toBe('saving');
    repository.writes[0].resolve();
    await fixture.whenStable();
    expect(persistence.status()).toBe('saved');
    expect(backup.writes).toHaveLength(1);
    store.select('example-coast');
    await fixture.whenStable();
    expect(repository.writes).toHaveLength(1);
    expect(backup.writes).toHaveLength(1);

    store.beginEdit('Change title');
    store.updateText('example-title', { text: 'New' });
    store.updateText('example-title', { text: 'New title' });
    await fixture.whenStable();
    expect(store.hasUncommittedChange()).toBe(true);
    expect(repository.writes).toHaveLength(1);
    expect(persistence.status()).toBe('saving');
    await vi.waitFor(() => expect(repository.writes).toHaveLength(2));
    const recovered = new EditorStore();
    recovered.restore(repository.writes[1].snapshot);
    expect(recovered.template().components[1]).toMatchObject({ text: 'New title' });
    recovered.undo();
    expect(recovered.template().components[1]).toMatchObject({ text: 'Amalfi' });
    store.commitEdit();
    await fixture.whenStable();
    expect(store.hasUncommittedChange()).toBe(false);
    expect(repository.writes).toHaveLength(2);
    store.updateText('example-title', { text: 'Latest title' });
    await fixture.whenStable();
    expect(repository.writes).toHaveLength(2);
    repository.writes[1].resolve();
    await fixture.whenStable();
    expect(persistence.status()).toBe('saving');
    await vi.waitFor(() => expect(repository.writes).toHaveLength(3));
    expect(repository.writes[2].snapshot.entries.at(-1)?.template.components[1]).toMatchObject({
      text: 'Latest title',
    });
    repository.writes[2].resolve();
    await fixture.whenStable();
    expect(persistence.status()).toBe('saved');
  });

  it('does not rewrite a saved draft on blur and rolls it back on invalid input', async () => {
    const repository = new ControlledRepository();
    const original = new EditorStore();
    original.add('text');
    repository.readResult = Promise.resolve(original.historySnapshot());
    const { fixture, store, backup } = await setup(repository);
    const id = original.selectedId()!;
    store.beginEdit('Rotate text');
    store.updateText(id, { rotate: -90 });
    await fixture.whenStable();
    await vi.waitFor(() => expect(repository.writes).toHaveLength(1));
    repository.writes[0].resolve();
    await fixture.whenStable();
    store.commitEdit();
    await fixture.whenStable();
    expect(repository.writes).toHaveLength(1);
    expect(backup.writes).toHaveLength(1);

    store.beginEdit('Rotate text');
    store.updateText(id, { rotate: 36 });
    await fixture.whenStable();
    await vi.waitFor(() => expect(repository.writes).toHaveLength(2));
    repository.writes[1].resolve();
    await fixture.whenStable();
    store.resetEdit();
    store.commitEdit();
    await fixture.whenStable();
    expect(repository.writes).toHaveLength(3);
    expect(repository.writes[2].snapshot).toEqual(store.historySnapshot());
    repository.writes[2].resolve();
    await fixture.whenStable();
    expect(backup.writes.at(-1)?.components[0]).toMatchObject({ rotate: -90 });
  });

  it('keeps a damaged backup on startup and can still save new work', async () => {
    const repository = new ControlledRepository();
    const backup = new ControlledBackup();
    vi.spyOn(backup, 'read').mockImplementation(() => {
      throw new Error('Damaged backup');
    });
    const { fixture, store, persistence } = await setup(repository, backup);
    expect(persistence.backupError()).toContain('Damaged');
    expect(repository.writes).toHaveLength(0);
    expect(backup.writes).toHaveLength(0);
    store.add('text');
    await fixture.whenStable();
    repository.writes[0].resolve();
    await fixture.whenStable();
    expect(persistence.status()).toBe('saved');
    expect(persistence.backupError()).toBe('');
    expect(backup.writes).toEqual([store.template()]);
  });

  it('resets the debounce on input and cancels outstanding timers on rollback and commit', async () => {
    const repository = new ControlledRepository();
    const original = new EditorStore();
    original.add('text');
    repository.readResult = Promise.resolve(original.historySnapshot());
    const { fixture, store, persistence } = await setup(repository);
    const id = original.selectedId()!;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      store.beginEdit('Rotate text');
      for (const rotate of [3, 36]) {
        store.updateText(id, { rotate });
        fixture.detectChanges();
        await vi.advanceTimersByTimeAsync(200);
        expect(repository.writes).toHaveLength(0);
      }
      store.resetEdit();
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(350);
      expect(repository.writes).toHaveLength(0);
      expect(persistence.status()).toBe('saved');
      store.updateText(id, { rotate: 10 });
      fixture.detectChanges();
      store.commitEdit();
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(0);
      expect(repository.writes).toHaveLength(1);
      repository.writes[0].resolve();
      await vi.advanceTimersByTimeAsync(350);
      expect(repository.writes).toHaveLength(1);
      expect(persistence.status()).toBe('saved');
    } finally {
      vi.useRealTimers();
    }
  });

  it('never saves a paused or cancelled gesture', async () => {
    const repository = new ControlledRepository();
    const original = new EditorStore();
    original.add('text');
    repository.readResult = Promise.resolve(original.historySnapshot());
    const { fixture, store, persistence, backup } = await setup(repository);
    store.beginEdit('Move layer', 'gesture');
    store.updateText(original.selectedId()!, { x: 80 });
    await fixture.whenStable();
    expect(persistence.status()).toBe('saving');
    await new Promise((resolve) => setTimeout(resolve, 350));
    store.cancelEdit();
    await fixture.whenStable();
    expect(persistence.status()).toBe('saved');
    expect(repository.writes).toHaveLength(0);
    expect(backup.writes).toHaveLength(0);
  });

  it('retries failed writes without losing the in-memory history', async () => {
    const repository = new ControlledRepository();
    const original = new EditorStore();
    loadExample(original);
    original.updateImage('example-coast', { x: 19 });
    repository.readResult = Promise.resolve(original.historySnapshot());
    const { fixture, store, persistence } = await setup(repository);
    store.updateImage('example-coast', { x: 21 });
    await fixture.whenStable();
    repository.writes[0].resolve();
    await fixture.whenStable();
    store.newBlank();
    await fixture.whenStable();
    repository.writes[1].reject(new Error('Quota exceeded'));
    await fixture.whenStable();
    expect(persistence.status()).toBe('error');
    expect(store.template().components).toHaveLength(0);
    await persistence.retry();
    await fixture.whenStable();
    await vi.waitFor(() => expect(repository.writes).toHaveLength(3));
    expect(repository.writes[2].snapshot.position).toBe(0);
    expect(repository.writes[2].snapshot.entries).toHaveLength(1);
    repository.writes[2].resolve();
    await fixture.whenStable();
    expect(persistence.status()).toBe('saved');
  });

  it('does not overwrite storage after a failed read and can retry before editing', async () => {
    const repository = new ControlledRepository();
    repository.readResult = Promise.reject(new Error('Corrupt journal'));
    const { fixture, store, persistence } = await setup(repository);
    expect(persistence.status()).toBe('unavailable');
    expect(store.template().components).toHaveLength(0);
    expect(repository.writes).toHaveLength(0);
    const restored = new EditorStore();
    loadExample(restored);
    restored.newBlank();
    repository.readResult = Promise.resolve(restored.historySnapshot());
    await persistence.retry();
    await fixture.whenStable();
    expect(persistence.status()).toBe('saved');
    expect(store.template().components).toHaveLength(0);
    expect(store.history()).toHaveLength(1);
    expect(repository.writes).toHaveLength(0);
  });

  it('writes only the position when navigating existing history', async () => {
    const repository = new ControlledRepository();
    const original = new EditorStore();
    loadExample(original);
    original.updateImage('example-coast', { x: 19 });
    repository.readResult = Promise.resolve(original.historySnapshot());
    const { fixture, store, persistence } = await setup(repository);
    store.updateImage('example-coast', { x: 21 });
    await fixture.whenStable();
    repository.writes[0].resolve();
    await fixture.whenStable();
    store.undo();
    await fixture.whenStable();
    expect(repository.writes).toHaveLength(1);
    expect(repository.positions).toEqual([1]);
    expect(persistence.status()).toBe('saved');
  });

  it('prefers a valid journal and keeps it saved when the backup write fails', async () => {
    const repository = new ControlledRepository();
    const original = new EditorStore();
    loadExample(original);
    original.updateImage('example-coast', { x: 19 });
    repository.readResult = Promise.resolve(original.historySnapshot());
    const backup = new ControlledBackup();
    backup.failWrite = true;
    const { fixture, store, persistence } = await setup(repository, backup);
    expect(backup.reads).toBe(0);
    expect(persistence.status()).toBe('saved');
    store.newBlank();
    await fixture.whenStable();
    repository.writes[0].resolve();
    await fixture.whenStable();
    expect(persistence.status()).toBe('saved');
    expect(persistence.backupError()).toContain('Quota');
    expect(backup.writes).toHaveLength(0);
  });

  it('offers a valid backup after read failure and restores only its document', async () => {
    const repository = new ControlledRepository();
    repository.readResult = Promise.reject(new Error('Invalid journal'));
    const previous = new EditorStore();
    loadExample(previous);
    previous.updateText('example-title', { text: 'Recovered title' });
    const backup = new ControlledBackup();
    backup.value = previous.template();
    const { fixture, store, persistence } = await setup(repository, backup);
    expect(persistence.status()).toBe('unavailable');
    expect(persistence.backupAvailable()).toBe(true);
    expect(repository.writes).toHaveLength(0);
    persistence.restoreBackup();
    await fixture.whenStable();
    expect(store.history()).toHaveLength(1);
    expect(store.template().components[1]).toMatchObject({ text: 'Recovered title' });
    expect(repository.writes).toHaveLength(1);
    repository.writes[0].resolve();
    await fixture.whenStable();
    expect(persistence.status()).toBe('saved');
    expect(persistence.recoveredFromBackup()).toBe(true);
    expect(backup.writes.at(-1)).toBe(store.template());
  });

  it('does not replace new in-memory edits with an older backup', async () => {
    const repository = new ControlledRepository();
    repository.readResult = Promise.reject(new Error('Invalid journal'));
    const backup = new ControlledBackup();
    backup.value = new EditorStore().template();
    const { fixture, store, persistence } = await setup(repository, backup);
    expect(persistence.canRestoreBackup()).toBe(true);
    store.add('text');
    await fixture.whenStable();
    expect(persistence.canRestoreBackup()).toBe(false);
    persistence.restoreBackup();
    expect(store.template().components).toHaveLength(1);
    expect(repository.writes).toHaveLength(0);
  });
});
