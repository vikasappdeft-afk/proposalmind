#!/usr/bin/env node
// proposalmind: raw client notes in, approved requirements and proposal out, from a terminal.
//
//   proposalmind notes.md [--library ./past-work] [--out ./proposal-acme]
//
// Runs local-first through the Claude Code CLI (`claude -p`) on your own subscription.
// Every stage stops for you: [a]pprove, [e]dit in $EDITOR, or [s]end back with a reason.
// Approved stages are saved, so stopping and running again picks up where you left off.

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pipeline } from '../src/gate.ts';
import type { Review } from '../src/gate.ts';
import { stages, STAGE_NAMES } from '../src/stages.ts';
import { loadLibrary, retriever } from '../src/retrieve.ts';

const args = process.argv.slice(2);
const flag = (name: string, fallback: string) => {
  const i = args.indexOf(name);
  return i === -1 ? fallback : args[i + 1];
};
const notesFile = args.find((a) => !a.startsWith('--') && !['--library', '--out'].includes(args[args.indexOf(a) - 1]));
if (!notesFile) {
  console.error('usage: proposalmind notes.md [--library ./past-work] [--out ./proposal]');
  process.exit(1);
}
const out = flag('--out', './proposal');
const library = flag('--library', './past-work');
mkdirSync(out, { recursive: true });

const ask = async (system: string, prompt: string) =>
  execFileSync('claude', ['-p', prompt, '--append-system-prompt', system, '--max-turns', '1'],
    { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });

const rl = createInterface({ input: process.stdin, output: process.stdout });
const review = async (stage: string, draft: string, round: number): Promise<Review> => {
  console.log(`\n${'='.repeat(70)}\n${stage.toUpperCase()} (round ${round})\n${'='.repeat(70)}\n${draft}\n`);
  for (;;) {
    const choice = (await rl.question('[a]pprove, [e]dit, [s]end back? ')).trim().toLowerCase();
    if (choice === 'a') return { decision: 'approve' };
    if (choice === 's') return { decision: 'send-back', reason: await rl.question('What should change? ') };
    if (choice === 'e') {
      const tmp = join(tmpdir(), `proposalmind-${stage}.md`);
      writeFileSync(tmp, draft);
      spawnSync(process.env.EDITOR ?? 'nano', [tmp], { stdio: 'inherit' });
      return { decision: 'edit', output: readFileSync(tmp, 'utf8') };
    }
  }
};

const file = (stage: string) => join(out, `${STAGE_NAMES.indexOf(stage) + 1}-${stage}.md`);
const done = Object.fromEntries(STAGE_NAMES.filter((s) => existsSync(file(s))).map((s) => [s, readFileSync(file(s), 'utf8')]));
if (Object.keys(done).length) console.log(`Resuming: already approved ${Object.keys(done).join(', ')}`);

const retrieve = existsSync(library) ? retriever(loadLibrary(library)) : async () => [];
await pipeline(stages(ask), readFileSync(notesFile, 'utf8'), retrieve, review, done,
  (stage, output) => writeFileSync(file(stage), output));
rl.close();
console.log(`\nDone. Requirements: ${file('requirements')}\nProposal: ${file('proposal')}`);
