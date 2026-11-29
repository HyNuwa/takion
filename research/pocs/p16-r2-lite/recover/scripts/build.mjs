// Builds dist/recover.html (single static file, inline script and style, strict CSP) and
// dist/recover-cli.mjs from the same core code. Prints SHA-256 / SRI values for publication.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// Optional overrides (used by tests): --assets <dir with template+css> --out <dir>.
const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const assets = arg('--assets', join(root, 'src'));
const dist = arg('--out', join(root, 'dist'));
// Normalise line endings so the published hash does not depend on the git checkout (CRLF vs LF).
const readText = (file) => readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
mkdirSync(dist, { recursive: true });

const common = { bundle: true, minify: true, legalComments: 'none', target: 'es2022', logLevel: 'warning' };

const ui = await build({
  ...common,
  entryPoints: [join(root, 'src/recover-ui.ts')],
  format: 'iife',
  platform: 'browser',
  write: false,
});
const script = ui.outputFiles[0].text.replace(/\r\n?/g, '\n').replace(/<\/script/gi, '<\\/script');
const style = readText(join(assets, 'recover.css'));
const sha256b64 = (s) => createHash('sha256').update(s, 'utf8').digest('base64');

const csp = [
  "default-src 'none'",
  `script-src 'sha256-${sha256b64(script)}'`,
  `style-src 'sha256-${sha256b64(style)}'`,
  "form-action 'none'",
  "base-uri 'none'",
].join('; ');

const html = readText(join(assets, 'recover.template.html'))
  .replace('__CSP__', csp)
  .replace('/*__STYLE__*/', () => style)
  .replace('/*__SCRIPT__*/', () => script);
writeFileSync(join(dist, 'recover.html'), html);

await build({
  ...common,
  entryPoints: [join(root, 'src/cli.ts')],
  format: 'esm',
  platform: 'node',
  outfile: join(dist, 'recover-cli.mjs'),
  banner: { js: '#!/usr/bin/env node' },
});

const fileHash = createHash('sha256').update(html).digest('hex');
writeFileSync(join(dist, 'recover.html.sha256'), `${fileHash}  recover.html\n`);
console.log(`dist/recover.html  ${(html.length / 1024).toFixed(1)} KiB  sha256=${fileHash}`);
console.log(`dist/recover-cli.mjs built`);
