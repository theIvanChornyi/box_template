/** Initial document for the shell. Layer types arrive with the domain operations. */
export interface TemplateState {
  readonly schemaVersion: 1;
  readonly container: { readonly width: 300; readonly height: 600 };
  readonly components: readonly never[];
}

export function createEmptyTemplate(): TemplateState {
  return { schemaVersion: 1, container: { width: 300, height: 600 }, components: [] };
}
