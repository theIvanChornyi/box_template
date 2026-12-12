import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { App } from '../../app';
import { Editor } from '../editor';
import { EditorStore, HistorySnapshot } from '../editor-store';
import { HistoryPersistence } from './history-persistence';
import { HISTORY_REPOSITORY, HistoryRepository } from './history-repository';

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

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

async function setup(repository: ControlledRepository) {
  TestBed.configureTestingModule({
    providers: [{ provide: HISTORY_REPOSITORY, useValue: repository }],
  });
  const fixture = TestBed.createComponent(App);
  await fixture.whenStable();
  const editor = fixture.debugElement.query(By.directive(Editor));
  return {
    fixture,
    store: editor.injector.get(EditorStore),
    persistence: editor.injector.get(HistoryPersistence),
  };
}

describe('History persistence queue', () => {
  it('writes completed actions in order and marks only the latest transaction saved', async () => {
    const repository = new ControlledRepository();
    const { fixture, store, persistence } = await setup(repository);
    expect(repository.writes).toHaveLength(1);
    expect(persistence.status()).toBe('saving');
    repository.writes[0].resolve();
    await fixture.whenStable();
    expect(persistence.status()).toBe('saved');

    store.beginEdit('Change title');
    store.updateText('example-title', { text: 'New' });
    store.updateText('example-title', { text: 'New title' });
    await fixture.whenStable();
    expect(store.hasUncommittedChange()).toBe(true);
    expect(repository.writes).toHaveLength(1);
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
    expect(repository.writes).toHaveLength(3);
    expect(repository.writes[2].snapshot.entries.at(-1)?.template.components[1]).toMatchObject({
      text: 'Latest title',
    });
    repository.writes[2].resolve();
    await fixture.whenStable();
    expect(persistence.status()).toBe('saved');
  });

  it('retries failed writes without losing the in-memory history', async () => {
    const repository = new ControlledRepository();
    const { fixture, store, persistence } = await setup(repository);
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
    expect(repository.writes).toHaveLength(3);
    expect(repository.writes[2].snapshot.position).toBe(1);
    repository.writes[2].resolve();
    await fixture.whenStable();
    expect(persistence.status()).toBe('saved');
  });

  it('does not overwrite storage after a failed read and can retry before editing', async () => {
    const repository = new ControlledRepository();
    repository.readResult = Promise.reject(new Error('Corrupt journal'));
    const { fixture, store, persistence } = await setup(repository);
    expect(persistence.status()).toBe('unavailable');
    expect(store.template().components).toHaveLength(4);
    expect(repository.writes).toHaveLength(0);
    const restored = new EditorStore();
    restored.initializeExample();
    restored.newBlank();
    repository.readResult = Promise.resolve(restored.historySnapshot());
    await persistence.retry();
    await fixture.whenStable();
    expect(persistence.status()).toBe('saved');
    expect(store.template().components).toHaveLength(0);
    expect(store.history()).toHaveLength(2);
    expect(repository.writes).toHaveLength(0);
  });

  it('writes only the position when navigating existing history', async () => {
    const repository = new ControlledRepository();
    const { fixture, store, persistence } = await setup(repository);
    repository.writes[0].resolve();
    await fixture.whenStable();
    store.newBlank();
    await fixture.whenStable();
    repository.writes[1].resolve();
    await fixture.whenStable();
    store.undo();
    await fixture.whenStable();
    expect(repository.writes).toHaveLength(2);
    expect(repository.positions).toEqual([0]);
    expect(persistence.status()).toBe('saved');
  });
});
