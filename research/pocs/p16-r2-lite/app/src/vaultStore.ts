// Device vault storage (docs/design/recovery-r2-lite.md §4 and §8).
// - VaultKey: 32 random bytes in expo-secure-store with requireAuthentication: true
//   (Android: setUserAuthenticationRequired + BiometricPrompt CryptoObject; iOS: biometryCurrentSet).
//   Every read is one biometric prompt; the key is invalidated by the OS on enrolment change.
// - Vault record: AES-256-GCM(entropy) under VaultKey; stored without authentication because it
//   is useless without the VaultKey.
// expo-local-authentication is deliberately NOT used: it has no CryptoObject, so it cannot gate keys.
//
// Crash/cancel safety (§8, "nothing is wiped before a successful restore"): every seal writes a NEW
// generation (its own keychainService, hence a freshly generated Keystore/Keychain key), reads it
// back through biometrics, and only then swaps the single unauthenticated "active" pointer. The old
// generation is deleted last. A cancelled prompt at any step leaves the previous vault untouched.
import * as SecureStore from 'expo-secure-store';
import { base64, createVault, openVault, VaultError } from '@takion/p16-core';
import { random } from './random';

const VAULT_KEY_ITEM = 'r2lite_vault_key_v2';
const ACTIVE_ITEM = 'r2lite_vault_active_v2';
const RECOVERY_CONFIRMED_ITEM = 'r2lite_recovery_confirmed_v2';
const PLAIN_OPTIONS: SecureStore.SecureStoreOptions = { keychainService: 'r2lite_plain_service_v2' };

interface ActivePointer {
  generation: string;
  vault: string;
  address: string;
}

function authOptions(generation: string): SecureStore.SecureStoreOptions {
  return {
    requireAuthentication: true,
    keychainService: `r2lite_vault_key_${generation}`,
    authenticationPrompt: 'Confirm it is you to use your wallet',
  };
}

/** The OS invalidated the VaultKey (new fingerprint/face, screen lock removed): restore needed. */
export class VaultKeyInvalidatedError extends Error {
  constructor() {
    super('The device key for this wallet is no longer valid. Restore from your backup file or 12 words.');
    this.name = 'VaultKeyInvalidatedError';
  }
}

/** The biometric prompt failed or was cancelled; the key is still valid, retry later. */
export class AuthFailedError extends Error {
  constructor(readonly nativeMessage: string) {
    super(`Authentication did not complete: ${nativeMessage}`);
    this.name = 'AuthFailedError';
  }
}

/** Unclassified native read error. Retry first; never treated as an invalidated key. */
export class VaultReadError extends Error {
  constructor(readonly nativeMessage: string) {
    super(`Could not read the wallet key (${nativeMessage}). Try again. If it keeps failing, restore from your backup.`);
    this.name = 'VaultReadError';
  }
}

export function canUseBiometricVault(): boolean {
  return SecureStore.canUseBiometricAuthentication();
}

async function readActive(): Promise<ActivePointer | null> {
  const raw = await SecureStore.getItemAsync(ACTIVE_ITEM, PLAIN_OPTIONS);
  if (raw === null) return null;
  try {
    const p = JSON.parse(raw) as ActivePointer;
    if (typeof p.generation === 'string' && typeof p.vault === 'string' && typeof p.address === 'string') return p;
  } catch {
    // fall through
  }
  throw new Error('The wallet record on this device is corrupted. Restore from your backup.');
}

export async function hasVault(): Promise<boolean> {
  return (await readActive()) !== null;
}

/** Account-0 address of the active vault, without a biometric prompt. */
export async function getActiveAddress(): Promise<string | null> {
  return (await readActive())?.address ?? null;
}

const isAuthFlowError = (message: string) => /cancel|authenticat|lockout|timeout|biometric/i.test(message);

async function readKey(generation: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(VAULT_KEY_ITEM, authOptions(generation));
  } catch (e) {
    const message = (e as Error)?.message ?? String(e);
    if (isAuthFlowError(message)) throw new AuthFailedError(message);
    throw new VaultReadError(message);
  }
}

/**
 * Seals the mnemonic as a new generation and makes it active only after a successful read-back.
 * On Android this costs two biometric prompts (write + read-back); on iOS one (read-back).
 * Any failure leaves the previously active vault (if any) exactly as it was.
 */
export async function sealVault(mnemonic: string): Promise<{ address: string }> {
  if (!canUseBiometricVault()) {
    throw new Error('This device cannot store biometric-bound keys (no strong biometrics enrolled).');
  }
  const previous = await readActive();
  const generation = base64.encode(random(9)).replace(/[+/=]/g, '0');
  const { vault, vaultKey } = createVault({ mnemonic, random });
  const keyB64 = base64.encode(vaultKey);
  vaultKey.fill(0);
  const discardNew = () => SecureStore.deleteItemAsync(VAULT_KEY_ITEM, authOptions(generation)).catch(() => undefined);

  try {
    await SecureStore.setItemAsync(VAULT_KEY_ITEM, keyB64, authOptions(generation));
  } catch (e) {
    await discardNew();
    throw new AuthFailedError((e as Error)?.message ?? String(e));
  }

  let address: string;
  try {
    const readBack = await readKey(generation);
    if (readBack !== keyB64) throw new VaultReadError('read-back mismatch');
    address = openVault(vault, base64.decode(readBack)).address;
  } catch (e) {
    await discardNew();
    throw e;
  }

  // Atomic swap: a single unauthenticated write flips the active generation.
  const next: ActivePointer = { generation, vault, address };
  await SecureStore.setItemAsync(ACTIVE_ITEM, JSON.stringify(next), PLAIN_OPTIONS);
  if (previous && previous.generation !== generation) {
    await SecureStore.deleteItemAsync(VAULT_KEY_ITEM, authOptions(previous.generation)).catch(() => undefined);
    if (previous.address !== address) {
      await SecureStore.deleteItemAsync(RECOVERY_CONFIRMED_ITEM, PLAIN_OPTIONS).catch(() => undefined);
    }
  }
  return { address };
}

/**
 * Reads the VaultKey (one biometric prompt) and opens the vault.
 * Throws VaultKeyInvalidatedError only when secure-store returns null for an existing vault (§8)
 * or the key no longer opens it; AuthFailedError / VaultReadError are retryable.
 */
export async function unlockMnemonic(): Promise<{ mnemonic: string; address: string }> {
  const active = await readActive();
  if (active === null) throw new Error('No wallet on this device.');
  const keyB64 = await readKey(active.generation);
  if (keyB64 === null) throw new VaultKeyInvalidatedError();
  const key = base64.decode(keyB64);
  try {
    return openVault(active.vault, key);
  } catch (e) {
    if (e instanceof VaultError) throw new VaultKeyInvalidatedError();
    throw e;
  } finally {
    key.fill(0);
  }
}

/** Recovery-before-money rule: sends stay blocked until a recovery method is confirmed. */
export async function markRecoveryConfirmed(how: 'backup-file' | 'words' | 'restored'): Promise<void> {
  await SecureStore.setItemAsync(RECOVERY_CONFIRMED_ITEM, how, PLAIN_OPTIONS);
}

export async function getRecoveryConfirmed(): Promise<string | null> {
  return SecureStore.getItemAsync(RECOVERY_CONFIRMED_ITEM, PLAIN_OPTIONS);
}
