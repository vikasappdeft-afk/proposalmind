// The gate every stage passes through: the stage drafts, a person decides, and only approved
// (or edited) output moves on. A send-back reruns the stage with the reviewer's reason.

export type Review =
  | { decision: 'approve' }
  | { decision: 'edit'; output: string }
  | { decision: 'send-back'; reason: string };

export type Stage = {
  name: string;
  /** What the stage needs to do, given the previous stage's approved output. */
  run(input: string, context: string[]): Promise<string>;
};

export type Retrieve = (query: string) => Promise<string[]>;
export type Reviewer = (stage: string, draft: string, round: number) => Promise<Review>;

export const MAX_ROUNDS = 5;

export async function gated(stage: Stage, input: string, retrieve: Retrieve, review: Reviewer): Promise<string> {
  let feedback: string[] = [];
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    const context = [...(await retrieve(`${stage.name}\n${input.slice(0, 2000)}`)), ...feedback];
    const draft = await stage.run(input, context);
    const verdict = await review(stage.name, draft, round);
    if (verdict.decision === 'approve') return draft;
    if (verdict.decision === 'edit') return verdict.output;
    feedback = [...feedback, `The reviewer sent round ${round} back: ${verdict.reason}`];
  }
  throw new Error(`"${stage.name}" was sent back ${MAX_ROUNDS} times; stopping so a person can step in`);
}

/** Run every stage in order. `done` holds outputs already approved, so a run can resume. */
export async function pipeline(stages: Stage[], rawInput: string, retrieve: Retrieve, review: Reviewer,
  done: Record<string, string> = {}, onApproved: (stage: string, output: string) => void = () => {}) {
  let input = rawInput;
  const outputs: Record<string, string> = {};
  for (const stage of stages) {
    const output = done[stage.name] ?? await gated(stage, input, retrieve, review);
    if (!(stage.name in done)) onApproved(stage.name, output);
    outputs[stage.name] = output;
    input = output;
  }
  return outputs;
}
