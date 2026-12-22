/**
 * S4: the `.enso` file, a sealed box around some bytes. docs/enso-archive.md
 * describes it well enough to open one without this app.
 *
 *   "ENSO" · version · log2 N · r · p · salt (16) · nonce (12) · check (16) · sealed bytes
 *
 * scrypt turns the password into an AES-256 key and a 16-byte check. The check only
 * tells a wrong password from a damaged file; both would otherwise look the same.
 * Everything before the sealed bytes is authenticated along with them.
 */
import { gcm } from '@noble/ciphers/aes.js';
import { scryptAsync } from '@noble/hashes/scrypt.js';

const MAGIC = [0x45, 0x4e, 0x53, 0x4f];
const VERSION = 1;
const SALT = 8;
const NONCE = 24;
const CHECK = 36;
const SEALED = 52;
const TAG_LENGTH = 16;
const KEY_LENGTH = 32;

/**
 * 16 MB of work per guess. Pure JavaScript in Hermes needs a second or a few for it
 * on a phone; less would make weak passwords too easy to guess. It is written in
 * each file, so it can be raised later without shutting out older archives.
 */
const WORK = { log2N: 14, r: 8, p: 1 };
/** A file asking for more than this (128 MB) is damaged or means harm. */
const MOST_LOG2N = 17;

export const PASSWORD_MIN = 8;

export type ArchiveProblem =
  | 'not-an-archive'
  /** Made by a later version of Ensō. */
  | 'too-new'
  | 'wrong-password'
  | 'damaged';

export class ArchiveError extends Error {
  constructor(readonly problem: ArchiveProblem) {
    super(problem);
    this.name = 'ArchiveError';
  }
}

export type OnProgress = (fraction: number) => void;

export async function seal(
  contents: Uint8Array,
  password: string,
  randomBytes: (count: number) => Uint8Array,
  onProgress?: OnProgress,
): Promise<Uint8Array> {
  const header = new Uint8Array(SEALED);
  header.set([...MAGIC, VERSION, WORK.log2N, WORK.r, WORK.p]);
  header.set(randomBytes(NONCE - SALT), SALT);
  header.set(randomBytes(CHECK - NONCE), NONCE);
  const { key, check } = await derive(password, header, onProgress);
  header.set(check, CHECK);

  const sealed = gcm(key, header.slice(NONCE, CHECK), header).encrypt(contents);
  const file = new Uint8Array(SEALED + sealed.length);
  file.set(header);
  file.set(sealed, SEALED);
  return file;
}

/** Throws ArchiveError before doing any slow work if this isn't an archive it can open. */
export async function unseal(file: Uint8Array, password: string, onProgress?: OnProgress): Promise<Uint8Array> {
  assertArchive(file);
  const header = file.slice(0, SEALED);
  const { key, check } = await derive(password, header, onProgress);
  if (!check.every((byte, i) => byte === header[CHECK + i])) throw new ArchiveError('wrong-password');
  try {
    return gcm(key, header.slice(NONCE, CHECK), header).decrypt(file.slice(SEALED));
  } catch {
    throw new ArchiveError('damaged');
  }
}

/** Looks only at what can be known without the password. */
export function assertArchive(file: Uint8Array): void {
  if (!MAGIC.every((byte, i) => file[i] === byte)) throw new ArchiveError('not-an-archive');
  if (file[4]! > VERSION) throw new ArchiveError('too-new');
  const [log2N, r, p] = [file[5]!, file[6], file[7]];
  if (file.length < SEALED + TAG_LENGTH || file[4] !== VERSION || log2N < 10 || log2N > MOST_LOG2N || r !== WORK.r || p !== WORK.p) {
    throw new ArchiveError('damaged');
  }
}

async function derive(password: string, header: Uint8Array, onProgress?: OnProgress) {
  // The same letters can be typed as different code points on another keyboard.
  const secret = new TextEncoder().encode(password.normalize('NFKC'));
  const bytes = await scryptAsync(secret, header.slice(SALT, NONCE), {
    N: 2 ** header[5]!,
    r: header[6]!,
    p: header[7]!,
    dkLen: KEY_LENGTH + (SEALED - CHECK),
    onProgress,
  });
  return { key: bytes.slice(0, KEY_LENGTH), check: bytes.slice(KEY_LENGTH) };
}
