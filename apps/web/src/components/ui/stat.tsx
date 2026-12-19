export function Stat({
  label,
  value,
  hint,
  onClick,
}: {
  label: string;
  value: string | number;
  hint?: string;
  /** Makes the card a button, for example to jump to the panel behind the number. */
  onClick?: () => void;
}) {
  const body = (
    <>
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
      {hint && (
        <p className="mt-0.5 truncate text-xs text-faint" title={hint}>
          {hint}
        </p>
      )}
    </>
  );
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className="card card-interactive block w-full px-4 py-3.5 text-left">
        {body}
      </button>
    );
  }
  return <div className="card px-4 py-3.5">{body}</div>;
}
