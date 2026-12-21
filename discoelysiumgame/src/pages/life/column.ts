// The life column: your life is the game, so the template's demo story is hidden
// and this column takes its place. Also the speaker portrait, and scrolling.
import { setSkill } from '../../fx/prism.ts';
import { byId, query } from '../../utils/dom.ts';

const demo = byId('story');
demo.style.display = 'none';
export const story = document.createElement('div');
story.id = 'life';
story.className = 'container';
story.innerHTML = '<div class="header"><h1>Disco Elysium</h1><h2 class="byline">your life</h2></div>';
demo.after(story);
const photo = query('.photoContainer');
const charPhoto = query('.charphoto');

export const state = {
  // Scroll to new lines only once you're playing, never on load: the story's
  // CONTINUE at the top has to stay in view when the page opens.
  live: false,
  // While the saved history renders, the painting waits for the last speaker.
  quietLoad: false,
};

// The prism panel on the left shows whoever is speaking, in their attribute's colour.
export function show(portrait: string | null | undefined, cls?: string | null) {
  if (!portrait) return;
  setSkill({ portrait, cls: cls ?? undefined });
  charPhoto.innerHTML = `<img src="${portrait}" alt="Portrait of speaker.">`;
  photo.style.display = 'flex';
}

// Scroll the column itself to its end. Never scrollIntoView: that scrolls every
// ancestor too, the page included, and shoves the whole layout around.
export function toEnd(smooth: boolean) {
  story.scrollTo({ top: story.scrollHeight, behavior: smooth ? 'smooth' : 'instant' });
}
