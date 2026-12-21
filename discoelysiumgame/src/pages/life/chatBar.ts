// The chat box: inline, always the last thing in the conversation, read like the
// last numbered option. And the sound, restart and character links, which live in
// the volume panel bottom left.
import { story } from './column.ts';
import { play, isMuted, setMuted } from '../../audio/index.ts';
import { query } from '../../utils/dom.ts';

export const bar = document.createElement('form');
bar.id = 'lifebar';
bar.innerHTML = `
  <div class="lifeopt"><textarea id="lifemsg" rows="1" placeholder="Say something yourself…"></textarea></div>
  <div class="lifeside">
    <button id="lifego" title="Say it (Enter)">Say ↵</button>
    <a href="#" id="lifemute" title="Sound on or off"></a>
    <a href="#" id="lifenew" title="Close this thread and start again from scratch">restart</a>
  </div>`;
story.appendChild(bar);
export const msg = query<HTMLTextAreaElement>('#lifemsg', bar);
export const go = query<HTMLButtonElement>('#lifego', bar);

// The input grows with what you type, one line to start.
export const grow = () => { msg.style.height = 'auto'; msg.style.height = `${msg.scrollHeight}px`; };
msg.addEventListener('input', grow);
msg.addEventListener('keydown', (e) => {
  if (e.key.length === 1 || e.key === 'Backspace') play('type');
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    bar.requestSubmit();
  }
});

// Sound and restart live in the bottom-left panel, with the volume sliders.
const panelLinks = document.createElement('div');
panelLinks.className = 'links';
const mute = query<HTMLAnchorElement>('#lifemute', bar);
const restart = query<HTMLAnchorElement>('#lifenew', bar);
panelLinks.append(mute, restart);
// Your character sheet: your skill levels from how you talk, and the thoughts in your cabinet.
panelLinks.append(Object.assign(document.createElement('a'), { href: '/character/', textContent: 'character', title: 'Your character: skill levels from your messages, editable' }));
document.getElementById('lifevolume')?.appendChild(panelLinks);
const muteLabel = () => { mute.textContent = isMuted() ? 'sound off' : 'sound on'; };
muteLabel();
mute.addEventListener('click', (e) => { e.preventDefault(); setMuted(!isMuted()); muteLabel(); });
restart.addEventListener('click', async (e) => {
  e.preventDefault();
  if (!confirm('Restart from scratch? This thread is kept in life.db but closed.')) return;
  play('restart');
  await fetch('/api/session/new', { method: 'POST' });
  location.reload();
});
