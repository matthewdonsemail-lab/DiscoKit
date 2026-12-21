// Volume panel, bottom left: overall, ambience and effects. Out of the way until
// wanted; the life page adds its sound, restart and character links to it.
import { isMuted, setMuted, setVolume, volumes, whenMuteChanges, type Channel } from './mixer.ts';
import { addStyle } from '../utils/dom.ts';

const CHANNELS: Channel[] = ['master', 'ambience', 'effects'];

const panel = document.createElement('div');
panel.id = 'lifevolume';
panel.innerHTML = CHANNELS.map((k) => `
  <label><span>${k === 'master' ? 'volume' : k}</span><input type="range" min="0" max="1" step="0.01" data-k="${k}"></label>`).join('');
addStyle(`
  #lifevolume { position: fixed; left: 18px; bottom: 16px; z-index: 3; display: flex; flex-direction: column; gap: 6px; padding: 10px 14px 12px; background: rgba(14,12,11,.82); border-left: 3px solid #be3c1c; font: 10pt 'Geologica', sans-serif; letter-spacing: 2px; text-transform: uppercase; color: #8b8576; }
  #lifevolume label { display: flex; align-items: center; gap: 10px; cursor: pointer; }
  #lifevolume span { width: 74px; }
  #lifevolume input { width: 120px; accent-color: #be3c1c; cursor: pointer; }
  #lifevolume.muted input { opacity: .35; }
  /* Out of the way until wanted: invisible in its corner, it fades in under the mouse
     (or while a slider has focus) and fades back out when the mouse leaves. */
  #lifevolume { opacity: 0; transform: translateY(6px); transition: opacity .35s ease .4s, transform .35s ease .4s; }
  #lifevolume:hover, #lifevolume:focus-within { opacity: 1; transform: none; transition-delay: 0s; }
`);
document.body.appendChild(panel);

const channelOf = (el: HTMLElement) => el.dataset.k as Channel | undefined;

function syncPanel() {
  panel.classList.toggle('muted', isMuted());
  panel.querySelectorAll('input').forEach((i) => {
    const k = channelOf(i);
    if (k) i.value = String(volumes[k]);
  });
}
whenMuteChanges(syncPanel);

panel.addEventListener('input', (e) => {
  const input = e.target as HTMLInputElement;
  const k = channelOf(input);
  if (!k) return;
  if (k === 'master' && isMuted()) setMuted(false);
  setVolume(k, Number(input.value));
});
syncPanel();
