import { describe, expect, it } from 'vitest';
import { scrypt } from '@noble/hashes/scrypt.js';
import { gcm } from '@noble/ciphers/aes.js';
import { base64 } from '@scure/base';
import { mnemonicToEntropy } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import { BackupError, createBackupFile, openBackupFile, deriveAccount } from '../src/index';

const MNEMONIC = 'legal winner thank year wave sausage worth useful legal winner thank yellow';
const PASSWORD = 'correct horse battery staple';
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));

async function expectBackupError(p: Promise<unknown>, code: string) {
  const err = await p.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(BackupError);
  expect((err as BackupError).code).toBe(code);
}

/**
 * Independent encoder for format v1, written from docs/design/recovery-r2-lite.md §5 with the
 * underlying libraries directly (not through src/). Used to prove the format and to build files
 * that the real encoder refuses to produce (e.g. a wrong addressCheck).
 */
function sealIndependently(header: Record<string, unknown>, mnemonic: string, password: string): string {
  const canonical = (v: unknown): string =>
    v !== null && typeof v === 'object'
      ? '{' +
        Object.keys(v as object)
          .sort()
          .map((k) => JSON.stringify(k) + ':' + canonical((v as Record<string, unknown>)[k]))
          .join(',') +
        '}'
      : JSON.stringify(v);
  const kdf = header.kdf as { N: number; r: number; p: number; salt: string; dkLen: number };
  const key = scrypt(new TextEncoder().encode(password.normalize('NFKC')), base64.decode(kdf.salt), {
    N: kdf.N,
    r: kdf.r,
    p: kdf.p,
    dkLen: kdf.dkLen,
  });
  const nonce = base64.decode((header.cipher as { nonce: string }).nonce);
  const aad = new TextEncoder().encode(canonical(header));
  const ct = gcm(key, nonce, aad).encrypt(mnemonicToEntropy(mnemonic, wordlist));
  return JSON.stringify({ ...header, ciphertext: base64.encode(ct) });
}

function headerFor(mnemonic: string) {
  return {
    format: 'r2lite-backup',
    version: 1,
    createdAt: '2026-11-29T00:00:00.000Z',
    network: 'solana',
    derivation: { scheme: 'bip39+slip10-ed25519', path: "m/44'/501'/0'/0'", accounts: 1 },
    addressCheck: deriveAccount(mnemonic, 0).address as string,
    kdf: { alg: 'scrypt', N: 131072, r: 8, p: 1, salt: base64.encode(random(16)), dkLen: 32 },
    cipher: { alg: 'AES-256-GCM', nonce: base64.encode(random(12)), aad: 'header' },
  };
}

type Json = Record<string, any>;

let shared: Promise<string> | undefined;
/** One real file reused by mutation tests (each scrypt N=2^17 costs ~1 s in Node). */
const sharedFile = () => (shared ??= createBackupFile({ mnemonic: MNEMONIC, password: PASSWORD, random }));

