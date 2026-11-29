import { benchScrypt } from '../src/index';

const result = await benchScrypt(Number(process.env.RUNS ?? 3), () => performance.now());
console.log(
  `scrypt N=${result.N} (2^${Math.log2(result.N)}) r=${result.r} p=${result.p} @noble/hashes on Node ${process.version}: ` +
    `runs=[${result.runsMs.map((m) => m.toFixed(0)).join(', ')}] ms, median=${result.medianMs.toFixed(0)} ms`,
);
