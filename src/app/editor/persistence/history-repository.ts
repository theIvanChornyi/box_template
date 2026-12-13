import { InjectionToken } from '@angular/core';
import { HistoryEntry, HistorySnapshot } from '../editor-store';
import { isValidLayer } from '../model/layer-operations';
import { FontFamily, ImageLayer, Layer, TemplateState, TextLayer } from '../model/template-state';

export interface HistoryRepository {
  read(): Promise<HistorySnapshot | null>;
  write(snapshot: HistorySnapshot): Promise<void>;
  writePosition(position: number): Promise<void>;
}

export const HISTORY_REPOSITORY = new InjectionToken<HistoryRepository>('History repository', {
  providedIn: 'root',
  factory: () => new IndexedDbHistoryRepository(),
});

const DATABASE = 'html-template-editor-history';
const ASSET_PREFIX = 'asset:';

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function requiredString(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Invalid saved history.');
  return value;
}
function requiredNumber(value: unknown): number {
  if (typeof value !== 'number') throw new Error('Invalid saved history.');
  return value;
}
function requiredBoolean(value: unknown): boolean {
  if (typeof value !== 'boolean') throw new Error('Invalid saved history.');
  return value;
}

function legacyTextHeight(text: string, fontSize: number, width: number): number {
  const lines = text
    .split('\n')
    .reduce(
      (total, line) => total + Math.max(1, Math.ceil((line.length * fontSize * 0.6) / width)),
      0,
    );
  return Math.max(40, Math.ceil(lines * fontSize * 1.2));
}

function decodeLayer(value: unknown, assets: Map<string, string>): Layer {
  if (!record(value)) throw new Error('Invalid saved history.');
  const common = {
    id: requiredString(value['id']),
    visible: value['visible'] === undefined ? true : requiredBoolean(value['visible']),
    x: requiredNumber(value['x']),
    y: requiredNumber(value['y']),
    width: requiredNumber(value['width']),
  };
  if (value['type'] === 'image') {
    const rawSource = requiredString(value['src']);
    const source = rawSource.startsWith(ASSET_PREFIX)
      ? assets.get(rawSource.slice(ASSET_PREFIX.length))
      : rawSource;
    if (!source) throw new Error('A saved image is missing.');
    if (
      !source.startsWith('data:') &&
      source !== 'images/amalfi.svg' &&
      !/^https?:\/\//.test(source)
    )
      throw new Error('Invalid saved image source.');
    const animation = value['animation'];
    if (!record(animation)) throw new Error('Invalid saved history.');
    const layer: ImageLayer = {
      ...common,
      type: 'image',
      src: source,
      height: requiredNumber(value['height']),
      keepAspectRatio: requiredBoolean(value['keepAspectRatio']),
      rotate: requiredNumber(value['rotate']),
      opacity: requiredNumber(value['opacity']),
      animation: {
        type: requiredString(animation['type']) as ImageLayer['animation']['type'],
        duration: requiredNumber(animation['duration']),
        delay: requiredNumber(animation['delay']),
      },
    };
    if (!isValidLayer(layer)) throw new Error('Invalid saved image.');
    return layer;
  }
  if (value['type'] === 'text') {
    const text = requiredString(value['text']);
    const fontSize = requiredNumber(value['fontSize']);
    const layer: TextLayer = {
      ...common,
      type: 'text',
      height:
        value['height'] === undefined
          ? legacyTextHeight(text, fontSize, common.width)
          : requiredNumber(value['height']),
      rotate: value['rotate'] === undefined ? 0 : requiredNumber(value['rotate']),
      text,
      fontSize,
      fontFamily: requiredString(value['fontFamily']) as FontFamily,
      fontWeight: requiredString(value['fontWeight']) as TextLayer['fontWeight'],
      fontStyle: requiredString(value['fontStyle']) as TextLayer['fontStyle'],
      textDecoration: requiredString(value['textDecoration']) as TextLayer['textDecoration'],
      color: requiredString(value['color']),
      textAlign: requiredString(value['textAlign']) as TextLayer['textAlign'],
    };
    if (!isValidLayer(layer)) throw new Error('Invalid saved text.');
    return layer;
  }
  throw new Error('Invalid saved layer type.');
}

function decodeTemplate(value: unknown, assets: Map<string, string>): TemplateState {
  if (!record(value) || value['schemaVersion'] !== 1 || !record(value['container']))
    throw new Error('Invalid saved template.');
  const container = value['container'];
  if (
    container['width'] !== 300 ||
    container['height'] !== 600 ||
    !Array.isArray(value['components'])
  )
    throw new Error('Invalid saved template.');
  const components = value['components'].map((layer) => decodeLayer(layer, assets));
  if (new Set(components.map((layer) => layer.id)).size !== components.length)
    throw new Error('Duplicate saved layer ids.');
  return { schemaVersion: 1, container: { width: 300, height: 600 }, components };
}

/** Validate a standalone template without accepting IndexedDB-only asset references. */
export function validateTemplateState(value: unknown): TemplateState {
  return decodeTemplate(value, new Map());
}

