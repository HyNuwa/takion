// Backup file format v1 (docs/design/recovery-r2-lite.md §5).
// Glue only: scrypt from @noble/hashes, AES-256-GCM from @noble/ciphers, codecs from @scure/base.
import { scryptAsync } from '@noble/hashes/scrypt.js';
import { gcm } from '@noble/ciphers/aes.js';
import { base58, base64 } from '@scure/base';
import { canonicalJson } from './canonical';
import { deriveAccount, solanaPath } from './derive';
import { entropyBytesToMnemonic, mnemonicToEntropyBytes } from './mnemonic';
import type { RandomSource } from './random';

export const BACKUP_FORMAT = 'r2lite-backup';
export const BACKUP_VERSION = 1;
/** Upper bound for an untrusted backup file, checked before JSON.parse. */
export const MAX_BACKUP_FILE_CHARS = 64 * 1024;

/**
 * The only KDF parameter sets accepted when opening a file. An untrusted file must never be
 * able to choose its own cost (memory = 128 * N * r bytes), so anything else is rejected
 * before scrypt runs.
 */
export const ALLOWED_KDF_PARAMS: readonly { N: number; r: number; p: number; dkLen: number }[] = [
  { N: 131072, r: 8, p: 1, dkLen: 32 },
];
const DEFAULT_KDF = ALLOWED_KDF_PARAMS[0];

const SALT_BYTES = 16;
const NONCE_BYTES = 12;
const ENTROPY_BYTES = 16; // 12 words
const GCM_TAG_BYTES = 16;

export type BackupErrorCode =
  | 'invalid_json'
  | 'unsupported_format'
  | 'unsupported_version'
  | 'invalid_field'
  | 'kdf_not_allowed'
  | 'decrypt_failed'
  | 'address_mismatch';

export class BackupError extends Error {
  constructor(
    readonly code: BackupErrorCode,
    message: string,
  ) {
    super(`${code}: ${message}`);
    this.name = 'BackupError';
  }
}

export interface BackupHeaderV1 {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  createdAt: string;
  network: 'solana';
  derivation: { scheme: 'bip39+slip10-ed25519'; path: string; accounts: number };
  addressCheck: string;
  kdf: { alg: 'scrypt'; N: number; r: number; p: number; salt: string; dkLen: number };
  cipher: { alg: 'AES-256-GCM'; nonce: string; aad: 'header' };
}

export interface BackupFileV1 extends BackupHeaderV1 {
  ciphertext: string;
}

export interface OpenedBackup {
  mnemonic: string;
  address: string;
  path: string;
}

export interface KdfProgress {
  /** Called with a value in [0, 1] while scrypt runs. */
  onProgress?: (progress: number) => void;
}

export interface CreateBackupOptions extends KdfProgress {
  mnemonic: string;
  password: string;
  random: RandomSource;
  /** Defaults to now. */
  createdAt?: Date;
}

function passwordBytes(password: string): Uint8Array {
  return new TextEncoder().encode(password.normalize('NFKC'));
}

async function deriveBackupKey(
  password: string,
  kdf: BackupHeaderV1['kdf'],
  salt: Uint8Array,
  progress?: KdfProgress,
): Promise<Uint8Array> {
  return scryptAsync(passwordBytes(password), salt, {
    N: kdf.N,
    r: kdf.r,
    p: kdf.p,
    dkLen: kdf.dkLen,
    asyncTick: 10,
    onProgress: progress?.onProgress,
  });
}

/** Creates a backup file v1 (JSON text). The plaintext is the 16-byte BIP-39 entropy. */
export async function createBackupFile(options: CreateBackupOptions): Promise<string> {
  const { mnemonic, password, random } = options;
  if (password.length === 0) throw new Error('backup password must not be empty');
  const entropy = mnemonicToEntropyBytes(mnemonic);
  if (entropy.length !== ENTROPY_BYTES) throw new Error('only 12-word mnemonics are supported in format v1');
  const salt = random(SALT_BYTES);
  const nonce = random(NONCE_BYTES);
  if (salt.length !== SALT_BYTES || nonce.length !== NONCE_BYTES) throw new Error('random source returned wrong length');

  const header: BackupHeaderV1 = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: (options.createdAt ?? new Date()).toISOString(),
    network: 'solana',
    derivation: { scheme: 'bip39+slip10-ed25519', path: solanaPath(0), accounts: 1 },
    addressCheck: deriveAccount(mnemonic, 0).address,
    kdf: { alg: 'scrypt', ...DEFAULT_KDF, salt: base64.encode(salt) },
    cipher: { alg: 'AES-256-GCM', nonce: base64.encode(nonce), aad: 'header' },
  };
  const key = await deriveBackupKey(password, header.kdf, salt, options);
  const aad = new TextEncoder().encode(canonicalJson(header));
  const ciphertext = gcm(key, nonce, aad).encrypt(entropy);
  key.fill(0);
  entropy.fill(0);
  const file: BackupFileV1 = { ...header, ciphertext: base64.encode(ciphertext) };
  return JSON.stringify(file, null, 2);
}

