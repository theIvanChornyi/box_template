import { TemplateState } from '../model/template-state';
import { validateTemplateState } from './history-repository';

const MAX_FILE_SIZE = 20 * 1024 * 1024;

/** Read the same standalone document format produced by Export JSON. */
export async function importTemplateFile(file: File): Promise<TemplateState> {
  if (!file.name.toLowerCase().endsWith('.json'))
    throw new Error('Choose a .json file exported by Template Editor.');
  if (file.size === 0) throw new Error('The selected file is empty.');
  if (file.size > MAX_FILE_SIZE) throw new Error('The selected file is larger than 20 MB.');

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
