// Where a turn's time goes, with nothing missing: every step is stamped with when it began,
// and whatever no step covers is worked out and named, so a hidden wait shows up as one.
import type { TimingStep } from '../../types/index.ts';

// A list of steps that stamps each as it's added: a step is added when it ends.
export function stepClock(started: number, now: () => number = Date.now): TimingStep[] {
  const steps: TimingStep[] = [];
  Object.defineProperty(steps, 'push', {
    enumerable: false,
    value: (...added: TimingStep[]) => {
      for (const s of added) steps[steps.length] = { ...s, at: s.at ?? Math.max(0, now() - started - s.ms) };
      return steps.length;
    },
  });
  return steps;
}

// The time within the turn that no step covers.
export function uncovered(steps: TimingStep[], total: number): number {
  let free = 0, upTo = 0;
  for (const s of steps.filter((x) => x.at != null && !x.page).sort((a, b) => a.at! - b.at!)) {
    free += Math.max(0, s.at! - upTo);
    upTo = Math.max(upTo, s.at! + s.ms);
  }
  return free + Math.max(0, total - upTo);
}

// What the page measured, checked before it's kept: a few short labels and sane times.
export function heardSteps(raw: unknown): TimingStep[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 8)
    .filter((s): s is TimingStep => typeof s?.label === 'string' && Number.isFinite(s?.ms) && s.ms >= 0)
    .map((s) => ({ label: s.label.slice(0, 80), ms: Math.round(s.ms), page: true, ...(typeof s.detail === 'string' ? { detail: s.detail.slice(0, 200) } : {}) }));
}