/** Parses and strictly validates an untrusted backup file, without running the KDF. */
export function parseBackupFile(text: string): BackupFileV1 {
  if (typeof text !== 'string' || text.length > MAX_BACKUP_FILE_CHARS) {
    throw new BackupError('invalid_json', `input must be a string of at most ${MAX_BACKUP_FILE_CHARS} chars`);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('invalid_json', 'not valid JSON');
  }
  const f = asObject(raw, 'root', 'invalid_json');
  if (f.format !== BACKUP_FORMAT) throw new BackupError('unsupported_format', 'format must be "r2lite-backup"');
  if (f.version !== BACKUP_VERSION) throw new BackupError('unsupported_version', 'only version 1 is supported');
  exactKeys(f, 'root', ['format', 'version', 'createdAt', 'network', 'derivation', 'addressCheck', 'kdf', 'cipher', 'ciphertext']);

  const createdAt = str(f.createdAt, 'createdAt', 40);
  if (Number.isNaN(Date.parse(createdAt))) throw invalid('createdAt', 'not a date');
  if (f.network !== 'solana') throw invalid('network', 'must be "solana"');

  const d = asObject(f.derivation, 'derivation');
  exactKeys(d, 'derivation', ['scheme', 'path', 'accounts']);
  if (d.scheme !== 'bip39+slip10-ed25519') throw invalid('derivation.scheme', 'unsupported scheme');
  if (d.path !== solanaPath(0)) throw invalid('derivation.path', `must be ${solanaPath(0)}`);
  if (!Number.isSafeInteger(d.accounts) || (d.accounts as number) < 1 || (d.accounts as number) > 100) {
    throw invalid('derivation.accounts', 'must be an integer in 1..100');
  }

  const addressCheck = str(f.addressCheck, 'addressCheck', 44);
  if (decodeOrNull(base58, addressCheck)?.length !== 32) throw invalid('addressCheck', 'not a base58 32-byte key');

  const k = asObject(f.kdf, 'kdf');
  exactKeys(k, 'kdf', ['alg', 'N', 'r', 'p', 'salt', 'dkLen']);
  const allowed =
    k.alg === 'scrypt' &&
    ALLOWED_KDF_PARAMS.some((a) => a.N === k.N && a.r === k.r && a.p === k.p && a.dkLen === k.dkLen);
  if (!allowed) throw new BackupError('kdf_not_allowed', 'kdf algorithm/parameters are not in the allowlist');
  bytesField(k.salt, 'kdf.salt', SALT_BYTES);

  const c = asObject(f.cipher, 'cipher');
  exactKeys(c, 'cipher', ['alg', 'nonce', 'aad']);
  if (c.alg !== 'AES-256-GCM') throw invalid('cipher.alg', 'must be AES-256-GCM');
  if (c.aad !== 'header') throw invalid('cipher.aad', 'must be "header"');
  bytesField(c.nonce, 'cipher.nonce', NONCE_BYTES);
  bytesField(f.ciphertext, 'ciphertext', ENTROPY_BYTES + GCM_TAG_BYTES);

  return f as unknown as BackupFileV1;
}

/** Opens a backup file v1 and verifies `addressCheck` against the decrypted entropy. */
export async function openBackupFile(text: string, password: string, progress?: KdfProgress): Promise<OpenedBackup> {
  const file = parseBackupFile(text);
  const { ciphertext, ...header } = file;
  const key = await deriveBackupKey(password, header.kdf, base64.decode(header.kdf.salt), progress);
  const aad = new TextEncoder().encode(canonicalJson(header));
  let entropy: Uint8Array;
  try {
    entropy = gcm(key, base64.decode(header.cipher.nonce), aad).decrypt(base64.decode(ciphertext));
  } catch {
    throw new BackupError('decrypt_failed', 'wrong password or the file was modified');
  } finally {
    key.fill(0);
  }
  const mnemonic = entropyBytesToMnemonic(entropy);
  entropy.fill(0);
  const account = deriveAccount(mnemonic, 0);
  if (account.address !== header.addressCheck) {
    throw new BackupError('address_mismatch', 'decrypted key does not match addressCheck');
  }
  return { mnemonic, address: account.address, path: account.path };
}

// --- validation helpers -------------------------------------------------------------------

function invalid(field: string, why: string): BackupError {
  return new BackupError('invalid_field', `${field}: ${why}`);
}

function asObject(v: unknown, field: string, code: BackupErrorCode = 'invalid_field'): Record<string, unknown> {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) {
    throw new BackupError(code, `${field}: must be an object`);
  }
  return v as Record<string, unknown>;
}

function exactKeys(obj: Record<string, unknown>, field: string, keys: string[]): void {
  const actual = Object.keys(obj);
  const missing = keys.filter((k) => !(k in obj));
  const extra = actual.filter((k) => !keys.includes(k));
  if (missing.length || extra.length) {
    throw invalid(field, `missing [${missing.join(', ')}] unknown [${extra.join(', ')}]`);
  }
}

function str(v: unknown, field: string, maxLen: number): string {
  if (typeof v !== 'string' || v.length === 0 || v.length > maxLen) {
    throw invalid(field, `must be a non-empty string of at most ${maxLen} chars`);
  }
  return v;
}

function decodeOrNull(codec: { decode(s: string): Uint8Array }, s: string): Uint8Array | null {
  try {
    return codec.decode(s);
  } catch {
    return null;
  }
}

function bytesField(v: unknown, field: string, length: number): void {
  const s = str(v, field, 4 * Math.ceil(length / 3));
  if (decodeOrNull(base64, s)?.length !== length) throw invalid(field, `must be base64 of exactly ${length} bytes`);
}
