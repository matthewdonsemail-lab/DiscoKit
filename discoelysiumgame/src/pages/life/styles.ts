// The life page's CSS: the column, the chat box, the loading skeleton, the check
// card and roll, the thinking block and the Thought Cabinet lines.
export const LIFE_CSS = `
  /* The card in the middle scrolls itself; its painted background stays put behind the text. */
  .outerContainer { overflow: hidden; }
  #life.container { position: relative; z-index: 1; height: 100vh; min-height: 0; box-sizing: border-box; overflow-y: auto; overflow-x: hidden; padding-bottom: 8vh; display: flex; flex-direction: column; margin: 0 4vw 0 auto; max-width: 620px; width: 620px; background: linear-gradient(to right, transparent 7%, rgba(14,12,11,.86) 10.5%, rgba(14,12,11,.86) 89.5%, transparent 93%), url("images/backgroundtrans.png") repeat-y center top / 100% auto local, #0e0c0b; background-blend-mode: normal; /* not the template's multiply: it blacked out the film-strip edges */ scrollbar-width: thin; scrollbar-color: #3a352f transparent; }
  /* The portrait frame floats just left of the card. */
  /* It overlaps the card's left edge, like the game's speaker portrait. */
  .charframe, .charphoto { position: fixed; margin: 0; right: calc(4vw + 575px); }
  .charframe { top: 124px; }
  .charphoto { top: 140px; right: calc(4vw + 587px); }
  /* The chat box reads like one more line of the dialogue: YOU, then what you type. */
  #life > .header { margin-bottom: auto; }
  #life > * { flex-shrink: 0; } /* lines keep their full height in the column */
  /* The chat box is the last numbered option: its number, then what you type, in the options' red. */
  #lifebar { display: block; margin: 2px 0 0; text-indent: 0; flex: none; }
  #lifebar .lifeopt { display: flex; align-items: baseline; }
  #lifebar .lifeopt::before { content: attr(data-n) ". - "; white-space: pre; color: white; font: 14pt/1.3em 'Spectral', serif; margin-left: -20px; min-width: 20px; }
  #lifebar textarea { flex: 1; display: block; box-sizing: border-box; resize: none; overflow: hidden; background: transparent; border: 0; border-bottom: 1px dashed rgba(190,60,28,.45); color: #be3c1c; padding: 0 0 2px; font: 14pt/1.3em 'Spectral', serif; outline: none; }
  #lifebar textarea::placeholder { color: #8d331a; font-style: italic; }
  #lifebar textarea:focus { color: white; border-bottom-color: #be3c1c; }
  #lifebar .lifeside { display: flex; align-items: center; justify-content: flex-end; gap: 16px; margin-top: 14px; }
  #lifebar button { background: none; color: #8d331a; border: 0; padding: 0; margin-right: auto; font: 10pt 'Geologica', sans-serif; letter-spacing: 2px; text-transform: uppercase; cursor: pointer; transition: color .2s; }
  #lifebar button:hover { color: white; }
  #lifebar button:disabled { opacity: .5; cursor: wait; }
  #lifebar a { color: #6d685d; font: 10pt 'Geologica', sans-serif; letter-spacing: 2px; text-transform: uppercase; }
  /* Skill-check options sit on a light box: darker skill colours and text so they read. */
  p.choice.life.white, p.choice.life.red { padding: 4px 8px; margin: 6px 0 6px -20px; box-sizing: border-box; width: calc(100% + 20px); }
  p.choice.life.white a, p.choice.life.red a { color: #1f1d1a; }
  p.choice.life.white::before, p.choice.life.red::before { color: #1f1d1a; }
  p.choice.life.white .psy, p.choice.life.red .psy { color: #3b2a8c; }
  p.choice.life.white .int, p.choice.life.red .int { color: #0d5f68; }
  p.choice.life.white .fys, p.choice.life.red .fys { color: #8c1238; }
  p.choice.life.white .mot, p.choice.life.red .mot { color: #6b4a00; }
  p.choice.life.white:hover a, p.choice.life.white:hover::before, p.choice.life.white:hover span,
  p.choice.life.red:hover a, p.choice.life.red:hover::before, p.choice.life.red:hover span { color: white; }
  /* Loading skeleton: the shape of the conversation, shimmering, until it arrives. */
  /* Pinned over the column, out of its flow, bottom-aligned where the lines will land. */
  #lifeskel { position: fixed; z-index: 2; box-sizing: border-box; padding: 0 70px calc(8vh + 70px); display: flex; flex-direction: column; justify-content: flex-end; pointer-events: none; }
  /* While loading, the real lines are laid out but unseen beneath the skeleton. */
  #life.prep > * { visibility: hidden; }
  .life-skel { margin: 0 0 22px; }
  .life-skel i { display: block; height: 13px; margin: 9px 0; background: linear-gradient(90deg, rgba(197,201,181,.07) 0%, rgba(197,201,181,.16) 50%, rgba(197,201,181,.07) 100%); background-size: 200% 100%; animation: lifeShimmer 1.6s linear infinite; }
  .life-skel i.name { width: 34%; height: 15px; }
  .life-skel.opts i { height: 26px; margin: 8px 0; }
  .life-skel.opts i.white { background-color: rgba(203,197,183,.18); }
  @keyframes lifeShimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
  #life.loading #lifebar { opacity: .35; pointer-events: none; }
  /* Arrival: each line writes in left to right, from blurred to sharp, one after another. */
  #life .life-in { animation: lifeWrite .7s cubic-bezier(.2,.7,.2,1) backwards; animation-delay: var(--d, 0ms); }
  @keyframes lifeWrite {
    from { clip-path: inset(0 100% 0 -60px); opacity: 0; filter: blur(6px); }
    60% { opacity: 1; }
    to { clip-path: inset(0 -60px 0 -60px); opacity: var(--o, 1); filter: blur(0); }
  }
  #life p.greyed.life-in { --o: .5; }
  /* The skeleton wipes itself away to the right before the lines come in. */
  .life-skel.out i { animation: lifeWipe .35s ease-in both; animation-delay: var(--d, 0ms); }
  @keyframes lifeWipe { to { clip-path: inset(0 0 0 100%); opacity: 0; } }
  .life-skel i:nth-child(2n) { animation-delay: .2s; }
  .life-skel i:nth-child(3n) { animation-delay: .4s; }
  /* Odds card: hover a check and its chances show beside the column. */
  /* The game's check card: dark textured body (the column's own painted paper), pale side rails. */
  #lifeodds { position: fixed; z-index: 4; width: 226px; box-sizing: border-box; padding: 14px 0 6px; background: linear-gradient(rgba(20,16,13,.88), rgba(14,11,9,.94)), url("images/backgroundtrans.png") center / 400% auto, #120f0d; border-left: 4px solid #8c9aa3; border-right: 4px solid #8c9aa3; box-shadow: 0 12px 44px rgba(0,0,0,.7); font-family: 'Spectral', Georgia, serif; color: #c5c9b5; pointer-events: none; opacity: 0; transform: translateX(-10px); transition: opacity .15s, transform .15s; }
  #lifeodds.on { opacity: 1; transform: none; }
  #lifeodds.red { border-color: #b04a2e; }
  /* The skill on a rough painted bar, wider than the card, like a brush stroke. */
  #lifeodds .head { margin: 0 -10px; padding: 7px 14px 6px; background: var(--c); clip-path: polygon(0 8%, 6% 0, 31% 5%, 58% 0, 83% 6%, 100% 2%, 99% 54%, 100% 93%, 72% 100%, 44% 95%, 18% 100%, 1% 94%, 2% 50%); text-align: center; }
  #lifeodds .head span { font: 600 17pt/1.1 'Geologica', sans-serif; letter-spacing: .5px; text-transform: uppercase; color: white; text-shadow: 0 1px 2px rgba(0,0,0,.35); }
  #lifeodds .word { text-align: center; font: 22pt/1 'Spectral', Georgia, serif; text-transform: uppercase; margin-top: 14px; }
  #lifeodds .pct { text-align: center; font: 34pt/1.15 'Spectral', Georgia, serif; color: white; }
  #lifeodds .rule { margin: 12px 18px 0; padding-top: 10px; border-top: 1px solid #4a453e; font-size: 11pt; line-height: 1.5; color: #8b8576; text-align: center; }
  #lifeodds .always { display: flex; justify-content: space-between; margin: 12px 14px 0; font: 8pt 'Geologica', sans-serif; letter-spacing: 1px; text-transform: uppercase; color: #8b8576; text-align: center; }
  #lifeodds .pair { display: flex; gap: 4px; justify-content: center; margin-bottom: 3px; }
  #lifeodds .die { width: 26px; height: 26px; border: 2px solid #8b8576; border-radius: 4px; display: grid; grid-template: repeat(3, 1fr) / repeat(3, 1fr); padding: 3px; box-sizing: border-box; }
  #lifeodds .die i { width: 4px; height: 4px; margin: auto; border-radius: 50%; background: #8b8576; visibility: hidden; }
  #lifeodds .die i.on { visibility: visible; }
  #lifeodds .math { padding: 8px 12px 2px; font: 8pt 'Geologica', sans-serif; letter-spacing: 2px; text-transform: uppercase; color: #5d584f; text-align: center; }
  /* The roll: two dice tumble in over the painting, then the result. */
  #liferoll { position: fixed; z-index: 4; left: 0; right: calc(4vw + 620px); bottom: 16vh; display: flex; flex-direction: column; align-items: center; gap: 12px; pointer-events: none; }
  #liferoll .glow { position: absolute; width: 520px; height: 260px; bottom: -60px; border-radius: 50%; filter: blur(40px); opacity: 0; animation: rollGlow 2.6s ease-out forwards; }
  #liferoll .dice { display: flex; gap: 14px; }
  /* Outlined white dice on the dark, as in the game. */
  #liferoll .die { width: 54px; height: 54px; background: rgba(10,8,7,.55); border: 3px solid #f2efe8; border-radius: 8px; display: grid; grid-template: repeat(3, 1fr) / repeat(3, 1fr); padding: 6px; box-sizing: border-box; box-shadow: 0 6px 18px rgba(0,0,0,.6); animation: rollDie .12s .1s ease-out both; }
  #liferoll .die:nth-child(2) { animation-delay: .1s; }
  #liferoll .die i { width: 9px; height: 9px; margin: auto; border-radius: 50%; background: #f2efe8; visibility: hidden; }
  #liferoll .die i.on { visibility: visible; }
  #liferoll .banner { padding: 2px 30px; border-radius: 3px; font: 400 13pt 'Geologica', sans-serif; letter-spacing: 3px; text-transform: uppercase; color: white; transform: scaleX(0); animation: rollBanner .32s cubic-bezier(.2,.9,.25,1.15) forwards; }
  #liferoll.win .banner { background: #3fbf8a; }
  #liferoll.win .die { border-color: #c4f5e4; box-shadow: 0 0 14px rgba(98,242,199,.45), 0 6px 18px rgba(0,0,0,.6); }
  #liferoll.win .die i { background: #c4f5e4; }
  #liferoll.lose .banner { background: #be3c1c; }
  #liferoll.out { animation: rollOut .6s ease-in forwards; }
  @keyframes rollDie { from { opacity: 0; transform: scale(.85); } to { opacity: 1; transform: none; } }
  @keyframes rollBanner { from { transform: scaleX(0); opacity: .4; } to { transform: scaleX(1); opacity: 1; } }
  @keyframes rollGlow { 0% { opacity: 0; transform: scale(.6); } 25% { opacity: .55; } 100% { opacity: 0; transform: scale(1.3); } }
  @keyframes rollOut { to { opacity: 0; transform: translateY(10px); } }
  #lifevolume .links { display: flex; gap: 18px; margin-top: 4px; padding-top: 8px; border-top: 1px solid #3a352f; }
  #lifevolume .links a { color: #8b8576; font: 10pt 'Geologica', sans-serif; letter-spacing: 2px; text-transform: uppercase; }
  #lifevolume .links a:hover { color: white; }
  /* A passed (or failed) check ripples light out of the bottom-right corner. */
  #liferipple { position: fixed; inset: 0; z-index: 0; pointer-events: none; mix-blend-mode: screen; animation: rippleFade 3.4s ease-out forwards; }
  #liferipple .wash { position: absolute; inset: 0; background: radial-gradient(circle at 100% 100%, var(--c) 0%, transparent 55%); opacity: .55; }
  #liferipple .ring { position: absolute; right: 0; bottom: 0; width: 10px; height: 10px; border-radius: 50%; transform: translate(50%, 50%); box-shadow: 0 0 0 2px var(--c), 0 0 40px 8px var(--c); opacity: 0; animation: rippleRing 2.8s cubic-bezier(.15,.6,.3,1) forwards; }
  #liferipple .ring:nth-child(3) { animation-delay: .35s; }
  #liferipple .ring:nth-child(4) { animation-delay: .7s; }
  #liferipple.lose { --c: rgba(190,60,28,.55); }
  #liferipple.win { --c: rgba(70,190,120,.6); }
  @keyframes rippleRing { 0% { opacity: .9; width: 10px; height: 10px; } 100% { opacity: 0; width: 170vmax; height: 170vmax; } }
  @keyframes rippleFade { 0% { opacity: 0; } 12% { opacity: 1; } 70% { opacity: .8; } 100% { opacity: 0; } }
  p.life-divider { color: #5d584f; text-align: center; letter-spacing: 3px; font-size: 12px; text-transform: uppercase; }
  p.life-wait { color: #8b8576; font-style: italic; }
  /* The work behind a turn: the skills weighed for what you said, the speakers lit in their colour. */
  p.life-think .faces { display: flex; gap: 6px; margin: 2px 0 8px; text-indent: 0; }
  p.life-think .faces:empty { display: none; }
  p.life-think .faces img { width: 42px; height: 58px; object-fit: cover; margin: 0; border: 1px solid #3a352f; border-bottom: 3px solid #3a352f; background: #14110f; filter: grayscale(1) brightness(.85); opacity: .55; animation: faceIn .4s ease backwards; animation-delay: calc(var(--k) * 60ms); transition: filter .4s, opacity .4s; }
  p.life-think .faces img.on { filter: brightness(1.35) contrast(1.05); opacity: 1; border-color: #5d584f; border-bottom-color: var(--c); box-shadow: 0 8px 18px -8px var(--c); }
  p.life-think.writing .faces img.on { animation: faceIn .4s ease backwards, faceThink 1.8s ease-in-out infinite; animation-delay: calc(var(--k) * 60ms), calc(var(--k) * 200ms); }
  p.life-think .row { display: flex; align-items: center; gap: 10px; text-indent: 0; }
  p.life-think .stage { display: block; }
  p.life-think .stage.fresh { animation: lifeWrite .6s cubic-bezier(.2,.7,.2,1) both; }
  /* The spinner: a broken ring in the column's grey, turning while they work. */
  p.life-think .spin { flex: none; width: 13px; height: 13px; border-radius: 50%; border: 2px solid #3a352f; border-top-color: #c5c9b5; border-right-color: #8b8576; animation: thinkSpin .9s linear infinite; }
  p.life-think.writing .spin { border-top-color: #be3c1c; }
  p.life-think.voicing .spin { animation-duration: .5s; }
  /* The skill about to speak lifts out of the row, ringed in its colour, breathing. */
  p.life-think .faces img.next { transform: translateY(-4px); box-shadow: 0 0 0 2px var(--c), 0 10px 22px -6px var(--c); animation: faceNext 1.1s ease-in-out infinite; }
  p.life-think .faces img { transition: filter .4s, opacity .4s, transform .3s, box-shadow .3s; }
  @keyframes thinkSpin { to { transform: rotate(360deg); } }
  @keyframes faceNext { 50% { filter: brightness(1.8); box-shadow: 0 0 0 2px var(--c), 0 10px 28px -2px var(--c); } }
  @keyframes faceIn { from { opacity: 0; transform: translateY(4px); } }
  @keyframes faceThink { 50% { filter: brightness(1.7) contrast(1.05); } }
  p.life-roll { color: #8b8576; font-size: 13px; }
  /* The Thought Cabinet: a thought's own voice, and a thought gained or internalized. */
  body .thought { font-weight: medium; font-family: 'Spectral', serif; color: #cfe8e2; text-transform: uppercase; letter-spacing: .5px; }
  p.thoughtrec { padding: 8px 12px; margin: 10px 0 10px -20px; border-left: 2px solid #cfe8e2; background: rgba(207,232,226,.05); text-indent: 0; }
  p.thoughtrec .thoughtname { display: block; color: #cfe8e2; text-transform: uppercase; letter-spacing: 1.5px; font-size: 12pt; }
  p.thoughtrec .fx { display: inline-block; color: #8b8576; font: 10pt 'Geologica', sans-serif; letter-spacing: 1px; margin: 2px 0 4px; }
  p.thoughtrec .thoughttext { display: block; color: #a9ad9c; font-size: 12pt; line-height: 1.4; margin-top: 4px; }
  /* A line with its voice saved: click to hear it again. */
  #life p[data-audio] { cursor: pointer; }
  #life p[data-audio]::after { content: ' ♪'; color: #6d685d; font-size: .8em; transition: color .2s; }
  #life p[data-audio]:hover::after { color: #c5c9b5; }
`;
