// Playing a turn: what you said (or picked) goes to /api/turn, and its stream
// comes back one event per line: the roll, who's weighed and who will speak, each
// voice the moment it's written and its audio when ready, any thought, then the
// options. Each is queued so they show one after another.
import { show, state, story } from './column.ts';
import { go } from './chatBar.ts';
import { showRoll, stripRest, stripSpin } from './checks.ts';
import { enqueue, setSkipSpeech } from './reveal.ts';
import { checkLabel, dimOld, isCheck, line, renderOptions, renderTurn, thoughtLine, voiceLine } from './lines.ts';
import { setMood, pulse } from '../../fx/prism.ts';
import { clearTint } from '../../fx/checkfx.ts';
import { play, speakLine, playThought, type SoundSet } from '../../audio/index.ts';
import { attrColor } from '../../constants/attributes.ts';
import { AUDIO_WAIT, RESULT_AFTER } from '../../constants/checks.ts';
import { readTime } from '../../utils/dice.ts';
import { esc } from '../../utils/html.ts';
import { query } from '../../utils/dom.ts';
import type { Option, Speaker, TurnEvent, TurnRequest } from '../../types/life.ts';

// Picking an option plays it as your turn.
export const pickOption = (o: Option) => { send({ option: o }); };

export async function send(body: TurnRequest) {
  state.live = true;
  story.querySelectorAll('p.choice.life').forEach((p) => p.remove());
  dimOld();
  const o = body.option;
  document.getElementById('liferoll')?.remove();
  clearTint(); // the last result's tint fades as you pick again
  const pickedAt = performance.now();
  if (isCheck(o) && o.id) show(`skills/${o.id}.png`, o.cls); // the beats: portrait up 0.1 s after the pick
  if (isCheck(o)) stripSpin();
  if (isCheck(o)) line(`${checkLabel(o)} ${esc(o.text)}`, 'you greyed');
  else renderTurn({ who: 'You', text: body.say ?? o?.text ?? '' });
  // While the turn is written: who's being weighed, who will speak, and what's happening.
  setMood('thinking');
  const wait = line('<span class="faces"></span><span class="row"><i class="spin"></i><span class="stage">The voices stir…</span></span>', 'life-wait life-think');
  // Each new stage writes itself in over the last, with a typewriter strike.
  const stage = (html: string, sound: SoundSet | null = 'line') => {
    const el = query('.stage', wait);
    el.innerHTML = html;
    el.classList.remove('fresh');
    void el.offsetWidth; // restart the write-in
    el.classList.add('fresh');
    if (sound) play(sound, { volume: 0.5 });
  };
  let speaking: Speaker[] = [];
  // While they write: keys strike now and then, quieter than your own typing.
  let keys: ReturnType<typeof setTimeout> | undefined;
  const keysOn = () => { keysOff(); const strike = () => { play('type', { volume: 0.35 }); keys = setTimeout(strike, 180 + Math.random() * 650); }; keys = setTimeout(strike, 400); };
  const keysOff = () => { clearTimeout(keys); keys = undefined; };
  const faceOf = (id: string) => wait.querySelector(`.faces img[data-id="${id}"]`);
  go.disabled = true;
  try {
    // The server streams one line per event: the roll, each voice the moment it's written, then the options.
    const res = await fetch('/api/turn', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.body) throw new TypeError('The turn came back empty');
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = '';
    // Each voice's line, spoken. Its audio may come before or after its turn to show:
    // the line waits for it (up to AUDIO_WAIT), speaks it through, then the next comes.
    const audio: (string | null | undefined)[] = [];
    const lines: HTMLElement[] = [];
    const arrived: ((url: string | null) => void)[] = [];
    const ready = (i: number): Promise<string | null> => audio[i] !== undefined ? Promise.resolve(audio[i] ?? null) : new Promise((ok) => {
      arrived[i] = ok;
      setTimeout(() => ok(null), AUDIO_WAIT);
    });
    let voices = 0;
    const handle = (ev: TurnEvent) => {
      if (ev.type === 'error') return line(`Something went wrong: ${esc(ev.error)}`, 'life-wait');
      if (ev.type === 'thinking') {
        const named = (list: Speaker[]) => list.map((x) => `<span class="${x.cls}">${esc(x.name)}</span>`);
        const join = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0] ?? '');
        if (ev.stage === 'ranked') {
          const { ranking, speakers } = ev;
          speaking = speakers;
          const on = new Set(speakers.map((x) => x.id));
          query('.faces', wait).innerHTML = ranking
            .map((r, k) => `<img src="skills/${r.id}.png" alt="${esc(r.name)}" title="${esc(r.name)} · ${r.score}" data-id="${r.id}" data-on="${on.has(r.id) ? 1 : ''}" style="--c:${attrColor(r.cls) ?? '#8b8576'};--k:${k}">`)
            .join('');
          // The skills turn over one by one, a tick each; then the speakers step forward.
          ranking.forEach((r, k) => play('tick', { volume: 0.3, delay: k * 0.06 }));
          setTimeout(() => {
            wait.querySelectorAll('.faces img[data-on="1"]').forEach((img) => img.classList.add('on'));
            play('voice', { volume: 0.6 });
            pulse(0.45, speakers[0]?.cls);
            stage(`${join(named(speakers))} ${speakers.length > 1 ? 'step' : 'steps'} forward. The others listen.`, null);
          }, ranking.length * 60 + 250);
        }
        if (ev.stage === 'remembered') stage(ev.count ? `Turning over ${ev.count} of your messages about this…` : 'Nothing in your messages about this. Going on instinct…');
        if (ev.stage === 'writing') { setMood('writing'); wait.classList.add('writing'); stage(`${join(named(speaking))} ${speaking.length > 1 ? 'are' : 'is'} finding the words…`); keysOn(); }
      }
      if (ev.type === 'check') {
        const c = ev.check;
        const hold = Math.max(0, pickedAt + RESULT_AFTER - performance.now());
        enqueue(() => {
          play('roll');
          setMood('check');
          setTimeout(() => {
            showRoll(c);
            play(c.success ? 'success' : 'failure');
            pulse(1, c.success ? '#3fbf8a' : '#e0612a');
            setTimeout(() => setMood('thinking'), 1800);
          }, hold);
        }, hold + 2600);
      }
      if (ev.type === 'voice') {
        const v = ev.voice;
        const i = voices++;
        enqueue(async () => {
          keysOff();
          // Click or Space moves on, whether it's still waiting for its voice or speaking.
          const cut = new Promise<void>((ok) => setSkipSpeech(ok)).then(() => 'cut' as const);
          // Until its voice is ready the line waits, and the block says who's about to speak.
          let url: string | null | undefined = audio[i];
          if (url === undefined) {
            wait.classList.add('voicing');
            faceOf(v.id)?.classList.add('next');
            stage(`<span class="${v.cls}">${esc(v.skill)}</span> clears its throat…`, null);
            url = await Promise.race([ready(i), cut]);
            faceOf(v.id)?.classList.remove('next');
            wait.classList.remove('voicing');
          }
          // Then the line and its voice together, and the painting answers it.
          setMood('speaking');
          pulse(0.7, v.cls);
          const p = voiceLine(v, v.id === o?.id && !!o?.skill);
          lines[i] = p;
          story.insertBefore(p, wait); // keep the block last while more voices come
          if (url && url !== 'cut') {
            p.dataset.audio = url;
            await Promise.race([speakLine(url), cut]);
          } else if (!url) await Promise.race([new Promise((ok) => setTimeout(ok, readTime(v.text))), cut]); // no voice: time to read it
          setSkipSpeech(null);
        }, 500); // a breath after it's spoken
      }
      if (ev.type === 'audio') {
        audio[ev.index] = ev.url;
        const said = lines[ev.index];
        if (ev.url && said) said.dataset.audio = ev.url;
        arrived[ev.index]?.(ev.url);
      }
      if (ev.type === 'thought') {
        const t = ev.thought;
        enqueue(() => {
          const p = thoughtLine(ev.stage, t.name, t.text, t.effects);
          story.insertBefore(p, wait);
          playThought(t.id);
          pulse(0.8, '#cfe8e2');
        }, 2600);
      }
      if (ev.type === 'options') {
        const options = ev.options ?? [];
        enqueue(() => { wait.remove(); renderOptions(options, pickOption); }, 0, true);
      }
    };
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += value;
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const raw = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (raw) handle(JSON.parse(raw) as TurnEvent);
      }
    }
    await enqueue(() => { keysOff(); wait.remove(); }, 0, true);
  } catch (e) {
    wait.remove();
    line(`Something went wrong: ${esc((e as Error).message)}`, 'life-wait');
  } finally {
    go.disabled = false;
    stripRest(); // never left spinning if no result came
    keysOff();
    setMood('idle');
  }
}
