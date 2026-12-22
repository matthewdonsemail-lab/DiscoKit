// The demo's scripted turns: what the skills say when you type something in the demo, one
// after another. The made-up player is the one in the demo thread (scripts/demo.ts): four side
// projects, a newsletter with 41 readers, issue #4 still in drafts.
export type DemoVoice = { id: string; name: string; cls: string; check: string; text: string };
export type DemoTurn = {
  plan: string;
  lookup: { doing: string; what: string; result: string };
  voices: DemoVoice[];
  options: { text: string; skill?: string; id?: string; cls?: string; difficulty?: string; target?: number; level?: number; red?: boolean }[];
};

const v = (id: string, name: string, cls: string, check: string, text: string): DemoVoice => ({ id, name, cls, check, text });

export const DEMO_TURNS: DemoTurn[] = [
  {
    plan: `WHAT HE'S REALLY ASKING: Whether he can trust himself to follow through this time.
WHAT'S TRUE:
- He's said it this confidently before: the night before issue #3 (his messages, 13 Sep).
- Issue #4 has sat in drafts for 9 weeks; 41 people are still subscribed.
THE ANSWER: Confidence isn't the problem. Sending is.
WHAT WOULD HELP: Send issue #4 tonight, before he can redraft it.
THE TASK: Send issue #4 tonight
THE SPEAKERS:
- Logic: he sounded this sure before issue #3, too.
- Inland Empire: the 41 inboxes are waiting, not judging.
- Volition: one thing, tonight, sent.`,
    lookup: { doing: 'Searching your messages for the newsletter', what: 'log search "newsletter issue" --limit 8 --json', result: '6 conversations, 2 Jul to 13 Sep' },
    voices: [
      v('logic', 'Logic', 'int', 'Medium: Success', "You said that fast, the way you say things you've rehearsed. The last time you sounded this sure was 13 September, the night before issue #3. Same words, different project. That isn't a coincidence. It's a habit with a timestamp."),
      v('inlandempire', 'Inland Empire', 'psy', 'Easy: Success', 'The drafts folder is humming again. Can you hear it? Forty-one inboxes, waiting like empty chairs with the lights left on. They are not judging you. They are just... keeping your place.'),
      v('volition', 'Volition', 'psy', 'Challenging: Success', 'Whatever you just said, it ends the same way. One thing, tonight: issue #4, sent. Be clever about it tomorrow.'),
    ],
    options: [
      { text: 'Fine. Sending it now.' },
      { text: 'Why does it feel heavier than it is?' },
      { text: "Argue that it isn't ready yet.", skill: 'Rhetoric', id: 'rhetoric', cls: 'int', difficulty: 'Medium', target: 10, level: 3 },
      { text: "Admit you're afraid of the replies.", skill: 'Half Light', id: 'halflight', cls: 'fys', difficulty: 'Challenging', target: 12, level: 3, red: true },
    ],
  },
  {
    plan: `WHAT HE'S REALLY ASKING: Whether it's alright to be seen trying.
WHAT'S TRUE:
- The first newsletter on record was a printed weekly in 1631.
- 41 people opted in to his; none have unsubscribed since July.
THE ANSWER: Being seen trying is the whole job.
WHAT WOULD HELP: Write two lines to the 41 about why it's late, and send it with the issue.
THE TASK: Write two lines to the 41
THE SPEAKERS:
- Encyclopedia: the oldest newsletters were afraid too.
- Electrochemistry (FAILED): buy a new domain, start something shinier.
- Empathy: they already said yes once.`,
    lookup: { doing: 'Looking up the first newsletter', what: 'web_search "first newsletter history"', result: 'La Gazette, Paris, 1631' },
    voices: [
      v('encyclopedia', 'Encyclopedia', 'int', 'Easy: Success', 'Fun fact: one of the first newsletters on record went out in Paris in 1631, a printed weekly run by a doctor who was sure nobody would read it. Four centuries on, people read it in museums.'),
      v('electrochemistry', 'Electrochemistry', 'fys', 'Medium: Failure', "Forget dead Frenchmen. You need a coffee, a second coffee, and a brand new idea with its own domain name. Buy the domain. Tonight. The rush is the point!"),
      v('empathy', 'Empathy', 'psy', 'Easy: Success', "That's not what you're asking, though. You're asking whether it's alright to be seen trying. It is. Those 41 people already said yes to you once."),
    ],
    options: [
      { text: 'Two lines to the 41. Then send.' },
      { text: 'What if nobody opens it?' },
      { text: 'Count who actually read issue #3.', skill: 'Logic', id: 'logic', cls: 'int', difficulty: 'Easy', target: 8, level: 4 },
      { text: 'Sell it to them like it matters.', skill: 'Suggestion', id: 'suggestion', cls: 'psy', difficulty: 'Medium', target: 10, level: 3 },
    ],
  },
  {
    plan: `WHAT HE'S REALLY ASKING: Permission to stop circling.
WHAT'S TRUE:
- He has asked a version of this four times this week.
- The deadline he set himself was Friday.
THE ANSWER: He already decided; he's waiting for someone to agree.
WHAT WOULD HELP: Keep Friday. Tell one person he's sending it.
THE TASK: Tell one person about Friday
THE SPEAKERS:
- Shivers: the city at night, everyone else's lights on.
- Authority: he set the deadline; respect it.
- Ace's High: bring it down rough.`,
    lookup: { doing: 'Searching your messages for the deadline', what: 'log search "friday newsletter" --limit 8 --json', result: '3 conversations; "by Friday" on 2 Dec' },
    voices: [
      v('shivers', 'Shivers', 'fys', 'Medium: Success', "Outside, the street lamps come on one at a time along the canal. In a hundred windows people are finishing small things nobody asked them to finish. Somewhere, one of the 41 is refreshing an inbox without knowing why."),
      v('authority', 'Authority', 'psy', 'Easy: Success', 'Enough circling. You said Friday. You set the deadline. Respect it, or nobody else will.'),
      v('thought:aces_high', "Ace's High", 'thought', 'Thought', "The landing nobody's there to clap for is still a landing. Bring it down rough. Bring it down anyway."),
    ],
    options: [
      { text: 'Friday. Telling someone now.' },
      { text: 'Okay. What do I write first?' },
      { text: 'Stare down the draft until it gives in.', skill: 'Volition', id: 'volition', cls: 'psy', difficulty: 'Medium', target: 10, level: 3 },
      { text: 'Send it right now, unread.', skill: 'Reaction Speed', id: 'reactionspeed', cls: 'mot', difficulty: 'Challenging', target: 12, level: 3, red: true },
    ],
  },
];
