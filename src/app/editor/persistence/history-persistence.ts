import { computed, effect, inject, Injectable, signal, OnDestroy } from '@angular/core';
import { EditorStore, HistoryEntry, HistorySnapshot } from '../editor-store';
import { HISTORY_REPOSITORY } from './history-repository';
import { TEMPLATE_BACKUP } from './template-backup';
import { TemplateState } from '../model/template-state';

type SaveStatus = 'loading' | 'saving' | 'saved' | 'error' | 'unavailable';

const AUTOSAVE_DELAY_MS = 300;

/** Serializes completed history snapshots; a failed write leaves the editor usable in memory. */
@Injectable()
export class HistoryPersistence implements OnDestroy {
  private readonly store = inject(EditorStore);
  private readonly repository = inject(HISTORY_REPOSITORY);
  private readonly backup = inject(TEMPLATE_BACKUP);
  readonly ready = signal(false);
  private readonly writeStatus = signal<SaveStatus>('loading');
  private readonly waiting = signal(false);
  readonly status = computed(() => {
    const status = this.writeStatus();
    return status === 'saved' && this.waiting() ? 'saving' : status;
  });
  readonly error = signal('');
  readonly backupError = signal('');
  readonly backupAvailable = signal(false);
  readonly canRestoreBackup = computed(
    () =>
      this.writerAvailable() &&
      this.backupAvailable() &&
      this.fallbackEntries === this.store.history() &&
      !this.store.hasUncommittedChange(),
  );
  readonly writerAvailable = signal(true);
  readonly recoveredFromBackup = signal(false);
  private readonly canWrite = signal(false);
  private destroyed = false;
  private releaseLock: (() => void) | null = null;
  private readonly releaseOnPageHide = () => {
    this.releaseLock?.();
    this.releaseLock = null;
  };
  private initialized = false;
  private writing = false;
  private pending: HistorySnapshot | null = null;
  private observed: HistorySnapshot | null = null;
  private persistedEntries: readonly HistoryEntry[] | null = null;
  private fallbackEntries: HistorySnapshot['entries'] | null = null;
  private backupCandidate: TemplateState | null = null;

  constructor() {
    effect((onCleanup) => {
      if (!this.ready() || !this.canWrite()) return;
      const changed = this.store.hasUncommittedChange();
      this.waiting.set(changed);
      if (!changed || this.store.isGesture()) {
        this.observe(this.store.historySnapshot());
        return;
      }

      // Watch the live document, but build a recovery entry only after typing pauses.
      const draft = this.store.template();
      const timer = setTimeout(() => {
        if (this.destroyed || draft !== this.store.template()) return;
        this.observe(this.store.recoverySnapshot());
        this.waiting.set(false);
      }, AUTOSAVE_DELAY_MS);
      onCleanup(() => clearTimeout(timer));
    });
  }

  private observe(snapshot: HistorySnapshot): void {
    if (this.observed?.entries === snapshot.entries && this.observed.position === snapshot.position)
      return;
    this.observed = snapshot;
    this.enqueue(snapshot);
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
      this.writeStatus.set('loading');
      await this.readInitial();
      return;
    }
    if (this.status() === 'error') {
      this.enqueue(
        this.store.isGesture() ? this.store.historySnapshot() : this.store.recoverySnapshot(),
      );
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
    this.observed = this.store.recoverySnapshot();
    this.canWrite.set(true);
    this.enqueue(this.store.recoverySnapshot());
  }

  private async readInitial(): Promise<void> {
    let backup: TemplateState | null = null;
    try {
      await this.acquireLock();
      const saved = await this.repository.read();
      if (this.destroyed) return;
      this.backupError.set('');
      if (!saved) backup = this.readBackup();
      if (backup)
        throw new Error('A saved backup is available. Restore it before starting a new document.');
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
      this.observed = this.store.recoverySnapshot();
      this.persistedEntries = snapshot?.entries ?? null;
      this.fallbackEntries = null;
      this.backupCandidate = null;
      this.backupAvailable.set(false);
      this.recoveredFromBackup.set(false);
      this.error.set('');
      // Leave an unreadable backup untouched until the first real edit.
      const initializeBlank = !snapshot && !this.backupError();
      this.writeStatus.set(initializeBlank ? 'saving' : 'saved');
      this.ready.set(true);
      this.canWrite.set(true);
      if (initializeBlank) this.enqueue(this.store.recoverySnapshot());
    } catch (error: unknown) {
      this.fallbackEntries = this.store.history();
      this.canWrite.set(false);
      this.error.set(error instanceof Error ? error.message : 'Saved history could not be read.');
      this.writeStatus.set('unavailable');
      this.ready.set(true);
      this.backupCandidate = backup ?? this.readBackup();
      this.backupAvailable.set(this.backupCandidate !== null);
    }
  }

  private readBackup(): TemplateState | null {
    try {
      const template = this.backup.read();
      this.backupError.set('');
      return template;
    } catch (error: unknown) {
      this.backupError.set(
        error instanceof Error ? error.message : 'The local backup could not be read.',
      );
      return null;
    }
  }

  private async acquireLock(): Promise<void> {
    if (this.destroyed) throw new Error('Editor closed.');
    if (this.releaseLock || !navigator.locks) return;
    const acquired = await new Promise<boolean>((resolve, reject) => {
      void navigator.locks
        .request('html-template-editor-writer', { ifAvailable: true }, async (lock) => {
          if (!lock || this.destroyed) {
            resolve(false);
            return;
          }
          await new Promise<void>((release) => {
            this.releaseLock = release;
            resolve(true);
          });
        })
        .catch(reject);
    });
    this.writerAvailable.set(acquired);
    if (!acquired)
      throw new Error('This document is open in another tab. Close it and select Retry here.');
    window.addEventListener('pagehide', this.releaseOnPageHide);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    window.removeEventListener('pagehide', this.releaseOnPageHide);
    this.releaseOnPageHide();
  }

  private enqueue(snapshot: HistorySnapshot): void {
    this.pending = snapshot;
    this.writeStatus.set('saving');
    this.error.set('');
    void this.flush();
  }

  private async flush(): Promise<void> {
    if (this.writing) return;
    this.writing = true;
    try {
      while (this.pending && !this.destroyed) {
        const snapshot = this.pending;
        this.pending = null;
        try {
          await this.acquireLock();
          if (snapshot.entries === this.persistedEntries)
            await this.repository.writePosition(snapshot.position);
          else await this.repository.write(snapshot);
        } catch (error: unknown) {
          this.persistedEntries = null;
          this.error.set(error instanceof Error ? error.message : 'History could not be saved.');
          this.writeStatus.set('error');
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
        if (!this.pending) this.writeStatus.set('saved');
      }
    } finally {
      this.writing = false;
    }
  }
}
