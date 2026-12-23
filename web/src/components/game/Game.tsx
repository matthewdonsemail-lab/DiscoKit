'use client';

// The game screen. Picks up where you left off: the saved thread loads under a skeleton,
// in the final fonts, scrolled to the end, then the skeleton wipes away and the newest
// lines write in. Your character and sound settings load alongside.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAppDispatch, useAppSelector, useAppStore } from '~/store/hooks';
import { game, type NewLine, type Option } from '~/store/gameSlice';
import { settings, readSettings } from '~/store/settingsSlice';
import { character } from '~/store/characterSlice';
import { initAudio, warmSounds, applySettings, play } from '~/lib/audio';
import { skip, runTurn, stepLine, playTurn, stopReplay } from '~/lib/turn';
import { showSpeaker } from '~/lib/turn';
import { followGame } from '~/lib/screens';
import { follow as toEnd } from '~/lib/follow';
import { setCabinetOpen, setGameCovered } from '~/lib/prism';
import { feelTaps, PHONE } from '~/lib/touch';
import Prism from './Prism';
import CheckFx from './CheckFx';
import NowPlaying from './NowPlaying';
import Portrait from './Portrait';
import Column from './Column';
import OddsCard from './OddsCard';
import RollOverlay from './RollOverlay';
import Menu from './Menu';
import Journal from '~/components/journal/Journal';
import Notices from './Notices';
import Reloaded from './Reloaded';
import Hud from './Hud';
import Keys from './Keys';
import Skeleton from './Skeleton';
import Cabinet from '~/components/cabinet/Cabinet';
import CharacterPanel from '~/components/character/CharacterPanel';
import SettingsPanel from '~/components/settings/SettingsPanel';
import Onboarding from '~/components/onboarding/Onboarding';
import DemoBadge from '~/components/onboarding/DemoBadge';
import { STATIC_SITE } from '~/lib/demo/flag';
import { onboarded } from '~/store/onboardingSlice';
import { refreshLog } from '~/lib/log';
import type { Panel, TimingStep } from '~/store/gameSlice';

type SavedTurn = { who: string; id?: string; cls?: string; check?: string | { skill: string; difficulty: string; target: number; cls: string }; text: string; audio?: string | null; plan?: string; planWho?: { id: string; name: string; cls: string }[]; timing?: { total: number; steps: TimingStep[] } };

// A saved turn as a line on screen.
function toLine(t: SavedTurn): NewLine {
  if (t.who === 'Thought') {
    const [name, ...rest] = String(t.text).split(' — ');
    return { kind: 'thought', stage: String(t.check ?? 'gained'), name, text: rest.join(' — '), effects: [] };
  }
  if (t.who === 'You') return { kind: 'you', text: t.text, check: t.check && typeof t.check === 'object' ? t.check : null };
  return { kind: 'voice', who: t.who, id: t.id, cls: t.cls ?? '', check: String(t.check ?? ''), text: t.text, audio: t.audio ?? null };
}

// Saved turns as lines: each of your messages, its plan under it, its voices, then where
// the turn's time went (kept on your message, shown once the turn's lines are done).
function withTimings(turns: SavedTurn[]): NewLine[] {
  const out: NewLine[] = [];
  let pending: SavedTurn['timing'] | null = null;
  const flush = () => { if (pending) out.push({ kind: 'timing', total: pending.total, steps: pending.steps }); pending = null; };
  for (const t of turns) {
    if (t.who === 'You') flush();
    out.push(toLine(t));
    if (t.who === 'You' && t.plan) out.push({ kind: 'plan', text: t.plan, who: t.planWho ?? [] });
    if (t.who === 'You' && t.timing) pending = t.timing;
  }
  flush();
  return out;
}

