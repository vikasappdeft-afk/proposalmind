// Retrieval over past work: earlier proposals, rate cards, reference notes kept as Markdown files.
// Each file is split by heading; sections are ranked by term overlap weighted by rarity.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Retrieve } from './gate.ts';

type Section = { file: string; heading: string; text: string; terms: Set<string> };

const terms = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []);

export function loadLibrary(dir: string): Section[] {
  const sections: Section[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name.endsWith('.md')) {
        for (const part of readFileSync(p, 'utf8').split(/\n(?=#{1,3} )/)) {
          const heading = part.match(/^#{1,3} (.*)/)?.[1] ?? name;
          if (part.trim()) sections.push({ file: name, heading, text: part.trim(), terms: terms(part) });
        }
      }
    }
  };
  walk(dir);
  return sections;
}

export function retriever(sections: Section[], limit = 3): Retrieve {
  const df = new Map<string, number>();
  for (const s of sections) for (const t of s.terms) df.set(t, (df.get(t) ?? 0) + 1);
  return async (query: string) => {
    const q = terms(query);
    return sections
      .map((s) => ({ s, score: [...q].reduce((n, t) => n + (s.terms.has(t) ? Math.log(1 + sections.length / (df.get(t) ?? 1)) : 0), 0) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ s }) => `From ${s.file} (${s.heading}):\n${s.text.slice(0, 1500)}`);
  };
}
