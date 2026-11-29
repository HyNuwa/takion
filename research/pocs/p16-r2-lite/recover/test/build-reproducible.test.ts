// The published recover.html hash must not depend on how git checked out the sources
// (CRLF on Windows with core.autocrlf, LF elsewhere).
import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

describe('recover build reproducibility', () => {
  it('produces byte-identical recover.html from CRLF and LF asset files', () => {
    const assets = mkdtempSync(join(tmpdir(), 'r2lite-crlf-assets-'));
    const out = mkdtempSync(join(tmpdir(), 'r2lite-crlf-out-'));
    for (const f of ['recover.template.html', 'recover.css']) {
      const lf = readFileSync(join(root, 'src', f), 'utf8').replace(/\r\n/g, '\n');
      writeFileSync(join(assets, f), lf.replace(/\n/g, '\r\n'));
    }
    const r = spawnSync(process.execPath, [join(root, 'scripts/build.mjs'), '--assets', assets, '--out', out], {
      encoding: 'utf8',
    });
    expect(r.status, r.stderr).toBe(0);
    const crlfBuild = readFileSync(join(out, 'recover.html'));
    const defaultBuild = readFileSync(join(root, 'dist/recover.html'));
    expect(crlfBuild.includes(0x0d)).toBe(false);
    expect(crlfBuild.equals(defaultBuild)).toBe(true);
    console.log('scratch:', assets, out);
  });
});