export default function Game({ initialPanel = null }: { initialPanel?: Panel }) {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const columnRef = useRef<HTMLDivElement>(null);
  // A new thread's opening waits for the way in to finish, and for log to read from.
  const openingWaits = useRef(false);
  const openWhenReady = useCallback(async () => {
    if (!openingWaits.current) return;
    const log = store.getState().onboarding.log ?? (await refreshLog(store));
    if (!log || log.mode === 'none') return; // your first message asks you to sign in
    openingWaits.current = false;
    runTurn(store, { opening: true });
  }, [store]);
  const [skeletonOut, setSkeletonOut] = useState(false);
  const loading = useAppSelector((s) => s.game.loading);
  const panel = useAppSelector((s) => s.game.panel);
  // The panel on screen lags the one asked for, so a closing panel can animate out first.
  const [shown, setShown] = useState<Panel | null>(null);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (panel === shown) return;
    if (!shown) return void setShown(panel);
    setLeaving(true);
    const t = setTimeout(() => {
      setLeaving(false);
      setShown(panel);
    }, 420);
    return () => clearTimeout(t);
  }, [panel, shown]);
  // The painting rests while a panel (once it's fully in) or the sign-in covers the screen.
  const signingIn = useAppSelector((s) => s.onboarding.step === 'signin');
  // On a phone the text covers it all the time; only the cabinet, drawn over it, shows it.
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const m = matchMedia(PHONE);
    const on = () => setPhone(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  useEffect(() => feelTaps(), []);
  useEffect(() => setGameCovered((!!shown && shown !== 'cabinet' && !leaving) || (phone && shown !== 'cabinet') || signingIn), [shown, leaving, signingIn, phone]);
  useEffect(() => setCabinetOpen(panel === 'cabinet'), [panel]); // it's drawn over the painting
  useEffect(() => {
    if (initialPanel) dispatch(game.openPanel(initialPanel));
  }, [dispatch, initialPanel]);
  const { volumes, muted } = useAppSelector((s) => s.settings);
  // The browser holding the sound back: a small bar until the next click.
  const [soundBlocked, setSoundBlocked] = useState(false);
  useEffect(() => {
    const on = (e: Event) => setSoundBlocked(!!(e as CustomEvent<{ blocked: boolean }>).detail?.blocked);
    addEventListener('life:sound', on);
    return () => removeEventListener('life:sound', on);
  }, []);

  // Sound settings from the browser, and into the audio engine whenever they change.
  useEffect(() => {
    dispatch(settings.hydrate(readSettings()));
    initAudio();
  }, [dispatch]);
  useEffect(() => applySettings(volumes, muted), [volumes, muted]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [session, stats, , live] = await Promise.all([
        fetch('/api/session?open=0').then((r) => r.json()).catch(() => ({ turns: [] })),
        fetch('/api/stats').then((r) => r.json()).catch(() => null),
        // Lay out in the final fonts, so text doesn't reflow when they arrive.
        document.fonts.ready,
        // A turn still being written when the page (re)loaded: it's picked up again below.
        fetch('/api/turn?peek=1', { cache: 'no-store' }).then((r) => r.json()).catch(() => null) as Promise<{ id: string; body: Parameters<typeof runTurn>[1]; from: number } | null>,
      ]);
      if (cancelled) return;
      dispatch(character.setStats(stats));
      // Its lines so far are left out here: they come back with their audio as it replays.
      const turns: SavedTurn[] = (session.turns ?? []).slice(0, live ? live.from : undefined);
      dispatch(game.loaded({ lines: withTimings(turns as SavedTurn[]), options: live ? [] : ((session.options ?? []) as Option[]) }));
      // The painting starts on whoever spoke last.
      const last = [...turns].reverse().find((t) => t.id && t.who !== 'Thought'); // a thought that spoke counts
      showSpeaker(store, last?.id ?? 'volition', last?.cls ?? 'psy');
      setSkeletonOut(true);
      await new Promise((ok) => setTimeout(ok, 350 + 13 * 30));
      if (cancelled) return;
      dispatch(game.arrived());
      void warmSounds();
      // A new thread: its opening streams in like any turn, a voice and then your options.
      if (live) runTurn(store, live.body, { resume: true, id: live.id });
      else if (!turns.length) {
        openingWaits.current = true;
        if (onboarded()) openWhenReady();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dispatch, store, openWhenReady]);

  // Open on more than one screen: they all show the same game, live (lib/screens.ts).
  useEffect(() => {
    if (STATIC_SITE) return; // the website has no server to hear from
    return followGame(store, (saved, live) => {
      const s = saved as unknown as { turns: SavedTurn[]; options?: Option[] };
      dispatch(game.loaded({ lines: withTimings(s.turns), options: live ? [] : (s.options ?? []) }));
      const last = [...s.turns].reverse().find((t) => t.id && t.who !== 'Thought');
      showSpeaker(store, last?.id ?? 'volition', last?.cls ?? 'psy');
      toEnd();
      void fetch('/api/stats').then((r) => r.json()).then((x) => { if (x) dispatch(character.setStats(x)); }).catch(() => {});
    });
  }, [dispatch, store]);

  // Keys, like the game: a number picks that option; Space or Enter moves on; left and right step
  // through the spoken lines.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const at = e.target as HTMLElement | null;
      // Ctrl+K: the controls, from anywhere, typing or not. Any other Ctrl, Alt or Cmd
      // combination is the browser's (Ctrl+C copies; it isn't C for Character).
      const { onboarding: way, game: now } = store.getState();
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!way.step) dispatch(game.showKeys(!now.keys));
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || now.keys || way.step) return;
      if (at?.tagName === 'TEXTAREA') return;
      // Typing in a box (a key in settings) is only typing; Esc still closes.
      if (at?.tagName === 'INPUT' && !/^(range|checkbox|radio|button)$/.test((at as HTMLInputElement).type) && e.key !== 'Escape') return;
      // T opens the Thought Cabinet, C your character and J the journal, as in the game; Esc closes them.
      const open = store.getState().game.panel;
      const toggle = (p: Panel) => dispatch(game.openPanel(open === p ? null : p));
      if (e.key === 't' || e.key === 'T') return void toggle('cabinet');
      if (e.key === 'c' || e.key === 'C') return void toggle('character');
      if (e.key === 'j' || e.key === 'J') return void toggle('journal');
      if (e.key === 'Escape') {
        // With no screen to close, it stops whatever's being said.
        if (!open) return stopReplay(store);
        return void dispatch(game.openPanel(null));
      }
      if (open) return;
      // S: say something yourself.
      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        return void document.querySelector<HTMLTextAreaElement>('.chat textarea')?.focus();
      }
      // Space or Enter moves on: CONTINUE, or the voice cut short.
      if ((e.key === ' ' || e.key === 'Enter') && !(e.target as HTMLElement)?.closest?.('button, a, input, summary') && skip()) return void e.preventDefault();
      // "/" plays the latest turn from its first line; again starts it over.
      if (e.key === '/' && (e.target as HTMLElement)?.tagName !== 'INPUT') {
        e.preventDefault();
        if (!e.repeat) void playTurn(store);
        return;
      }
      // Left and right step back and on through the spoken lines, each heard as it's picked.
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
        if (stepLine(store, e.key === 'ArrowLeft' ? -1 : 1)) e.preventDefault();
        return;
      }
      const n = Number(e.key);
      if (n >= 1 && !store.getState().game.busy) (document.querySelector(`.options a[data-option="${n}"]`) as HTMLElement | null)?.click();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [store, dispatch]);

  // The menus are heard as well as seen: a screen or the controls coming and going, and a
  // tick on whatever the mouse comes to in them.
  const keysUp = useAppSelector((s) => s.game.keys);
  const was = useRef({ panel, keysUp });
  useEffect(() => {
    const { panel: p, keysUp: k } = was.current;
    if (p === panel && k === keysUp) return;
    was.current = { panel, keysUp };
    play(panel !== p ? (panel === 'journal' ? 'journal' : panel ? 'open' : 'close') : keysUp ? 'open' : 'close');
  }, [panel, keysUp]);
  const over = useRef<Element | null>(null);
  const onMouseOver = (e: React.MouseEvent) => {
    const at = (e.target as HTMLElement).closest('.panel-screen button:not(:disabled), .hud button, .music button, .keys .list button:not(:disabled)');
    if (at && at !== over.current) play('hover', { volume: 0.6 });
    over.current = at;
  };

  return (
    <div className={`game${panel ? ' panel-open' : ''}${panel === 'cabinet' ? ' in-cabinet' : panel === 'journal' ? ' in-journal' : ''}`} onMouseOver={onMouseOver}>
      <Prism lut='/luts/thermograph_orange.cube' game />
      <Portrait />
      {!STATIC_SITE && <NowPlaying />}
      <Column columnRef={columnRef} />
      <OddsCard />
      <RollOverlay />
      <CheckFx />
      <Menu />
      {loading && <Skeleton out={skeletonOut} />}
      {shown === 'cabinet' && <Cabinet leaving={leaving} onClose={() => dispatch(game.openPanel(null))} />}
      {shown === 'character' && <CharacterPanel leaving={leaving} onClose={() => dispatch(game.openPanel(null))} />}
      {shown === 'journal' && <Journal leaving={leaving} onClose={() => dispatch(game.openPanel(null))} />}
      {shown === 'settings' && <SettingsPanel leaving={leaving} onClose={() => dispatch(game.openPanel(null))} />}
      {soundBlocked && <div className='sound-blocked'>{matchMedia('(hover: none)').matches ? 'Tap' : 'Click'} anywhere to turn the sound on</div>}
      <Keys />
      <Onboarding onDone={openWhenReady} />
      <DemoBadge />
      {panel !== 'settings' && <Hud />}
      <Notices />
      <Reloaded />
    </div>
  );
}
