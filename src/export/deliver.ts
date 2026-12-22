/**
 * E3: hands an export to the share sheet or the clipboard. This is the only way
 * writing leaves Ensō, and it is plain text by design.
 */
import { setStringAsync } from 'expo-clipboard';
import { Directory, File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

/** Inside the app's private cache. Other apps can read only a file shared with them. */
const folder = () => new Directory(Paths.cache, 'exports');

/** Deletes earlier exports. Never throws: a leftover file must not stop anything. */
export function clearExports(): void {
  try {
    const exports = folder();
    if (exports.exists) exports.delete();
  } catch {
    // Tried again at the next start or export.
  }
}

/** Writes the file and returns its address for sharing. */
export async function writeExport(name: string, contents: string | Uint8Array): Promise<string> {
  clearExports();
  const exports = folder();
  exports.create({ intermediates: true, idempotent: true });
  const file = new File(exports, name);
  file.create({ overwrite: true });
  await file.write(contents);
  return file.uri;
}

/** text/plain, not text/markdown: every app that takes text is offered this way. */
export function shareExport(uri: string, mimeType = 'text/plain'): Promise<void> {
  return shareAsync(uri, { mimeType, dialogTitle: 'export' });
}

/** Android refuses clipboard contents of around a megabyte; characters take two bytes. */
const COPY_LIMIT = 300_000;

/** Returns false if the text is too long for the clipboard. */
export async function copyExport(text: string): Promise<boolean> {
  if (text.length > COPY_LIMIT) return false;
  // Marked sensitive so Android doesn't show the journal in its copy preview.
  return setStringAsync(text, { android: { isSensitive: true } });
}
