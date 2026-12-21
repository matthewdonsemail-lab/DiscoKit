// The ink story's shorthands: the tags in discoelysiumgame.ink name portraits,
// skills and check results by three letters.

// PORTRAIT: key → image in images/. To include other portraits, put them in the folder and add them here.
export const PORTRAITS: Record<string, string> = {
  kim: 'kim.jpg', // Kim goes first because he's first in all our hearts
  harry: 'harry.jpg',
  log: 'logic.jpg',
  enc: 'encyclopedia.jpg',
  rhe: 'rhetoric.jpg',
  dra: 'drama.jpg',
  con: 'conceptualization.jpg',
  vis: 'visualcalculus.jpg',
  vol: 'volition.jpg',
  inl: 'inlandempire.jpg',
  emp: 'empathy.jpg',
  aut: 'authority.jpg',
  esp: 'espritdecorps.jpg',
  sug: 'suggestion.jpg',
  end: 'endurance.jpg',
  pai: 'painthreshold.jpg',
  phy: 'physicalinstrument.jpg',
  ele: 'electrochemistry.jpg',
  shi: 'shivers.jpg',
  hal: 'halflight.jpg',
  han: 'handeyecoordination.jpg',
  per: 'perception.jpg',
  rea: 'reactionspeed.jpg',
  sav: 'savoirefaire.jpg',
  int: 'interfacing.jpg',
  com: 'composure.jpg',
};

// SPEAKER: skills and their shorthands, by attribute (the key is the CSS class).
// Add to or change these to add individual skills.
export const STORY_SKILLS: Record<string, Record<string, string>> = {
  int: {
    log: 'Logic',
    enc: 'Encyclopedia',
    rhe: 'Rhetoric',
    dra: 'Drama',
    con: 'Conceptualization',
    vis: 'Visual Calculus',
  },
  psy: {
    vol: 'Volition',
    inl: 'Inland Empire',
    emp: 'Empathy',
    aut: 'Authority',
    esp: 'Esprit de Corps',
    sug: 'Suggestion',
  },
  fys: {
    end: 'Endurance',
    pai: 'Pain Threshold',
    phy: 'Physical Instrument',
    ele: 'Electrochemistry',
    shi: 'Shivers',
    hal: 'Half Light',
  },
  mot: {
    han: 'Hand/Eye Coordination',
    per: 'Perception',
    rea: 'Reaction Speed',
    sav: 'Savoire Faire',
    int: 'Interfacing',
    com: 'Composure',
  },
};

// CHECK: difficulty-result, e.g. "med-suc".
export const CHECK_WORDS: Record<string, string> = {
  tri: 'Trivial',
  eas: 'Easy',
  med: 'Medium',
  cha: 'Challenging',
  for: 'Formidable',
  leg: 'Legendary',
  her: 'Heroic',
  god: 'Godly',
  imp: 'Impossible',
  suc: 'Success',
  fai: 'Failure',
};

// Inline markers in the story's text, and the HTML they become.
export const TEXT_MARKERS: [RegExp, string][] = [
  [/<end>/g, '</span>'],
  [/<name>/g, '<span class="name">'],
  [/<int>/g, '<span class="int">'],
  [/<psy>/g, '<span class="psy">'],
  [/<fys>/g, '<span class="fys">'],
  [/<mot>/g, '<span class="mot">'],
  [/<check>/g, '<span class="check">'],
  [/<task>/g, '<span class="task">'],
];
