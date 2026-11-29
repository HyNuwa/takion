// Browser glue for recover.html. Runs fully offline: the page CSP is default-src 'none'.
// Imports only the backup module of core, so no RPC/network code is bundled.
import { BackupError, openBackupFile, type OpenedBackup } from '../../core/src/backup';

export const KEYGEN_HINT = "solana-keygen pubkey 'prompt://?key=0/0'";

export async function recover(fileText: string, password: string, onProgress?: (p: number) => void): Promise<OpenedBackup> {
  return openBackupFile(fileText, password, { onProgress });
}

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`missing #${id}`);
  return node as T;
}

function describeError(e: unknown): string {
  if (e instanceof BackupError) {
    switch (e.code) {
      case 'decrypt_failed':
        return 'Wrong password, or the file was modified.';
      case 'address_mismatch':
        return 'The file decrypted but its address check does not match. Do not use it.';
      case 'kdf_not_allowed':
        return 'This file asks for key-derivation parameters this tool does not accept.';
      default:
        return `This is not a valid R2 Lite backup file (${e.code}).`;
    }
  }
  return 'Unexpected error: ' + String(e);
}

function setup(): void {
  const fileInput = el<HTMLInputElement>('file');
  const pasted = el<HTMLTextAreaElement>('pasted');
  const password = el<HTMLInputElement>('password');
  const button = el<HTMLButtonElement>('open');
  const status = el<HTMLParagraphElement>('status');
  const result = el<HTMLElement>('result');
  const reveal = el<HTMLButtonElement>('reveal');
  const words = el<HTMLOListElement>('words');

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (file) pasted.value = await file.text();
  });

  button.addEventListener('click', async () => {
    result.hidden = true;
    words.hidden = true;
    words.replaceChildren();
    button.disabled = true;
    status.textContent = 'Deriving key (scrypt N=2^17)…';
    try {
      const opened = await recover(pasted.value, password.value, (p) => {
        status.textContent = `Deriving key (scrypt N=2^17)… ${Math.round(p * 100)}%`;
      });
      el('address').textContent = opened.address;
      el('path').textContent = opened.path;
      el('keygen').textContent = KEYGEN_HINT;
      for (const w of opened.mnemonic.split(' ')) {
        const li = document.createElement('li');
        li.textContent = w;
        words.appendChild(li);
      }
      result.hidden = false;
      status.textContent = 'Backup opened. The address check matched.';
    } catch (e) {
      status.textContent = describeError(e);
    } finally {
      button.disabled = false;
    }
  });

  reveal.addEventListener('click', () => {
    words.hidden = false;
  });
}

declare global {
  interface Window {
    r2liteRecover?: { recover: typeof recover };
  }
}

if (typeof document !== 'undefined') {
  window.r2liteRecover = { recover };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup);
  else setup();
}
