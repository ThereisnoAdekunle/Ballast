const OPTIONS = [2, 5, 10];

/** The most exit cost the user will accept. 2% by default; 5% and 10% for looser mandates. */
export function LimitSegment({
  value,
  onChange,
}: {
  value: number;
  onChange: (limitPct: number) => void;
}) {
  return (
    <fieldset>
      <legend className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">
        Max exit cost I accept
      </legend>
      <div className="mt-2 inline-flex rounded-[var(--radius-s)] border border-[var(--line)] p-1">
        {OPTIONS.map((option) => {
          const selected = value === option;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option)}
              className={`min-h-11 min-w-14 rounded-[6px] px-3 text-sm font-medium ${
                selected
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              {option}%
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