describe('backup file v1', () => {
  it('round-trips: create then open returns the same mnemonic and address', async () => {
    const file = await createBackupFile({ mnemonic: MNEMONIC, password: PASSWORD, random });
    const parsed = JSON.parse(file);
    expect(parsed).toMatchObject({
      format: 'r2lite-backup',
      version: 1,
      network: 'solana',
      derivation: { scheme: 'bip39+slip10-ed25519', path: "m/44'/501'/0'/0'", accounts: 1 },
      addressCheck: deriveAccount(MNEMONIC).address,
      kdf: { alg: 'scrypt', N: 131072, r: 8, p: 1, dkLen: 32 },
      cipher: { alg: 'AES-256-GCM', aad: 'header' },
    });
    expect(base64.decode(parsed.kdf.salt)).toHaveLength(16);
    expect(base64.decode(parsed.cipher.nonce)).toHaveLength(12);
    const opened = await openBackupFile(file, PASSWORD);
    expect(opened).toEqual({
      mnemonic: MNEMONIC,
      address: deriveAccount(MNEMONIC).address,
      path: "m/44'/501'/0'/0'",
    });
  });

  it('opens a file produced by the independent §5 encoder (format interoperability)', async () => {
    const file = sealIndependently(headerFor(MNEMONIC), MNEMONIC, PASSWORD);
    expect((await openBackupFile(file, PASSWORD)).mnemonic).toBe(MNEMONIC);
  });

  it('fails with decrypt_failed on a wrong password', async () => {
    const file = await createBackupFile({ mnemonic: MNEMONIC, password: PASSWORD, random });
    await expectBackupError(openBackupFile(file, PASSWORD + '!'), 'decrypt_failed');
  });

  const flip = (b64: string) => {
    const b = base64.decode(b64);
    b[0] ^= 1;
    return base64.encode(b);
  };

  it.each<[string, (f: Json) => void]>([
    ['createdAt', (f) => void (f.createdAt = '2030-01-01T00:00:00.000Z')],
    ['derivation.accounts', (f) => void (f.derivation.accounts = 2)],
    ['addressCheck', (f) => void (f.addressCheck = deriveAccount(MNEMONIC, 1).address)],
    ['cipher.nonce', (f) => void (f.cipher.nonce = flip(f.cipher.nonce))],
    ['kdf.salt', (f) => void (f.kdf.salt = flip(f.kdf.salt))],
    ['ciphertext', (f) => void (f.ciphertext = flip(f.ciphertext))],
  ])('fails with decrypt_failed when %s is tampered (AAD / tag)', async (_field, tamper) => {
    const f = JSON.parse(await sharedFile());
    tamper(f);
    await expectBackupError(openBackupFile(JSON.stringify(f), PASSWORD), 'decrypt_failed');
  });

  it('fails with address_mismatch when a correctly sealed file carries a wrong addressCheck', async () => {
    const header = { ...headerFor(MNEMONIC), addressCheck: deriveAccount(MNEMONIC, 1).address as string };
    const file = sealIndependently(header, MNEMONIC, PASSWORD);
    await expectBackupError(openBackupFile(file, PASSWORD), 'address_mismatch');
  });

  it.each<[string, Json]>([
    ['N = 2^30', { N: 2 ** 30 }],
    ['N = 2^20', { N: 2 ** 20 }],
    ['N = 2^10', { N: 2 ** 10 }],
    ['r = 64', { r: 64 }],
    ['p = 16', { p: 16 }],
    ['dkLen = 64', { dkLen: 64 }],
    ['alg = argon2id', { alg: 'argon2id' }],
  ])('rejects disallowed kdf params (%s) before running scrypt', async (_name, patch) => {
    const f = JSON.parse(await sharedFile());
    Object.assign(f.kdf, patch);
    const t0 = performance.now();
    await expectBackupError(openBackupFile(JSON.stringify(f), PASSWORD), 'kdf_not_allowed');
    expect(performance.now() - t0).toBeLessThan(100);
  });

  it.each<[string, (f: Json) => string | void, string]>([
    ['not JSON', () => '{nope', 'invalid_json'],
    ['a JSON array', () => '[]', 'invalid_json'],
    ['oversized input', () => ' '.repeat(70_000), 'invalid_json'],
    ['unknown format', (f) => void (f.format = 'other'), 'unsupported_format'],
    ['unknown version', (f) => void (f.version = 2), 'unsupported_version'],
    ['unknown top-level field', (f) => void (f.extra = 1), 'invalid_field'],
    ['missing field', (f) => void delete f.network, 'invalid_field'],
    ['other network', (f) => void (f.network = 'ethereum'), 'invalid_field'],
    ['unknown nested field', (f) => void (f.kdf.extra = 1), 'invalid_field'],
    ['salt of 8 bytes', (f) => void (f.kdf.salt = base64.encode(new Uint8Array(8))), 'invalid_field'],
    ['nonce of 16 bytes', (f) => void (f.cipher.nonce = base64.encode(new Uint8Array(16))), 'invalid_field'],
    ['ciphertext of wrong length', (f) => void (f.ciphertext = base64.encode(new Uint8Array(40))), 'invalid_field'],
    ['non-base64 salt', (f) => void (f.kdf.salt = '!!!!'), 'invalid_field'],
    ['non-base58 addressCheck', (f) => void (f.addressCheck = '0OIl'), 'invalid_field'],
    ['other derivation path', (f) => void (f.derivation.path = "m/44'/501'/0'"), 'invalid_field'],
    ['other cipher', (f) => void (f.cipher.alg = 'ChaCha20-Poly1305'), 'invalid_field'],
    ['overlong createdAt', (f) => void (f.createdAt = 'x'.repeat(100)), 'invalid_field'],
  ])('rejects %s', async (_name, mutate, code) => {
    const f = JSON.parse(await sharedFile());
    const out = mutate(f);
    const text = typeof out === 'string' ? out : JSON.stringify(f);
    await expectBackupError(openBackupFile(text, PASSWORD), code);
  });

  it('refuses to create a file with an empty password', async () => {
    await expect(createBackupFile({ mnemonic: MNEMONIC, password: '', random })).rejects.toThrow();
  });

  it('refuses to create a file from an invalid mnemonic', async () => {
    await expect(
      createBackupFile({ mnemonic: MNEMONIC.replace('yellow', 'wave'), password: PASSWORD, random }),
    ).rejects.toThrow();
  });
});
