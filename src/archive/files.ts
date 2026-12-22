/** Where archives go to and come from. They are sealed before they get here. */
import { getDocumentAsync } from 'expo-document-picker';
import { Directory, File } from 'expo-file-system';

import { shareExport, writeExport } from '@/export/deliver';

import { ArchiveError } from './container';

const MIME = 'application/octet-stream';
/** Some hundred times a lifetime of writing; anything larger is a video picked by mistake. */
const MOST_BYTES = 200 * 1024 * 1024;

export async function shareArchive(name: string, archive: Uint8Array): Promise<void> {
  await shareExport(await writeExport(name, archive), MIME);
}

/**
 * Lets the owner pick a folder and saves the archive in it. Reads it back before
 * saying so: a backup that isn't there is worse than none. False if they changed
 * their mind.
 */
export async function saveArchive(name: string, archive: Uint8Array): Promise<boolean> {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch (e) {
    if (e instanceof Error && /cancel/i.test(e.message)) return false;
    throw e;
  }
  const file = folder.createFile(name, MIME);
  try {
    await file.write(archive);
    if (!sameBytes(await file.bytes(), archive)) throw new Error('the archive was not written whole');
  } catch (e) {
    try {
      file.delete();
    } catch {
      // The folder may be gone; there is nothing more to tidy.
    }
    throw e;
  }
  return true;
}

export interface PickedArchive {
  name: string;
  bytes: Uint8Array;
}

/** Null if the owner changed their mind. */
export async function pickArchive(): Promise<PickedArchive | null> {
  // Android doesn't know the .enso type, so every file can be chosen.
  const picked = await getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (picked.canceled) return null;
  const { name, uri } = picked.assets[0]!;
  const copy = new File(uri);
  try {
    if (copy.size > MOST_BYTES) throw new ArchiveError('not-an-archive');
    return { name, bytes: await copy.bytes() };
  } finally {
    try {
      copy.delete();
    } catch {
      // Android clears the cache by itself in time.
    }
  }
}

const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((byte, i) => byte === b[i]);
