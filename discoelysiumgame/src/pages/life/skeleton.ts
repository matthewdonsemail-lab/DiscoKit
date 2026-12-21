// The loading skeleton: the shape of the conversation, shimmering, pinned over the
// column (fixed, out of the flow) so nothing underneath moves while it shows.
import { story } from './column.ts';
import { sleep } from '../../utils/async.ts';

const bars = (widths: number[]) => widths.map((w) => `<i style="width:${w}%"></i>`).join('');

// Show the skeleton. The returned wipe() clears it away, bar by bar, and resolves when it's gone.
export function showSkeleton(): { wipe: () => Promise<void> } {
  const skeleton = document.createElement('div');
  skeleton.id = 'lifeskel';
  skeleton.innerHTML = [
    `<div class="life-skel"><i class="name"></i>${bars([96, 100, 88, 62])}</div>`,
    `<div class="life-skel"><i class="name"></i>${bars([100, 92, 70])}</div>`,
    `<div class="life-skel opts">${bars([90, 84])}<i class="white" style="width:100%"></i><i class="white" style="width:100%"></i></div>`,
  ].join('');
  const pinSkeleton = () => {
    const r = story.getBoundingClientRect();
    Object.assign(skeleton.style, { left: `${r.left}px`, width: `${r.width}px`, top: `${r.top}px`, height: `${r.height}px` });
  };
  pinSkeleton();
  addEventListener('resize', pinSkeleton);
  document.body.appendChild(skeleton);
  return {
    async wipe() {
      const skelBars = skeleton.querySelectorAll<HTMLElement>('i');
      skeleton.querySelectorAll('.life-skel').forEach((d) => d.classList.add('out'));
      skelBars.forEach((b, i) => b.style.setProperty('--d', `${i * 30}ms`));
      await sleep(350 + skelBars.length * 30);
      skeleton.remove();
      removeEventListener('resize', pinSkeleton);
    },
  };
}
