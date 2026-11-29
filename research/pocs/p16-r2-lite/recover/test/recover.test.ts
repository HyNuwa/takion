// Tests the BUILT artifacts (dist/), not the sources: `npm test` builds first.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const dist = (f: string) => fileURLToPath(new URL(`../dist/${f}`, import.meta.url));
const FIXTURE = fileURLToPath(new URL('./fixtures/backup-v1.json', import.meta.url));
const FIXTURE_MNEMONIC = 'legal winner thank year wave sausage worth useful legal winner thank yellow';
const FIXTURE_PASSWORD = 'takion-fixture-password';
// Account 0 of the fixture mnemonic; equals the fixture's addressCheck, derived by core and
// cross-checked against an independent implementation in core/test/address-crosscheck.test.ts.
const FIXTURE_ADDRESS = JSON.parse(readFileSync(FIXTURE, 'utf8')).addressCheck as string;

const html = readFileSync(dist('recover.html'), 'utf8');

async function loadPage() {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true });
  if (dom.window.document.readyState === 'loading') {
    await new Promise((r) => dom.window.document.addEventListener('DOMContentLoaded', r));
  }
  return dom.window;
}

async function waitFor(cond: () => boolean, timeoutMs = 20_000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > timeoutMs) throw new Error('timeout');
    await new Promise((r) => setTimeout(r, 50));
  }
}

describe('recover.html (built bundle)', () => {
  it('is a single static file with a no-network CSP and no external references', () => {
    const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? '';
    expect(csp).toMatch(/^default-src 'none'; script-src 'sha256-[A-Za-z0-9+/=]+'; style-src 'sha256-[A-Za-z0-9+/=]+'/);
    expect(csp).not.toMatch(/unsafe|connect-src|https?:/);
    expect(html).not.toMatch(/<script[^>]+src=|<link[^>]+href=|https?:\/\//);
    expect(html).not.toMatch(/fetch\(|XMLHttpRequest|WebSocket|sendBeacon/);
  });

  it('opens the fixture backup through the UI: address, path, hint, words behind a reveal', async () => {
    const window = await loadPage();
    const doc = window.document;
    (doc.getElementById('pasted') as HTMLTextAreaElement).value = readFileSync(FIXTURE, 'utf8');
    (doc.getElementById('password') as HTMLInputElement).value = FIXTURE_PASSWORD;
    (doc.getElementById('open') as HTMLButtonElement).click();
    await waitFor(() => !(doc.getElementById('result') as HTMLElement).hidden);

    expect(doc.getElementById('address')!.textContent).toBe(FIXTURE_ADDRESS);
    expect(doc.getElementById('path')!.textContent).toBe("m/44'/501'/0'/0'");
    expect(doc.getElementById('keygen')!.textContent).toBe("solana-keygen pubkey 'prompt://?key=0/0'");
    const words = doc.getElementById('words') as HTMLOListElement;
    expect(words.hidden).toBe(true);
    (doc.getElementById('reveal') as HTMLButtonElement).click();
    expect(words.hidden).toBe(false);
    expect([...words.querySelectorAll('li')].map((li) => li.textContent).join(' ')).toBe(FIXTURE_MNEMONIC);
  });

  it('shows a wrong-password message and no result', async () => {
    const window = await loadPage();
    const doc = window.document;
    (doc.getElementById('pasted') as HTMLTextAreaElement).value = readFileSync(FIXTURE, 'utf8');
    (doc.getElementById('password') as HTMLInputElement).value = 'wrong';
    (doc.getElementById('open') as HTMLButtonElement).click();
    await waitFor(() => /Wrong password/.test(doc.getElementById('status')!.textContent ?? ''));
    expect((doc.getElementById('result') as HTMLElement).hidden).toBe(true);
  });
});

describe('recover-cli (built bundle)', () => {
  const run = (args: string[], input: string) =>
    spawnSync(process.execPath, [dist('recover-cli.mjs'), ...args], { input, encoding: 'utf8' });

  it('prints address and path, and the words only with --show-words', () => {
    const plain = run([FIXTURE, '--password-stdin'], FIXTURE_PASSWORD + '\n');
    expect(plain.status).toBe(0);
    expect(plain.stdout).toContain(`address: ${FIXTURE_ADDRESS}`);
    expect(plain.stdout).toContain("path:    m/44'/501'/0'/0'");
    expect(plain.stdout).not.toContain('legal winner');

    const shown = run([FIXTURE, '--password-stdin', '--show-words'], FIXTURE_PASSWORD);
    expect(shown.status).toBe(0);
    expect(shown.stdout).toContain('WARNING');
    expect(shown.stdout).toContain(`words:   ${FIXTURE_MNEMONIC}`);
  });

  it('exits 1 on a wrong password and 2 on bad usage', () => {
    const wrong = run([FIXTURE, '--password-stdin'], 'nope');
    expect(wrong.status).toBe(1);
    expect(wrong.stderr).toContain('decrypt_failed');
    expect(run([], '').status).toBe(2);
    expect(run([FIXTURE, '--bogus'], '').status).toBe(2);
  });
});
