type Variant = 'loading' | 'empty' | 'error' | 'unavailable';

/**
 * Unavailable is not an error: the request worked, the data is missing. It is muted, names the
 * source that failed, and offers no retry that would not change the answer.
 */
export function StatePanel({
  variant,
  title,
  detail,
  onRetry,
}: {
  variant: Variant;
  title: string;
  detail?: string;
  onRetry?: () => void;
}) {
  if (variant === 'loading') {
    return (
      <div className="rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6" role="status" aria-live="polite">
        <div className="flex items-center gap-3">
          <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[var(--line)] border-t-[var(--accent)]" />
          <h2 className="text-base font-medium">{title}</h2>
        </div>
        {detail && <p className="mt-2 text-sm text-[var(--muted)]">{detail}</p>}
      </div>
    );
  }

  const tone =
    variant === 'error'
      ? 'border-[var(--block)] bg-[var(--block-bg)]'
      : 'border-[var(--line)] bg-[var(--surface)]';

  return (
    <div className={`rounded-[var(--radius-m)] border p-6 ${tone}`}>
      <h2 className="text-base font-medium">{title}</h2>
      {detail && <p className={`mt-1 text-sm ${variant === 'unavailable' ? 'text-[var(--muted)]' : ''}`}>{detail}</p>}
      {variant === 'error' && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 min-h-11 rounded-[var(--radius-s)] border border-[var(--line)] bg-[var(--surface)] px-4 text-sm font-medium"
        >
          Try again
        </button>
      )}
    </div>
  );
}

/** Small inline stat used in cards. The value is preformatted so a count is never shown as money. */
export function StatCard({
  label,
  value,
  source,
  note,
}: {
  label: string;
  value: string | null;
  source?: string;
  note?: string;
}) {
  return (
    <div className="rounded-[var(--radius-s)] bg-[var(--bg)] p-3">
      <div className="text-xs uppercase tracking-wide text-[var(--muted)]">{label}</div>
      <div className="mono mt-1 text-lg font-medium">{value === null ? 'Unavailable' : value}</div>
      {source && <div className="mt-1 text-xs text-[var(--muted)]">{source}</div>}
      {note && <div className="mt-1 text-xs text-[var(--muted)]">{note}</div>}
    </div>
  );
}