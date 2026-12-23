// Something still loading, in the shape it will have: a shimmering bar (game.css, .bone). The
// screens draw their own layout with these, so nothing jumps when the real thing arrives.
type Bar = { w?: number | string; h?: number | string; className?: string };
const size = (n?: number | string) => (typeof n === 'number' ? `${n}%` : n);

// One bar, as wide as w (a number is a percentage) and as tall as a line of its text, or h.
export const Bone = ({ w = 100, h, className = '' }: Bar) => <span className={`bone ${className}`} style={{ width: size(w), height: size(h) }} aria-hidden />;

// A paragraph of them.
export const Bones = ({ widths, className = '' }: { widths: number[]; className?: string }) => (
  <span className={`bones ${className}`} role='status' aria-label='Loading'>
    {widths.map((w, i) => <Bone key={i} w={w} />)}
  </span>
);
