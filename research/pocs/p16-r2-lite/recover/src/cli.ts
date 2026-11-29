// r2lite-recover: Node CLI built from the same core code as recover.html. No network.
// Usage: r2lite-recover <backup.json> [--password-stdin] [--show-words]
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { BackupError, openBackupFile } from '../../core/src/backup';

const KEYGEN_HINT = "solana-keygen pubkey 'prompt://?key=0/0'";
const USAGE = 'Usage: r2lite-recover <backup.json> [--password-stdin] [--show-words]';

async function readPassword(fromStdin: boolean): Promise<string> {
  if (fromStdin || !process.stdin.isTTY) {
    const chunks: Buffer[] = [];
    for await (const c of process.stdin) chunks.push(c as Buffer);
    return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
  }
  // Interactive prompt with echo disabled.
  const rl = createInterface({ input: process.stdin, output: process.stderr, terminal: true });
  const out = rl as unknown as { _writeToOutput: (s: string) => void };
  process.stderr.write('Backup password: ');
  out._writeToOutput = () => {};
  const answer = await new Promise<string>((resolve) => rl.question('', resolve));
  rl.close();
  process.stderr.write('\n');
  return answer;
}

async function main(argv: string[]): Promise<number> {
  const flags = new Set(argv.filter((a) => a.startsWith('--')));
  const files = argv.filter((a) => !a.startsWith('--'));
  const unknown = [...flags].filter((f) => !['--password-stdin', '--show-words', '--help'].includes(f));
  if (flags.has('--help') || files.length !== 1 || unknown.length) {
    process.stderr.write(USAGE + '\n');
    return flags.has('--help') ? 0 : 2;
  }
  let text: string;
  try {
    text = readFileSync(files[0], 'utf8');
  } catch (e) {
    process.stderr.write(`Cannot read ${files[0]}: ${(e as Error).message}\n`);
    return 2;
  }
  const password = await readPassword(flags.has('--password-stdin'));
  try {
    const opened = await openBackupFile(text, password);
    process.stdout.write(`address: ${opened.address}\npath:    ${opened.path}\n`);
    process.stdout.write(`Check without this tool: ${KEYGEN_HINT}\n`);
    if (flags.has('--show-words')) {
      process.stdout.write(
        '\nWARNING: anyone who sees these 12 words controls the funds. Never type them into a website.\n',
      );
      process.stdout.write(`words:   ${opened.mnemonic}\n`);
    } else {
      process.stdout.write('Run again with --show-words to print the 12 recovery words.\n');
    }
    return 0;
  } catch (e) {
    if (e instanceof BackupError) {
      process.stderr.write(`Recovery failed: ${e.message}\n`);
      return 1;
    }
    throw e;
  }
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (e) => {
    process.stderr.write(String(e) + '\n');
    process.exit(1);
  },
);
