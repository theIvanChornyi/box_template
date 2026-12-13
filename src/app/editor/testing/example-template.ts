import {
  createEmptyTemplate,
  createImageLayer,
  createTextLayer,
  TemplateState,
} from '../model/template-state';
import type { EditorStore } from '../editor-store';

/** Bundled illustration and normal layers, rendered by the same DOM preview. */
function createExampleTemplate(): TemplateState {
  return {
    ...createEmptyTemplate(),
    components: [
      {
        ...createImageLayer('example-coast'),
        src: 'images/amalfi.svg',
        x: 0,
        y: 0,
        width: 300,
        height: 384,
      },
      {
        ...createTextLayer('example-title'),
        text: 'Amalfi',
        x: 24,
        y: 400,
        width: 252,
        height: 63,
        fontFamily: 'Georgia',
        fontSize: 52,
        fontWeight: 'bold',
      },
      {
        ...createTextLayer('example-subtitle'),
        text: 'A guide to the coast',
        x: 24,
        y: 478,
        width: 252,
        height: 28,
        fontSize: 22,
      },
      {
        ...createTextLayer('example-cta'),
        text: 'Explore now →',
        x: 24,
        y: 532,
        width: 252,
        height: 22,
        fontSize: 18,
        color: '#1555e8',
        textDecoration: 'underline',
      },
    ],
  };
}

export function loadExample(store: EditorStore): void {
  store.restore({
    entries: [{ id: 1, label: 'Open example', template: createExampleTemplate() }],
    position: 0,
  });
  store.select('example-title');
}
