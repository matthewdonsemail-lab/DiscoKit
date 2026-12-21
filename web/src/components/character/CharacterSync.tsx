'use client';

// The skill editor, on your character. It opens on the levels read from your messages
// (or the ones you've set), and every change is saved back to the game, which rolls with
// it. Raising a skill above what your messages gave spends skill points, earned by
// playing; the same points pay for forgetting a thought in the Thought Cabinet.
//
// The game keeps whole skill levels; the editor keeps an attribute plus points per skill,
// plus 1 for the signature skill, as Disco Elysium does. So each attribute opens at the
// lowest level among its skills, each skill's points are the rest, and your strongest
// skill is the signature.
import { useEffect, useRef, useState } from 'react';
import { useAppDispatch, useAppSelector, useAppStore } from '~/store/hooks';
import { character, type Stats } from '~/store/characterSlice';
import { updateAttribute } from '@/redux/slices/attributesSlice';
import { updateSkill } from '@/redux/slices/skillsSlice';
import { setSignatureSkill } from '@/redux/slices/signatureSlice';
import { setSelectedSkill } from '@/redux/slices/selectedSkillSlice';
import type { Progress } from '~/store/cabinetSlice';

const ATTRS: Record<string, string> = { Intellect: 'intellect', Psyche: 'psyche', Physique: 'physique', Motorics: 'motorics' };
// The game's skill ids (lowercase) to the editor's keys (camelCase).
const KEYS = [
  'logic', 'encyclopedia', 'rhetoric', 'drama', 'conceptualization', 'visualCalculus',
  'volition', 'inlandEmpire', 'empathy', 'authority', 'espritDeCorps', 'suggestion',
  'endurance', 'painThreshold', 'physicalInstrument', 'electrochemistry', 'shivers', 'halfLight',
  'handEyeCoordination', 'perception', 'reactionSpeed', 'savoirFaire', 'interfacing', 'composure',
];
const keyOf = (id: string) => KEYS.find((k) => k.toLowerCase() === id) ?? id;

export default function CharacterSync() {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const stats = useAppSelector((s) => s.character.stats) as (Stats & { progress?: Progress }) | null;
  const editor = useAppSelector((s) => [s.attributes, s.skills, s.signature]);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [saved, setSaved] = useState('');
  const opened = useRef(''); // the levels as they opened: only a real change is saved
  const attrOf = useRef<Record<string, string>>({});

  // Open on your character.
  useEffect(() => {
    fetch('/api/stats')
      .then((r) => r.json())
      .then((s: (Stats & { progress: Progress }) | null) => {
        if (!s) return;
        const level = (id: string) => s.character?.[id] ?? s.skills[id].level;
        const byAttr: Record<string, string[]> = {};
        for (const [id, sk] of Object.entries(s.skills)) {
          (byAttr[sk.attribute] ??= []).push(id);
          attrOf.current[id] = ATTRS[sk.attribute];
        }
        const ids = Object.keys(s.skills);
        const top = ids.reduce((a, b) => (level(b) > level(a) ? b : a), ids[0]);
        const base: Record<string, number> = {};
        for (const [attr, list] of Object.entries(byAttr)) {
          base[attr] = Math.max(1, Math.min(...list.map(level)));
          dispatch(updateAttribute({ attribute: ATTRS[attr], value: base[attr] }));
        }
        for (const id of ids) {
          const sig = id === top ? 1 : 0;
          dispatch(updateSkill({ skill: keyOf(id), value: Math.max(0, level(id) - base[s.skills[id].attribute] - sig) }));
        }
        dispatch(setSignatureSkill(keyOf(top)));
        dispatch(setSelectedSkill(keyOf(top)));
        dispatch(character.setStats(s));
        setProgress(s.progress);
      })
      .catch(() => {});
  }, [dispatch]);

  // Save every real change back to the game, a moment after you stop clicking.
  useEffect(() => {
    if (!stats) return;
    const t = setTimeout(() => {
      const s = store.getState();
      const levels: Record<string, number> = {};
      for (const id of Object.keys(stats.skills)) {
        const k = keyOf(id);
        levels[id] = s.attributes[attrOf.current[id]] + s.skills[k] + (s.signature.skill === k ? 1 : 0);
      }
      const now = JSON.stringify(levels);
      if (!opened.current) return void (opened.current = now);
      if (now === opened.current) return;
      opened.current = now;
      fetch('/api/character', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ levels }) })
        .then((r) => r.json())
        .then((r: { ok: boolean; progress: Progress }) => {
          setProgress(r.progress);
          setSaved('Saved to the game');
        })
        .catch(() => setSaved('Could not save'));
    }, 600);
    return () => clearTimeout(t);
  }, [editor, stats, store]);

  const over = progress && progress.available < 0;
  // Your points to spend, top left, like the game's level-up counter.
  return (
    <div className='char-points'>
      <span className='label'>Character</span>
      {progress && (
        <span style={{ color: over ? '#d7441a' : undefined }}>
          Skill points: {progress.available > 0 ? '◆'.repeat(progress.available) : 'none'} · experience {progress.into}/{progress.next}
        </span>
      )}
      {saved && <span className='saved'>{saved}</span>}
    </div>
  );
}