function decodeJournal(value: unknown, assetRows: unknown): HistorySnapshot | null {
  if (value === undefined) return null;
  if (
    !record(value) ||
    value['key'] !== 'current' ||
    value['schemaVersion'] !== 1 ||
    !Array.isArray(value['entries']) ||
    !Array.isArray(assetRows)
  )
    throw new Error('Invalid saved history.');
  const assets = new Map<string, string>();
  for (const row of assetRows) {
    if (!record(row) || typeof row['key'] !== 'string' || typeof row['src'] !== 'string')
      throw new Error('Invalid saved image resource.');
    assets.set(row['key'], row['src']);
  }
  const entries: HistoryEntry[] = value['entries'].map((item: unknown) => {
    if (!record(item)) throw new Error('Invalid saved history entry.');
    const id = requiredNumber(item['id']);
    if (!Number.isSafeInteger(id) || id < 0) throw new Error('Invalid saved history entry.');
    return {
      id,
      label: requiredString(item['label']),
      template: decodeTemplate(item['template'], assets),
    };
  });
  const position = value['position'];
  if (
    !entries.length ||
    new Set(entries.map((entry) => entry.id)).size !== entries.length ||
    typeof position !== 'number' ||
    !Number.isSafeInteger(position) ||
    position < 0 ||
    position >= entries.length
  )
    throw new Error('Invalid saved history position.');
  return { entries, position };
}

async function assetKey(source: string): Promise<string> {
  const bytes = new TextEncoder().encode(source);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function encodeJournal(
  snapshot: HistorySnapshot,
  cachedKeys: Map<string, string>,
): Promise<{ journal: object; assets: Map<string, string>; keys: Map<string, string> }> {
  const sources = new Set<string>();
  for (const entry of snapshot.entries)
    for (const layer of entry.template.components)
      if (layer.type === 'image' && layer.src.startsWith('data:')) sources.add(layer.src);
  const assets = new Map<string, string>();
  const keys = new Map<string, string>();
  await Promise.all(
    [...sources].map(async (source) => {
      const key = cachedKeys.get(source) ?? (await assetKey(source));
      assets.set(key, source);
      keys.set(source, key);
    }),
  );
  const entries = snapshot.entries.map((entry) => ({
    id: entry.id,
    label: entry.label,
    template: {
      ...entry.template,
      components: entry.template.components.map((layer) =>
        layer.type === 'image' && keys.has(layer.src)
          ? { ...layer, src: ASSET_PREFIX + keys.get(layer.src) }
          : layer,
      ),
    },
  }));
  return {
    journal: { key: 'current', schemaVersion: 1, position: snapshot.position, entries },
    assets,
    keys,
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      database.createObjectStore('journal', { keyPath: 'key' });
      database.createObjectStore('assets', { keyPath: 'key' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB could not open.'));
    request.onblocked = () => reject(new Error('IndexedDB is blocked by another tab.'));
  });
}

export class IndexedDbHistoryRepository implements HistoryRepository {
  private cachedKeys = new Map<string, string>();
  async read(): Promise<HistorySnapshot | null> {
    const database = await openDatabase();
    try {
      const [journal, assets] = await new Promise<[unknown, unknown]>((resolve, reject) => {
        const transaction = database.transaction(['journal', 'assets'], 'readonly');
        const journalRequest = transaction.objectStore('journal').get('current');
        const assetsRequest = transaction.objectStore('assets').getAll();
        transaction.oncomplete = () => resolve([journalRequest.result, assetsRequest.result]);
        transaction.onerror = () => reject(transaction.error ?? new Error('History read failed.'));
        transaction.onabort = () => reject(transaction.error ?? new Error('History read aborted.'));
      });
      return decodeJournal(journal, assets);
    } finally {
      database.close();
    }
  }

  async write(snapshot: HistorySnapshot): Promise<void> {
    const { journal, assets, keys } = await encodeJournal(snapshot, this.cachedKeys);
    const database = await openDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction(['journal', 'assets'], 'readwrite');
        transaction.objectStore('journal').put(journal);
        const assetStore = transaction.objectStore('assets');
        const keysRequest = assetStore.getAllKeys();
        keysRequest.onsuccess = () => {
          const existing = new Set(keysRequest.result.map(String));
          for (const [key, src] of assets) if (!existing.has(key)) assetStore.put({ key, src });
          for (const key of existing) if (!assets.has(key)) assetStore.delete(key);
        };
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error ?? new Error('History write failed.'));
        transaction.onabort = () =>
          reject(transaction.error ?? new Error('History write aborted.'));
      });
      this.cachedKeys = keys;
    } finally {
      database.close();
    }
  }

  async writePosition(position: number): Promise<void> {
    const database = await openDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction('journal', 'readwrite');
        const journalStore = transaction.objectStore('journal');
        const request = journalStore.get('current');
        request.onsuccess = () => {
          const journal: unknown = request.result;
          if (
            !record(journal) ||
            !Array.isArray(journal['entries']) ||
            !Number.isSafeInteger(position) ||
            position < 0 ||
            position >= journal['entries'].length
          ) {
            transaction.abort();
            return;
          }
          journalStore.put({ ...journal, position });
        };
        transaction.oncomplete = () => resolve();
        transaction.onerror = () =>
          reject(transaction.error ?? new Error('History position write failed.'));
        transaction.onabort = () =>
          reject(transaction.error ?? new Error('History position write aborted.'));
      });
    } finally {
      database.close();
    }
  }
}
