import { TemplateState } from '../model/template-state';
import { validateTemplateState } from './history-repository';

/** Read the same standalone document format produced by Export JSON. */
export async function importTemplateFile(file: File): Promise<TemplateState> {
  if (!file.name.toLowerCase().endsWith('.json'))
    throw new Error('Choose a .json file exported by Template Editor.');
  if (file.size === 0) throw new Error('The selected file is empty.');

  let value: unknown;
  try {
    value = JSON.parse(await file.text());
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }
  try {
    return validateTemplateState(value);
  } catch {
    throw new Error('The file is not a valid Template Editor document.');
  }
}
