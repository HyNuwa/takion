// Regenerates test/fixtures/backup-v1.json. Run from recover/: ../core/node_modules/.bin/tsx scripts/make-fixture.ts
// Test-only secrets: this mnemonic and password are public fixtures, never use them with funds.
import { writeFileSync } from 'node:fs';
import { createBackupFile } from '../../core/src/backup';

export const FIXTURE_MNEMONIC = 'legal winner thank year wave sausage worth useful legal winner thank yellow';
export const FIXTURE_PASSWORD = 'takion-fixture-password';

const file = await createBackupFile({
  mnemonic: FIXTURE_MNEMONIC,
  password: FIXTURE_PASSWORD,
  random: (n) => crypto.getRandomValues(new Uint8Array(n)),
  createdAt: new Date('2026-11-29T00:00:00.000Z'),
});
writeFileSync(new URL('../test/fixtures/backup-v1.json', import.meta.url), file + '\n');
console.log(file);
