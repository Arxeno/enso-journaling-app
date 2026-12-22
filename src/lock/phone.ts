/** The phone's own side of the lock: encrypted storage, and fingerprint or face. */
import { CryptoDigestAlgorithm, digestStringAsync, getRandomBytes } from 'expo-crypto';
import { authenticateAsync, isEnrolledAsync } from 'expo-local-authentication';
import { deleteItemAsync, getItemAsync, setItemAsync } from 'expo-secure-store';

import { PinVault } from './PinVault';

export const pinVault = new PinVault({
  store: {
    get: (key) => getItemAsync(key),
    set: (key, value) => setItemAsync(key, value),
    remove: (key) => deleteItemAsync(key),
  },
  sha256: (text) => digestStringAsync(CryptoDigestAlgorithm.SHA256, text),
  newSalt: () => Array.from(getRandomBytes(16), (byte) => byte.toString(16).padStart(2, '0')).join(''),
  now: () => Date.now(),
});

/** A fingerprint or face is set up on this phone. */
export async function canUseBiometrics(): Promise<boolean> {
  try {
    return await isEnrolledAsync();
  } catch {
    return false;
  }
}

/** Shows Android's own prompt. False for any reason it didn't succeed: the PIN is always there. */
export async function askBiometrics(message: string): Promise<boolean> {
  try {
    const answer = await authenticateAsync({
      promptMessage: message,
      cancelLabel: 'use pin',
      // Ensō's PIN is the way in, not the phone's own, which others may know.
      disableDeviceFallback: true,
      // Face unlock counts as "weak" on most phones, and S1 asks for it.
      biometricsSecurityLevel: 'weak',
      requireConfirmation: false,
    });
    return answer.success;
  } catch {
    return false;
  }
}
