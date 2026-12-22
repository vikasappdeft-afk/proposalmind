import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gated, pipeline, MAX_ROUNDS } from '../src/gate.ts';
import type { Review, Stage } from '../src/gate.ts';
import { stages, STAGE_NAMES } from '../src/stages.ts';
import { loadLibrary, retriever } from '../src/retrieve.ts';

const noContext = async () => [];
const approve = async (): Promise<Review> => ({ decision: 'approve' });

// A stand-in model that writes every heading it is asked for, and records the prompts it saw.
function fakeModel(log: { system: string; prompt: string }[] = []) {
  return async (system: string, prompt: string) => {
    log.push({ system, prompt });
    const headings = [...system.matchAll(/## ([^,\n]+)/g)].map((m) => m[1].trim());
    return headings.map((h) => `## ${h}\nDraft for ${h}.`).join('\n\n');
  };
}

test('six stages run in order and each gets the previous approved output', async () => {
  const log: { system: string; prompt: string }[] = [];
  const outputs = await pipeline(stages(fakeModel(log)), 'Client wants a booking app', noContext, approve);
  assert.deepEqual(Object.keys(outputs), STAGE_NAMES);
  assert.equal(STAGE_NAMES.length, 6);
  assert.match(log[0].prompt, /Client wants a booking app/);
  assert.match(log[1].prompt, /## Client and context/);           // requirements stage sees the brief
  assert.match(outputs.proposal, /## Next steps/);
});

test('send-back reruns the stage with the reason; edit replaces the draft', async () => {
  const seen: string[][] = [];
  const stage: Stage = { name: 'estimate', run: async (_i, ctx) => { seen.push(ctx); return `draft ${seen.length}`; } };
  const verdicts: Review[] = [{ decision: 'send-back', reason: 'split QA out' }, { decision: 'edit', output: 'my version' }];
  const out = await gated(stage, 'reqs', noContext, async () => verdicts.shift()!);
  assert.equal(out, 'my version');
  assert.deepEqual(seen[1], ['The reviewer sent round 1 back: split QA out']);
});

test('a stage sent back too often stops for a person', async () => {
  const stage: Stage = { name: 'risks', run: async () => 'draft' };
  await assert.rejects(gated(stage, 'x', noContext, async () => ({ decision: 'send-back', reason: 'no' })),
    new RegExp(`sent back ${MAX_ROUNDS} times`));
});

test('approved stages are skipped on resume', async () => {
  const log: { system: string; prompt: string }[] = [];
  const approved: string[] = [];
  await pipeline(stages(fakeModel(log)), 'notes', noContext, approve,
    { intake: 'saved brief', requirements: 'saved reqs' }, (s) => approved.push(s));
  assert.equal(log.length, 4);
  assert.match(log[0].prompt, /saved reqs/);
  assert.deepEqual(approved, ['questions', 'estimate', 'risks', 'proposal']);
});

test('a draft missing a heading is redone before a person sees it', async () => {
  let calls = 0;
  const lazy = async (system: string) => {
    calls += 1;
    return calls === 1 ? '## Summary\nonly this' : fakeModel()(system, '');
  };
  const [intake] = stages(lazy);
  const out = await intake.run('notes', []);
  assert.equal(calls, 2);
  assert.match(out, /## Unclear or contradictory/);
});

test('retrieval ranks sections of past work by shared rare terms', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pm-'));
  mkdirSync(join(dir, 'proposals'));
  writeFileSync(join(dir, 'proposals', 'clinic.md'), '# Clinic booking app\nPatients book appointments; reminders by SMS.\n\n# Pricing\nFixed price per milestone.');
  writeFileSync(join(dir, 'rates.md'), '# Rate card\nHourly rates for design and development.');
  const find = retriever(loadLibrary(dir));
  const [best] = await find('estimate a booking app with appointment reminders');
  assert.match(best, /From clinic\.md \(Clinic booking app\)/);
  assert.deepEqual(await find('quantum blockchain'), []);
});
