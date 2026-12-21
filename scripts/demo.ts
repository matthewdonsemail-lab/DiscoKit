// The demo: one evening's conversation with a made-up player, for screenshots
// (scripts/screenshots.ts, scripts/onboardingScreenshots.ts). Nobody's real messages.

export interface Speaker { id: string; name: string; cls: string }
const sk = (id: string, name: string, cls: string): Speaker => ({ id, name, cls });
export const LOGIC = sk('logic', 'Logic', 'int'), VOLITION = sk('volition', 'Volition', 'psy'), ELECTRO = sk('electrochemistry', 'Electrochemistry', 'fys');
export const EMPATHY = sk('empathy', 'Empathy', 'psy'), INLAND = sk('inlandempire', 'Inland Empire', 'psy'), ACES = { id: 'thought:aces_high', name: "Ace's High", cls: 'thought' };
const voice = (s: Speaker, check: string, text: string) => ({ kind: 'voice', who: s.name, id: s.id, cls: s.cls, check, text, audio: null });

const PLAN = `WHAT HE'S REALLY ASKING: Not why he stops projects -- whether he's the kind of person who never finishes anything.
WHAT'S TRUE:
- Four projects started since March: a budgeting app, a newsletter, a guitar course, a recipe site (his own messages, 3 Mar to 2 Dec).
- Each one stopped the week after the first person said 'cool, send me the link' (messages of 19 Apr, 2 Jul, 14 Sep).
- The newsletter had 41 subscribers when he stopped writing it: newsletter.example.com.
THE ANSWER: He doesn't quit when it gets hard. He quits when it gets seen. Finishing means being judged, so he stops one step before anyone can.
WHAT WOULD HELP: Send issue #4 of the newsletter to the 41 people tonight, unpolished, before deciding anything else.
THE SPEAKERS:
- Logic: lays out the pattern: four projects, four stops, each the week after someone asked for the link.
- Volition: one thing tonight, issue #4, sent before bed.
- Electrochemistry (FAILED): confidently says he just needs a fifth, more exciting project.
- Ace's High: the landing nobody's there to clap for is the one that counts.`;

export const LINES = [
  { kind: 'you', text: "I've started four side projects this year and finished none of them. What's actually going on with me?" },
  { kind: 'plan', text: PLAN, who: [LOGIC, VOLITION, ELECTRO, ACES] },
  { kind: 'context', calls: [
    { id: 'c1', name: 'bash', doing: 'Searching your messages for your side projects', what: 'log search "side project launch" --limit 8 --json', result: '8 conversations, 3 Mar to 2 Dec', size: 5214 },
    { id: 'c2', name: 'web_read', doing: 'Opening the newsletter page', what: 'web_read https://newsletter.example.com', result: 'Issue #3, 41 subscribers, last sent 14 Sep', size: 2980 },
  ] },
  voice(LOGIC, 'Medium: Success', "Four projects since March. The budgeting app, the newsletter, the guitar course, the recipe site. Now look at the dates: each one stops the week after somebody says 'cool, send me the link.' Not when it got hard. When it got seen. That isn't a lack of discipline. It's a pattern with a trigger, and the trigger is an audience."),
  voice(EMPATHY, 'Easy: Success', "You light up when you start. Everyone who's read your messages can hear it -- the plans, the late nights, the screenshots you send at 2am. Then the first real person turns up to look, and you go quiet for a fortnight. That's not laziness. That's someone bracing for a verdict."),
  voice(ELECTRO, 'Challenging: Failure', "Oh, the answer's simple, baby: these projects were *boring*. What you need is a fifth one. Bigger. Shinier. Something with a launch party. The rush is the whole point -- chase it!"),
  voice(VOLITION, 'Medium: Success', "Ignore him. One thing, tonight: issue #4 of the newsletter, to the 41 people who already said yes at newsletter.example.com. Unpolished. Sent before bed. You don't have to decide who you are. You just have to press send once."),
  voice(ACES, 'Thought', "The landing nobody's there to clap for -- that's the one that counts. Bring it down rough. Bring it down anyway."),
  { kind: 'timing', total: 92400, steps: [
    { label: 'Matching by meaning (local MiniLM)', ms: 90, detail: 'skills and thoughts ranked by what you meant' },
    { label: 'Searching your messages', ms: 2900, detail: '24 found' },
    { label: 'Thinking, round 1', ms: 7400, detail: '14,212 tokens in, 301 out; asked for 2 lookups' },
    { label: 'Lookup: Searching your messages for your side projects', ms: 3100, detail: 'bash, 5,214 characters back' },
    { label: 'Lookup: Opening the newsletter page', ms: 2200, detail: 'web_read, 2,980 characters back' },
    { label: 'Thinking, round 2', ms: 16800, detail: '19,880 tokens in, 1,240 out; wrote the plan' },
    { label: 'Thinking it through, in all', ms: 29500, detail: 'over the rounds' },
    { label: 'SubQ, writing the lines', ms: 13900, detail: '702,114 tokens in (696,320 cached), 1,102 out' },
    { label: 'Voice 1: Logic', ms: 21000, detail: 'Pocket 9.4s, converting 0.6s', voice: true, who: LOGIC },
    { label: 'Voice 2: Empathy', ms: 30200, detail: 'Pocket 8.8s', voice: true, who: EMPATHY },
    { label: 'Voice 3: Electrochemistry', ms: 38900, detail: 'Pocket 7.9s', voice: true, who: ELECTRO },
    { label: 'Voice 4: Volition', ms: 47100, detail: 'Pocket 8.1s', voice: true, who: VOLITION },
    { label: "Voice 5: Ace's High", ms: 52800, detail: 'Pocket 5.2s', voice: true, who: ACES },
  ] },
];
export const OPTIONS = [
  { text: 'Fine. Issue #4. Tonight.' },
  { text: "What if the 41 people don't care?" },
  { text: 'Look at the drafts. Is any of it actually good?', skill: 'Logic', id: 'logic', cls: 'int', difficulty: 'Medium', target: 10, level: 4 },
  { text: "Admit it: you're scared of being seen.", skill: 'Volition', id: 'volition', cls: 'psy', difficulty: 'Challenging', target: 12, level: 3, red: true },
];

