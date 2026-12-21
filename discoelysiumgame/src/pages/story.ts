// The template's ink player: runs the compiled story (discoelysiumgame.ink, compiled to
// discoelysiumgame.json by vite.config.ts) in the #story column.
import { Story } from 'inkjs';
import storyContent from '../../discoelysiumgame.json';
import { query } from '../utils/dom.ts';
import { splitPropertyTag } from '../utils/ink.ts';
import { CHECK_WORDS, PORTRAITS, STORY_SKILLS, TEXT_MARKERS } from '../constants/story.ts';

// Create ink story from the content using inkjs
const story = new Story(storyContent);

// Global tags - those at the top of the ink file
// We support:
//  # theme: dark
//  # author: Your Name
const globalTags = story.globalTags;
if (globalTags) {
  for (const globalTag of globalTags) {
    const splitTag = splitPropertyTag(globalTag);

    // THEME: dark
    if (splitTag.property == 'theme') {
      document.body.classList.add(splitTag.val);
    }

    // author: Your Name
    else if (splitTag.property == 'author') {
      query('.byline').innerHTML = splitTag.val;
    }
  }
}

const storyContainer = query('#story');
const outerScrollContainer = query('.outerContainer');

const portrait = query('.photoContainer');
let portraitName = '';
const charPhoto = query('.charphoto');

// Kick off the start of the story!
continueStory(true);

// Main story processing function. Each time this is called it generates
// all the next content up as far as the next set of choices.
function continueStory(firstTime = false) {
  let delay = 0.0;

  // Don't over-scroll past new content
  const previousBottomEdge = firstTime ? 0 : contentBottomEdgeY();

  // Generate story text - loop through available content
  while (story.canContinue) {
    // Get ink to generate the next paragraph
    let paragraphText = story.Continue() ?? '';
    const tags = story.currentTags ?? [];
    let newInnerText = '';

    // Any special tags included with this line
    const customClasses: string[] = [];
    for (const tag of tags) {
      // Detect tags of the form "X: Y". Currently used for IMAGE and CLASS but could be
      // customised to be used for other things too.
      const splitTag = splitPropertyTag(tag);

      // IMAGE: src
      if (splitTag.property == 'IMAGE') {
        const imageElement = document.createElement('img');
        imageElement.src = splitTag.val;
        showAfter(delay, imageElement);
        delay += 200.0;
      }

      // CLASS: className (used mainly for CLASS: task)
      else if (splitTag.property == 'CLASS') {
        customClasses.push(splitTag.val);
      }

      //SPEAKER: speaker
      else if (splitTag.property == 'SPEAKER') {
        let speaker = '<span class="name">' + splitTag.val + '</span> ';

        // If it's a skill:
        for (const cls in STORY_SKILLS) {
          const name = STORY_SKILLS[cls]?.[splitTag.val];
          if (name) {
            speaker = '<span class="' + cls + '">' + name + '</span> ';
          }
        }
        if (newInnerText) {
          // This checks if there's a CHECK in play
          newInnerText = speaker + newInnerText;
        } else {
          newInnerText = speaker + '— ' + paragraphText;
        }
        // The template reused its tag loop's counter for the skill loop above, which
        // ended the tag loop here: tags after SPEAKER on a line are ignored. Kept as it was.
        break;
      }

      //CHECK: che-ckk
      else if (splitTag.property == 'CHECK') {
        const diff = CHECK_WORDS[splitTag.val.split('-')[0] ?? ''];
        const succ = CHECK_WORDS[splitTag.val.split('-')[1] ?? ''];
        newInnerText = '<span class="check">[' + diff + ': ' + succ + ']</span> — ' + paragraphText;
      }

      //PORTRAIT: portrait
      else if (splitTag.property == 'PORTRAIT') {
        portraitName = splitTag.val;
        charPhoto.innerHTML = "<img src='images/" + PORTRAITS[portraitName] + "' alt = 'Portrait of speaker.'>";
        // so that it doesn't flash between images
        setTimeout(function () {
          portrait.style.display = 'flex';
        }, 10.0);
      }

      // CLEAR - removes all existing content.
      // RESTART - clears everything and restarts the story from the beginning
      else if (tag == 'CLEAR' || tag == 'RESTART') {
        removeAll('p');
        removeAll('img');

        // Comment out this line if you want to leave the header visible when clearing
        setVisible('.header', false);
        firstTime = true;

        if (tag == 'RESTART') {
          restart();
          return;
        }
      }
    }

    // Create paragraph element (initially hidden)
    const paragraphElement = document.createElement('p');
    if (newInnerText) {
      paragraphText = newInnerText;
    }

    // Logic that adds classes to text based on flags in ink
    for (const [marker, html] of TEXT_MARKERS) paragraphText = paragraphText.replace(marker, html);

    paragraphElement.innerHTML = paragraphText;
    storyContainer.appendChild(paragraphElement);

    // Logic specific to YOU choices
    const first_paragraph = query('p:not(.greyed)');
    if (first_paragraph.innerHTML.includes('<you>')) {
      paragraphElement.classList.add('you');
      paragraphElement.classList.add('greyed');

      // This automatically removes [] from choices; comment out if not desired.
      let newtext = first_paragraph.innerHTML.replace(/\[/g, '');
      newtext = newtext.replace(/\]/g, '');
      first_paragraph.innerHTML = newtext;
    }

    // Add any custom classes derived from ink tags
    for (const cls of customClasses) paragraphElement.classList.add(cls);
    // Fade in paragraph after a short delay
    showAfter(delay, paragraphElement);
    delay += 100.0;
  }

  // Create HTML choices from ink choices
  story.currentChoices.forEach(function (choice) {
    // Create paragraph with anchor element
    const choiceParagraphElement = document.createElement('p');

    // Logic that adds classes to choices based on flags in ink
    if (choice.text.includes('▸')) {
      choiceParagraphElement.classList.add('continue');
      choice.text = 'CONTINUE ▸';
    } else if (choice.text.includes('■')) {
      choiceParagraphElement.classList.add('continue');
      choice.text = 'END ■';
    } else if (choice.text.includes('<locked>')) {
      choiceParagraphElement.classList.add('locked');
      choiceParagraphElement.classList.add('choice');
      const textArray = choice.text.split('[');
      const textPartOne = textArray[0];
      const textPartTwo = textArray[1]!.split(']')[1];
      choice.text = textPartOne + '[Locked]' + textPartTwo;
    } else if (choice.text.includes('<red>')) {
      choiceParagraphElement.classList.add('red');
      choiceParagraphElement.classList.add('choice');
    } else if (choice.text.includes('<white>')) {
      choiceParagraphElement.classList.add('white');
      choiceParagraphElement.classList.add('choice');
    } else if (choice.text.includes('<read>')) {
      choiceParagraphElement.classList.add('read');
      choiceParagraphElement.classList.add('choice');
    } else {
      choiceParagraphElement.classList.add('choice');
    }

    choiceParagraphElement.innerHTML = `<a href='#'>${choice.text}</a>`;
    storyContainer.appendChild(choiceParagraphElement);

    // Fade choice in after a short delay
    showAfter(delay, choiceParagraphElement);
    delay += 1.0;

    // Click on choice
    const choiceAnchorEl = query('a', choiceParagraphElement);
    choiceAnchorEl.addEventListener('click', function (event) {
      // Don't follow <a> link
      event.preventDefault();

      //This is the code that makes the previous paragraphs grey out
      for (const element of document.querySelectorAll('p')) {
        element.classList.add('greyed');
      }

      // Remove all existing choices
      removeAll('p.continue');
      removeAll('p.choice');

      // Remove the portrait
      portrait.style.display = 'none';

      // Tell the story where to go next
      story.ChooseChoiceIndex(choice.index);

      // Aaand loop
      continueStory();
    });
  });

  // Extend height to fit
  // We do this manually so that removing elements and creating new ones doesn't
  // cause the height (and therefore scroll) to jump backwards temporarily.
  storyContainer.style.height = contentBottomEdgeY() + 'px';

  if (!firstTime) scrollDown(previousBottomEdge);
  else outerScrollContainer.scrollTo(0, 0);
}

