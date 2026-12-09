import type { Verdict } from '../types/ui';
import {
  IconBlockOctagon,
  IconCheckCircle,
  IconUnavailable,
  IconWarnTriangle,
} from './Icons';

interface VerdictBadgeProps {
  verdict: Verdict | null;
  size?: 'sm' | 'md' | 'lg';
}

export function VerdictBadge({ verdict, size = 'md' }: VerdictBadgeProps) {
  const padding =
    size === 'lg'
      ? 'px-3 py-1.5 text-xs gap-2'
      : size === 'sm'
      ? 'px-2 py-0.5 text-[11px] gap-1'
      : 'px-2.5 py-1 text-xs gap-1.5';

  if (!verdict) {
    return (
      <span
        className={`inline-flex items-center font-mono-num font-medium tracking-wider uppercase rounded-md border border-border bg-surface-elevated text-muted ${padding}`}
      >
        <IconUnavailable className="w-3.5 h-3.5 shrink-0" />
        Unavailable
      </span>
    );
  }

  const config: Record<Verdict, { cls: string; Icon: typeof IconCheckCircle }> = {
    CLEAR: {
      cls: 'border-clear-border bg-clear-tint text-clear',
      Icon: IconCheckCircle,
    },
    WARN: {
      cls: 'border-warn-border bg-warn-tint text-warn',
      Icon: IconWarnTriangle,
    },
    BLOCK: {
      cls: 'border-block-border bg-block-tint text-block',
      Icon: IconBlockOctagon,
    },
  };

  const { cls, Icon } = config[verdict];

  return (
    <span
      className={`inline-flex items-center font-mono-num font-semibold tracking-wider uppercase rounded-md border ${cls} ${padding}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      {verdict}
    </span>
  );
}
