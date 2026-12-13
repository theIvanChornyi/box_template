import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { EditorStore, HistoryEntry, HistorySnapshot } from '../editor-store';
import { HISTORY_REPOSITORY } from './history-repository';
import { TEMPLATE_BACKUP } from './template-backup';
import { TemplateState } from '../model/template-state';

export type SaveStatus = 'loading' | 'saving' | 'saved' | 'error' | 'unavailable';

/** Serializes completed history snapshots; a failed write leaves the editor usable in memory. */
@Injectable()
export class HistoryPersistence {
  private readonly store = inject(EditorStore);
  private readonly repository = inject(HISTORY_REPOSITORY);
  private readonly backup = inject(TEMPLATE_BACKUP);
  readonly ready = signal(false);
  readonly status = signal<SaveStatus>('loading');
  readonly error = signal('');
  readonly backupError = signal('');
  readonly backupAvailable = signal(false);
  readonly canRestoreBackup = computed(
    () =>
      this.backupAvailable() &&
      this.fallbackEntries === this.store.history() &&
      !this.store.hasUncommittedChange(),
  );
  readonly recoveredFromBackup = signal(false);
  private readonly canWrite = signal(false);
  private initialized = false;
  private writing = false;
  private pending: HistorySnapshot | null = null;
  private latestVersion = 0;
  private observed: HistorySnapshot | null = null;
  private persistedEntries: readonly HistoryEntry[] | null = null;
  private fallbackEntries: HistorySnapshot['entries'] | null = null;
  private backupCandidate: TemplateState | null = null;

  constructor() {
    effect(() => {
      const snapshot = this.store.historySnapshot();
      if (!this.ready() || !this.canWrite()) return;
      if (
        this.observed?.entries === snapshot.entries &&
        this.observed.position === snapshot.position
      )
        return;
      this.observed = snapshot;
      this.enqueue(snapshot);
    });
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    await this.readInitial();
  }

  async retry(): Promise<void> {
    if (this.status() === 'unavailable') {
      if (this.fallbackEntries !== this.store.history() || this.store.hasUncommittedChange()) {
        this.error.set(
          'Saved history cannot be loaded after new edits. Current work remains in memory.',
        );
        return;
      }
      this.canWrite.set(false);
      this.status.set('loading');
      await this.readInitial();
      return;
    }
    if (this.status() === 'error') {
      this.enqueue(this.store.historySnapshot());
    }
  }

  restoreBackup(): void {
    const template = this.backupCandidate;
    if (!template || this.status() !== 'unavailable' || !this.canRestoreBackup()) return;
    this.store.restore({ entries: [{ id: 0, label: 'Restore backup', template }], position: 0 });
    this.backupCandidate = null;
    this.backupAvailable.set(false);
    this.fallbackEntries = null;
    this.persistedEntries = null;
    this.recoveredFromBackup.set(true);
    this.observed = this.store.historySnapshot();
    this.canWrite.set(true);
    this.enqueue(this.store.historySnapshot());
  }

  private async readInitial(): Promise<void> {
    try {
      const saved = await this.repository.read();
      // Early builds saved the bundled example as the initial document. Migrate only
      // that untouched one-entry journal; any user edits remain intact.
      const snapshot =
        saved?.entries.length === 1 &&
        saved.entries[0].label === 'Open example' &&
        saved.entries[0].template.components.map((layer) => layer.id).join(',') ===
          'example-coast,example-title,example-subtitle,example-cta'
          ? null
          : saved;
      if (snapshot) this.store.restore(snapshot);
      this.observed = this.store.historySnapshot();
      this.persistedEntries = snapshot?.entries ?? null;
      this.fallbackEntries = null;
      this.backupCandidate = null;
      this.backupAvailable.set(false);
      this.recoveredFromBackup.set(false);
      this.backupError.set('');
      this.error.set('');
      this.status.set(snapshot ? 'saved' : 'saving');
      this.ready.set(true);
      this.canWrite.set(true);
      if (!snapshot) this.enqueue(this.store.historySnapshot());
    } catch (error: unknown) {
      this.fallbackEntries = this.store.history();
      this.canWrite.set(false);
      this.error.set(error instanceof Error ? error.message : 'Saved history could not be read.');
      this.status.set('unavailable');
      this.ready.set(true);
      try {
        this.backupCandidate = this.backup.read();
        this.backupAvailable.set(this.backupCandidate !== null);
        this.backupError.set('');
      } catch (backupError: unknown) {
        this.backupCandidate = null;
        this.backupAvailable.set(false);
        this.backupError.set(
          backupError instanceof Error
            ? backupError.message
            : 'The local backup could not be read.',
        );
      }
    }
  }

  private enqueue(snapshot: HistorySnapshot): void {
    this.pending = snapshot;
    this.latestVersion++;
    this.status.set('saving');
    this.error.set('');
    void this.flush();
  }

  private async flush(): Promise<void> {
    if (this.writing) return;
    this.writing = true;
    try {
      while (this.pending) {
        const snapshot = this.pending;
        const version = this.latestVersion;
        this.pending = null;
        try {
          if (snapshot.entries === this.persistedEntries)
            await this.repository.writePosition(snapshot.position);
          else await this.repository.write(snapshot);
        } catch (error: unknown) {
          this.pending ??= this.store.historySnapshot();
          this.persistedEntries = null;
          this.error.set(error instanceof Error ? error.message : 'History could not be saved.');
          this.status.set('error');
          return;
        }
        this.persistedEntries = snapshot.entries;
        try {
          this.backup.write(snapshot.entries[snapshot.position].template);
          this.backupError.set('');
        } catch (error: unknown) {
          this.backupError.set(
            error instanceof Error ? error.message : 'The local backup could not be saved.',
          );
        }
        if (version === this.latestVersion && !this.pending) this.status.set('saved');
      }
    } finally {
      this.writing = false;
      if (this.pending && this.status() === 'saving') void this.flush();
    }
  }
}
