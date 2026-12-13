import { effect, inject, Injectable, Injector, OnDestroy, signal } from '@angular/core';
import { EditorStore } from '../editor-store';
import { DecodedImage, IMAGE_LOADER } from './image-loader';

export interface SourceStatus {
  readonly loading: boolean;
  readonly error: string;
  readonly fileName: string;
}
const IDLE: SourceStatus = { loading: false, error: '', fileName: '' };
interface Request {
  readonly controller: AbortController;
  readonly revision: number;
}

/** Requests belong to layer ids, so changing selection cannot redirect a result. */
@Injectable()
export class ImageSource implements OnDestroy {
  private readonly store = inject(EditorStore);
  private readonly injector = inject(Injector);
  private readonly loader = inject(IMAGE_LOADER);
  private readonly requests = new Map<string, Request>();
  private readonly statuses = signal<Readonly<Record<string, SourceStatus>>>({});
  constructor() {
    let previousRevision = this.store.documentRevision();
    effect(() => {
      const revision = this.store.documentRevision();
      const ids = new Set(this.store.template().components.map((layer) => layer.id));
      for (const [id, request] of this.requests) {
        if (request.revision !== revision || !ids.has(id)) this.cancel(id);
      }
      if (revision !== previousRevision) {
        previousRevision = revision;
        this.statuses.set({});
      }
    });
  }
  status(id: string): SourceStatus {
    return this.statuses()[id] ?? IDLE;
  }
  reportDisplayError(id: string, src: string): void {
    const layer = this.store.template().components.find((item) => item.id === id);
    if (layer?.type !== 'image' || layer.src !== src || this.status(id).loading) return;
    this.setStatus(id, {
      ...this.status(id),
      error: 'This image is unavailable. Replace its source to continue.',
    });
  }
  url(id: string, value: string): Promise<void> {
    return this.load(id, '', (signal) => {
      let url: URL;
      try {
        url = new URL(value.trim());
      } catch {
        throw new Error('Enter an absolute HTTP or HTTPS image URL.');
      }
      if (!['http:', 'https:'].includes(url.protocol))
        throw new Error('Enter an absolute HTTP or HTTPS image URL.');
      return this.loader.fromUrl(url.href, signal);
    });
  }
  file(id: string, file: File): Promise<void> {
    return this.load(id, file.name, (signal) => this.loader.fromFile(file, signal));
  }
  private async load(
    id: string,
    fileName: string,
    operation: (signal: AbortSignal) => Promise<DecodedImage>,
  ): Promise<void> {
    this.cancel(id);
    if (
      !this.store.template().components.some((layer) => layer.id === id && layer.type === 'image')
    )
      return;
    const request: Request = {
      controller: new AbortController(),
      revision: this.store.documentRevision(),
    };
    const previous = this.status(id);
    this.requests.set(id, request);
    this.setStatus(id, { ...previous, loading: true, error: '' });
    const current = () =>
      this.requests.get(id) === request &&
      request.revision === this.store.documentRevision() &&
      this.store.template().components.some((layer) => layer.id === id && layer.type === 'image');
    try {
      const image = await operation(request.controller.signal);
      if (!current()) return;
      await this.whenIdle(request.controller.signal);
      if (!current()) return;
      // Apply to the latest geometry after the user's active field has finished.
      this.store.replaceImageSource(id, image.src, image.width, image.height);
      this.setStatus(id, { loading: false, error: '', fileName });
    } catch (error: unknown) {
      if (current())
        this.setStatus(id, {
          ...previous,
          loading: false,
          error: error instanceof Error ? error.message : 'The image could not be loaded.',
        });
    } finally {
      if (this.requests.get(id) === request) this.requests.delete(id);
    }
  }
  private whenIdle(signal: AbortSignal): Promise<void> {
    if (!this.store.isEditing() || signal.aborted) return Promise.resolve();
    return new Promise((resolve) => {
      const finish = () => {
        watcher.destroy();
        signal.removeEventListener('abort', finish);
        resolve();
      };
      const watcher = effect(
        () => {
          if (!this.store.isEditing()) finish();
        },
        { injector: this.injector },
      );
      signal.addEventListener('abort', finish, { once: true });
      if (signal.aborted) finish();
    });
  }
  private setStatus(id: string, status: SourceStatus): void {
    this.statuses.update((all) => ({ ...all, [id]: status }));
  }
  private cancel(id: string): void {
    const request = this.requests.get(id);
    if (!request) return;
    this.requests.delete(id);
    request.controller.abort();
    this.setStatus(id, { ...this.status(id), loading: false, error: '' });
  }
  ngOnDestroy(): void {
    for (const id of this.requests.keys()) this.cancel(id);
  }
}
