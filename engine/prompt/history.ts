// The thread as SubQ sees it: the player's lines as user turns, each turn's voices as one
// assistant reply, the older ones cut to what the player said. Pure: on a computer and in a browser.
import { PLAYER } from '../config/player.ts';
import type { ChatMessage, Turn } from '../types/index.ts';

// Earlier turns as plain lines, so the reply format comes from the instruction, not from copying history.
export function threadMessages(turns: Turn[]): ChatMessage[] {
  const out: (ChatMessage | { role: 'assistant'; lines: { skill: string; text: string }[] })[] = [];
  for (const t of turns) {
    if (t.who === 'You') {
      const c = t.check && typeof t.check === 'object' ? ` [${t.check.skill} check, ${t.check.difficulty} ${t.check.target}: rolled ${t.check.total}, ${t.check.success ? 'success' : 'failure'}]` : '';
      out.push({ role: 'user', content: t.text + c });
    } else {
      const line = { skill: t.who, text: t.text };
      const last = out.at(-1);
      if (last && 'lines' in last) last.lines.push(line);
      else out.push({ role: 'assistant', lines: [line] });
    }
  }
  return out.map((m) => ('lines' in m ? { role: 'assistant', content: m.lines.map((l) => `${l.skill.toUpperCase()} — ${l.text}`).join('\n') } : m));
}

// The thread for SubQ: its last 30 exchanges word for word; before those, only what the player
// said, briefly, so the old lines' habits stop being copied into the new ones.
export function recentHistory(turns: Turn[]): ChatMessage[] {
  const yours = turns.map((t, i) => (t.who === 'You' ? i : -1)).filter((i) => i >= 0);
  const cut = yours.length > 30 ? yours[yours.length - 30] : 0;
  const older = turns.slice(0, cut).filter((t) => t.who === 'You').map((t) => `- ${t.text.slice(0, 200)}`);
  return [
    ...(older.length ? [{ role: 'system' as const, content: `Earlier in this thread ${PLAYER} said (the skills' answers left out on purpose, so as not to repeat them):\n${older.join('\n')}` }] : []),
    ...threadMessages(turns.slice(cut)),
  ];
}