function restart() {
  story.ResetState();

  setVisible('.header', true);

  continueStory(true);

  outerScrollContainer.scrollTo(0, 0);
}

// -----------------------------------
// Various Helper functions
// -----------------------------------

// Fades in an element after a specified delay
function showAfter(delay: number, el: HTMLElement) {
  el.classList.add('hide');
  setTimeout(function () {
    el.classList.remove('hide');
  }, delay);
}

// Scrolls the page down, but no further than the bottom edge of what you could
// see previously, so it doesn't go too far.
function scrollDown(previousBottomEdge: number) {
  // Line up top of screen with the bottom of where the previous content ended
  let target = previousBottomEdge;

  // Can't go further than the very bottom of the page
  const limit = outerScrollContainer.scrollHeight - outerScrollContainer.clientHeight;
  if (target > limit) target = limit;

  const start = outerScrollContainer.scrollTop;

  const dist = target - start;
  const duration = 300 + (300 * dist) / 100;
  let startTime: number | null = null;
  function step(time: number) {
    if (startTime == null) startTime = time;
    const t = (time - startTime) / duration;
    const lerp = 3 * t * t - 2 * t * t * t; // ease in/out
    outerScrollContainer.scrollTo(0, (1.0 - lerp) * start + lerp * target);
    if (t < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

// The Y coordinate of the bottom end of all the story content, used
// for growing the container, and deciding how far to scroll.
function contentBottomEdgeY() {
  const bottomElement = storyContainer.lastElementChild as HTMLElement | null;
  return bottomElement ? bottomElement.offsetTop + bottomElement.offsetHeight : 0;
}

// Remove all elements that match the given selector. Used for removing choices after
// you've picked one, as well as for the CLEAR and RESTART tags.
function removeAll(selector: string) {
  for (const el of storyContainer.querySelectorAll(selector)) el.remove();
}

// Used for hiding and showing the header when you CLEAR or RESTART the story respectively.
function setVisible(selector: string, visible: boolean) {
  for (const el of storyContainer.querySelectorAll(selector)) {
    if (!visible) el.classList.add('invisible');
    else el.classList.remove('invisible');
  }
}
