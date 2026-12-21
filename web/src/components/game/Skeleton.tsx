'use client';

// The conversation's shape, shimmering, pinned over the column while it loads; it wipes
// away bar by bar before the lines write in where they already sit.
const GROUPS: { cls: string; bars: [string, number][] }[] = [
  { cls: 'skel', bars: [['name', 34], ['', 96], ['', 100], ['', 88], ['', 62]] },
  { cls: 'skel', bars: [['name', 34], ['', 100], ['', 92], ['', 70]] },
  { cls: 'skel opts', bars: [['', 90], ['', 84], ['', 100], ['', 100]] },
];

export default function Skeleton({ out }: { out: boolean }) {
  let n = 0;
  return (
    <div className={`skeleton${out ? ' out' : ''}`}>
      {GROUPS.map((g, gi) => (
        <div key={gi} className={g.cls}>
          {g.bars.map(([cls, w], i) => (
            <i key={i} className={cls} style={{ width: `${w}%`, '--d': `${n++ * 30}ms` } as React.CSSProperties} />
          ))}
        </div>
      ))}
    </div>
  );
}
