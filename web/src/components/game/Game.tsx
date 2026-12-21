'use client';

// The game screen. Picks up where you left off: the saved thread loads under a skeleton,
// in the final fonts, scrolled to the end, then the skeleton wipes away and the newest
// lines write in. Your character and sound settings load alongside.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAppDispatch, useAppSelector, useAppStore } from '~/store/hooks';
import { game, type NewLine, type Option } from '~/store/gameSlice';
import { settings, readSettings } from '~/store/settingsSlice';
import { character } from '~/store/characterSlice';
import { initAudio, applySettings } from '~/lib/audio';
import { skip, runTurn, stepLine, playFromTop, stopReplay } from '~/lib/turn';
import { showSpeaker } from '~/lib/turn';
import { setGameCovered } from '~/lib/prism';
import Prism from './Prism';
import CheckFx from './CheckFx';
import Portrait from './Portrait';
import Column from './Column';
import OddsCard from './OddsCard';
import RollOverlay from './RollOverlay';
import Menu from './Menu';
import Skeleton from './Skeleton';
import Cabinet from '~/components/cabinet/Cabinet';
import CharacterPanel from '~/components/character/CharacterPanel';
import TopBar from './TopBar';
import SettingsPanel from '~/components/settings/SettingsPanel';
import Onboarding from '~/components/onboarding/Onboarding';
import DemoBadge from '~/components/onboarding/DemoBadge';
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
  const replayingFromTop = useRef(false); // "/" is replaying the latest turn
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
  useEffect(() => setGameCovered((!!shown && !leaving) || signingIn), [shown, leaving, signingIn]);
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
        fetch('/api/turn?peek=1', { cache: 'no-store' }).then((r) => r.json()).catch(() => null) as Promise<{ body: Parameters<typeof runTurn>[1]; from: number } | null>,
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
      // A new thread: its opening streams in like any turn, a voice and then your options.
      if (live) runTurn(store, live.body, { resume: true });
      else if (!turns.length) {
        openingWaits.current = true;
        if (onboarded()) openWhenReady();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dispatch, store, openWhenReady]);

  // Keys, like the game: a number picks that option; Space or Enter moves on; left and right step
  // through the spoken lines.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      // T opens the Thought Cabinet and C your character, as in the game; Esc closes them.
      const open = store.getState().game.panel;
      const toggle = (p: Panel) => dispatch(game.openPanel(open === p ? null : p));
      if (e.key === 't' || e.key === 'T') return void toggle('cabinet');
      if (e.key === 'c' || e.key === 'C') return void toggle('character');
      if (e.key === 'Escape') {
        if (replayingFromTop.current) { replayingFromTop.current = false; stopReplay(); }
        return void dispatch(game.openPanel(null));
      }
      if (open) return;
      // Space or Enter moves on: CONTINUE, or the voice cut short.
      if ((e.key === ' ' || e.key === 'Enter') && !(e.target as HTMLElement)?.closest?.('button, a, input, summary') && skip()) return void e.preventDefault();
      // "/" plays the latest turn again from its first line; again stops it.
      if (e.key === '/' && (e.target as HTMLElement)?.tagName !== 'INPUT') {
        e.preventDefault();
        if (replayingFromTop.current) {
          replayingFromTop.current = false;
          stopReplay();
          return;
        }
        replayingFromTop.current = true;
        void playFromTop(store).finally(() => (replayingFromTop.current = false));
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

  return (
    <div className={`game${panel ? ' panel-open' : ''}`}>
      <Prism lut='/luts/thermograph_orange.cube' game />
      <Portrait />
      <Column columnRef={columnRef} />
      <OddsCard />
      <RollOverlay />
      <CheckFx />
      <Menu />
      {loading && <Skeleton out={skeletonOut} />}
      {shown === 'cabinet' && <Cabinet overlay leaving={leaving} onClose={() => dispatch(game.openPanel(null))} />}
      {shown === 'character' && <CharacterPanel leaving={leaving} onClose={() => dispatch(game.openPanel(null))} />}
      {shown === 'settings' && <SettingsPanel leaving={leaving} onClose={() => dispatch(game.openPanel(null))} />}
      {soundBlocked && <div className='sound-blocked'>Click anywhere to turn the sound on</div>}
      <TopBar />
      <Onboarding onDone={openWhenReady} />
      <DemoBadge />
    </div>
  );
}
