import { parseArgs } from './cli';
import { prepare } from './prepare';
import { run } from './run-cmd';
import { report } from './report-cmd';
import { score } from './score-cmd';

const USAGE = `Usage: tsx src/main.ts <prepare|run|score|report> [options]
  prepare  [--seed 1] [--dishes 80] [--views-dishes 20] [--concurrency 4]
  run      [--models a,b] [--budget 10] [--concurrency 4] [--locale en] [--estimate-only] [--refresh-prices]
  score
  report   (writes bench/report/ from the cached results; no network, no key)`;

const [command, ...rest] = process.argv.slice(2);
try {
  const args = parseArgs(rest);
  if (command === 'prepare') await prepare(args);
  else if (command === 'run') await run(args);
  else if (command === 'score') await score();
  else if (command === 'report') await report();
  else {
    console.error(USAGE);
    process.exitCode = 1;
  }
} catch (e) {
  console.error(`Error: ${(e as Error).message}`);
  process.exitCode = 1;
}
