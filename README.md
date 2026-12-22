<div align="center">

# ProposalMind

### From rough client notes to a client-ready proposal, through six gated agents

<img src="https://img.shields.io/badge/Multi--agent-6A1B9A?style=for-the-badge" alt="Multi-agent"> <img src="https://img.shields.io/badge/RAG-00897B?style=for-the-badge" alt="RAG"> <img src="https://img.shields.io/badge/Laravel-FF2D20?style=for-the-badge&logo=laravel&logoColor=white" alt="Laravel"> <img src="https://img.shields.io/badge/Inertia-1F2A44?style=for-the-badge" alt="Inertia"> <img src="https://img.shields.io/badge/Node.js%20CLI-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js CLI">

<sub>AI-native product · presales automation</sub>

</div>

---

## Overview

Presales work is slow because raw client input is messy: call notes, chat messages, half a spec. ProposalMind passes that input through six agents in sequence. Each stage produces something a person can read and approve, and nothing moves to the next stage until it is approved. The end result is a requirements document and a proposal ready to send.

A command-line version runs local-first on a Claude subscription, so a single engineer can produce a proposal from a terminal.

## The gated pipeline

```mermaid
flowchart LR
  IN["📝 Raw client input"] --> S1["Agent 1"]
  S1 --> G1{"✋ review"}
  G1 --> S2["Agent 2"]
  S2 --> G2{"✋ review"}
  G2 --> DOTS["· · ·"]
  DOTS --> S6["Agent 6"]
  S6 --> G6{"✋ review"}
  G6 --> OUT["📄 Requirements + proposal"]
```

## Highlights

- 🚦 **A gate at every stage:** a person approves, edits or sends back each stage's output.
- 📚 **Grounded with RAG:** past work and reference material inform each stage, so proposals stay consistent.
- 💻 **Two ways to run:** a web app (Laravel and Inertia) for the team, and a local-first CLI on a Claude subscription.
- 🔁 **Repeatable:** the same input gives the same structure every time, which makes proposals easy to compare.

## Samples

Selected modules and examples. Click to expand.

<details>
<summary><b>examples/gate.ts</b> · Simplified sketch of the gate pattern each stage follows</summary>

```ts
// Simplified sketch of the gate pattern every ProposalMind stage follows.

type StageResult<T> = { output: T; notes: string[] };
type Review<T> =
  | { decision: "approve" }
  | { decision: "edit"; output: T }
  | { decision: "send-back"; reason: string };

interface Stage<In, Out> {
  name: string;
  run(input: In, context: string[]): Promise<StageResult<Out>>;
}

export async function gated<In, Out>(
  stage: Stage<In, Out>,
  input: In,
  retrieve: (query: string) => Promise<string[]>,   // RAG over past work
  review: (r: StageResult<Out>) => Promise<Review<Out>>,
): Promise<Out> {
  let feedback: string[] = [];
  for (;;) {
    const context = [...(await retrieve(stage.name)), ...feedback];
    const result = await stage.run(input, context);
    const verdict = await review(result);            // a person decides
    if (verdict.decision === "approve") return result.output;
    if (verdict.decision === "edit") return verdict.output;
    feedback = [`Reviewer sent this back: ${verdict.reason}`];
  }
}
```

</details>

## Run it

Node.js 22.6+ and the Claude Code CLI, signed in to your own subscription. This repository holds the CLI version.

```bash
node --experimental-strip-types bin/proposalmind.ts examples/notes.md --library examples/past-work --out ./proposal
npm test
```

Each stage stops for you to approve, edit or send back. Approved stages are saved, so a second run resumes.

---

<div align="center">

<sub>This repository holds the core design, documentation and selected modules. The full system runs in a private repository.</sub><br>
<sub>Built by <a href="https://github.com/vikasappdeft-afk">Vikas Kumawat</a> · AI Innovation and Engineering Lead</sub>

</div>
