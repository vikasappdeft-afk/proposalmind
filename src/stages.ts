// The six stages from raw client input to a proposal. Each one is a focused prompt with a fixed
// output shape, so the same input always produces the same structure.

import type { Stage } from './gate.ts';

export type Ask = (system: string, prompt: string) => Promise<string>;

const RULES = `Write in plain, client-friendly English. Do not invent facts, prices, dates or names that are not in
the input or the reference material; where something is unknown, write it as an open question.
Return Markdown only, with exactly the headings asked for.`;

const SPECS: { name: string; task: string; headings: string[] }[] = [
  { name: 'intake', task: 'Turn the raw client input (call notes, chats, half specs) into a clean brief.',
    headings: ['Client and context', 'What they want', 'Why now', 'Constraints mentioned', 'Unclear or contradictory'] },
  { name: 'requirements', task: 'Write a requirements catalogue from the brief. Give each requirement an ID (FR-1, FR-2, NFR-1) and acceptance criteria a client could check.',
    headings: ['Functional requirements', 'Non-functional requirements', 'Out of scope'] },
  { name: 'questions', task: 'List the questions that block a firm estimate and the assumptions we will make if they stay unanswered.',
    headings: ['Questions for the client', 'Assumptions'] },
  { name: 'estimate', task: 'Break the work into modules against the requirement IDs, with a low and high estimate in hours each, and a total range.',
    headings: ['Work breakdown', 'Total range', 'What moves the estimate'] },
  { name: 'risks', task: 'Name the delivery risks with likelihood, impact and how we would reduce each.',
    headings: ['Risks', 'Dependencies on the client'] },
  { name: 'proposal', task: 'Write the client-facing proposal from everything approved so far.',
    headings: ['Summary', 'What we will build', 'How we will work', 'Timeline and estimate', 'Assumptions', 'Next steps'] },
];

export const STAGE_NAMES = SPECS.map((s) => s.name);

export function stages(ask: Ask): Stage[] {
  return SPECS.map((spec) => ({
    name: spec.name,
    async run(input: string, context: string[]) {
      const system = `${RULES}\n\nTask: ${spec.task}\nHeadings, in this order: ${spec.headings.map((h) => `## ${h}`).join(', ')}`;
      const prompt = [
        context.length ? `# Reference material and reviewer notes\n${context.join('\n\n---\n\n')}` : '',
        `# Input\n${input}`,
      ].filter(Boolean).join('\n\n');
      const out = (await ask(system, prompt)).trim();
      const missing = spec.headings.filter((h) => !out.includes(`## ${h}`));
      // A draft that skips a heading is not shown to a person: ask once more, naming what is missing.
      if (!missing.length) return out;
      const retry = (await ask(system, `${prompt}\n\n# Your last draft was missing: ${missing.join(', ')}`)).trim();
      return retry;
    },
  }));
}
