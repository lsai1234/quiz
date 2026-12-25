import type { RunWeekKind } from '@/lib/training/run'

/**
 * Weeks of running at a glance: a bar a week, as tall as the kilometres in it,
 * the week in hand lit. A picture only: the words beside it say the same.
 */
export function RunBars({ rows, week }: { rows: { n: number; kind: RunWeekKind; planned: number }[]; week: number | null }) {
  const top = Math.max(1, ...rows.map((r) => r.planned))
  return (
    <div aria-hidden className="flex items-end" style={{ gap: 'var(--space-1)', height: 'calc(var(--space-8) * 1.5)' }} data-run-strip>
      {rows.map((r) => (
        <span
          key={r.n}
          style={{
            flex: 1,
            minWidth: 0,
            height: `${Math.max(12, (r.planned / top) * 100)}%`,
            borderRadius: '4px 4px 0 0',
            background: r.n === week ? 'var(--accent)' : r.kind === 'race' ? 'var(--ink-1)' : week && r.n < week ? 'var(--surface-3)' : 'var(--edge-strong)',
          }}
        />
      ))}
    </div>
  )
}
