// The game's points: a row of diamonds, filled for the ones used, hollow for the ones left.
export default function Diamonds({ filled, of }: { filled: number; of: number }) {
  return (
    <span className='diamonds' aria-label={`${filled} of ${of}`}>
      {Array.from({ length: Math.max(filled, of) }, (_, i) => <i key={i} className={i < filled ? 'on' : i === filled ? 'next' : ''} />)}
    </span>
  );
}
