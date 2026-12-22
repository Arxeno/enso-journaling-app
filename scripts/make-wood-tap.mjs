/**
 * Makes the wooden-block tap (A1): a hollow block's two ringing tones and the knock
 * that starts them, dying away in about a tenth of a second. Computed, so there is
 * no recording to license. Run again only to change the sound.
 */
import { Buffer } from 'node:buffer';
import { writeFileSync } from 'node:fs';

const RATE = 44100;
const samples = Math.round(RATE * 0.16);
const pcm = Buffer.alloc(samples * 2);
let seed = 7;
const noise = () => ((seed = (seed * 48271) % 2147483647) / 2147483647) * 2 - 1;
for (let i = 0; i < samples; i++) {
  const t = i / RATE;
  const ring = (hz, level, fade) => level * Math.sin(2 * Math.PI * hz * t) * Math.exp(-t / fade);
  const attack = Math.min(1, t / 0.0008);
  const end = Math.min(1, (samples - i) / 400);
  const value = attack * end * (ring(620, 0.42, 0.028) + ring(1010, 0.2, 0.016) + ring(1730, 0.08, 0.008) + 0.12 * noise() * Math.exp(-t / 0.002));
  pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, value)) * 32767), i * 2);
}
const header = Buffer.alloc(44);
header.write('RIFF', 0);
header.writeUInt32LE(36 + pcm.length, 4);
header.write('WAVEfmt ', 8);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20); // PCM
header.writeUInt16LE(1, 22); // mono
header.writeUInt32LE(RATE, 24);
header.writeUInt32LE(RATE * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write('data', 36);
header.writeUInt32LE(pcm.length, 40);
writeFileSync(new URL('../modules/enso/android/src/main/res/raw/wood_tap.wav', import.meta.url), Buffer.concat([header, pcm]));
