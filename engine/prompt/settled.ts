// What's settled in a thread: the facts and his positions and decisions that a turn has
// established, kept so later turns build on them instead of arguing them again; and what's
// already been put to him, so the same facts and the same advice don't come back every turn.
// The plan adds to it under WHAT'S SETTLED (and corrects an item with "CORRECTS #n:").
// Pure: on a computer and in a browser.
import { sectionOf } from './cast.ts';

export interface SettledItem {
  text: string;
  turn: number; // the player's turn in the thread it was settled on
}

export interface Settled {
  items: SettledItem[];
  // What the last few turns already put to him: their facts and their advice.
  said: { turn: number; facts: string; help: string }[];
  // What he's asked for that isn't done yet, in his terms (older threads have none).
  owed?: string[];
}

export const emptySettled = (): Settled => ({ items: [], said: [] });

const SAID_KEPT = 4;

// What the thinking pass (and the writer) is told before anything else.
export function settledForPrompt(s: Settled | null | undefined): string {
  const st = s ?? emptySettled();
  const items = st.items.length
    ? `WHAT'S SETTLED in this thread (facts, and his positions and decisions, established earlier). Build on these; never argue them again, and never recommend against one of his positions unless he asks you to reconsider it:\n${st.items.map((x, i) => `#${i + 1} (turn ${x.turn}) ${x.text}`).join('\n')}`
    : '';
  const said = st.said.length
    ? `ALREADY PUT TO HIM in the last turns (don't give him these facts or this advice again; only what's new; anything there about what his own tools can't do may have been wrong, so go by what a command shows now):\n${st.said.map((x) => `turn ${x.turn}:\n  facts: ${x.facts.replace(/\s+/g, ' ').slice(0, 900)}\n  advice: ${x.help.replace(/\s+/g, ' ').slice(0, 400)}`).join('\n')}`
    : '';
  const owed = st.owed?.length
    ? `STILL OWED: he asked for these and hasn't got them. Do them this turn, with the tools, unless he's plainly talking about something else; don't make him ask again:\n${st.owed.map((x) => `- ${x}`).join('\n')}`
    : '';
  return [items, said, owed].filter(Boolean).join('\n\n');
}

// After the plan: its new settled items (and corrections) go in, and its facts and advice
// are kept as already said. Returns the new state and the items added this turn.
export function updateSettled(s: Settled | null | undefined, plan: string, turn: number): { settled: Settled; added: string[] } {
  const st = s ?? emptySettled();
  const items = [...st.items];
  const added: string[] = [];
  const lines = sectionOf(plan, "WHAT'S SETTLED")
    .split('\n')
    .map((l) => l.replace(/^\s*[-*•·]\s*/, '').trim())
    .filter((l) => l && !/^none\b/i.test(l));
  const drop = new Set<number>();
  for (const l of lines) {
    const fix = l.match(/^CORRECTS\s*#(\d+)\s*[:—–-]\s*(.+)$/i);
    const text = (fix ? fix[2] : l).trim();
    if (fix) drop.add(Number(fix[1]) - 1);
    if (!text || items.some((x) => x.text.toLowerCase() === text.toLowerCase())) continue;
    items.push({ text: text.slice(0, 400), turn });
    added.push(text);
  }
  const kept = items.filter((_, i) => !drop.has(i));
  const facts = sectionOf(plan, "WHAT'S TRUE");
  const help = sectionOf(plan, 'WHAT WOULD HELP');
  const said = facts || help ? [...st.said, { turn, facts, help }].slice(-SAID_KEPT) : st.said;
  // The whole list each time; a plan without the heading leaves it as it was.
  const owing = sectionOf(plan, 'STILL OWED');
  const owed = !owing ? (st.owed ?? []) : owing.split('\n').map((l) => l.replace(/^\s*[-*•·]\s*/, '').trim()).filter((l) => l && !/^\(?none\b/i.test(l)).slice(0, 8).map((l) => l.slice(0, 300));
  return { settled: { items: kept, said, owed }, added };
}
