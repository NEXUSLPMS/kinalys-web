// Shared ks-* spatial primitives (Phase 2). Ported from the reference prototype's
// primitives.jsx, typed. These render THROUGH --k-* tokens only (no hardcoded hex),
// so they theme across all 9 themes automatically. One implementation, shared by
// every screen that needs it — never re-inline a second Ring/Strata.

export interface RingProps {
  num: string | number   // the value shown inside the ring (already derived by caller)
  pct: number            // 0–100 arc fill
  unit?: string
  color?: string
  size?: number
}

// Hero index ring. The big number is force-fit with SVG textLength +
// lengthAdjust — NOT font-size guessing — so 2- and 3-digit values always sit
// inside the ring without measuring the DOM.
export function Ring({ num, pct, unit = '/100', color = 'var(--k-brand-primary)', size = 150 }: RingProps) {
  const stroke = size >= 150 ? 12 : 10
  const r = size / 2 - stroke
  const c = 2 * Math.PI * r
  const clampedPct = Math.max(0, Math.min(100, pct))
  const off = c * (1 - clampedPct / 100)
  const cxy = size / 2
  const label = String(num)
  const base = size >= 150 ? 44 : 18
  // Hard width budget = a safe fraction of the clear inner diameter; force-fit via textLength.
  const safeMax = 2 * r * (size >= 150 ? 0.64 : 0.6)
  const natural = label.length * base * 0.72
  const capped = natural > safeMax
  const unitSize = size >= 150 ? 12 : 9
  return (
    <div className="ks-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={cxy} cy={cxy} r={r} fill="none" stroke="var(--k-bg-input)" strokeWidth={stroke} />
        <circle
          cx={cxy} cy={cxy} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c.toFixed(0)} strokeDashoffset={off.toFixed(0)} transform={`rotate(-90 ${cxy} ${cxy})`}
        />
        <text
          x={cxy} y={cxy - (unit ? unitSize * 0.5 : 0)} textAnchor="middle" dominantBaseline="central"
          fill="var(--k-text-primary)" fontWeight="800" fontSize={base}
          style={{ fontFamily: 'var(--k-font-display)', letterSpacing: '-0.02em' }}
          {...(capped ? { textLength: safeMax.toFixed(0), lengthAdjust: 'spacingAndGlyphs' as const } : {})}
        >
          {label}
        </text>
        {unit && (
          <text
            x={cxy} y={cxy + base * 0.62} textAnchor="middle" dominantBaseline="central"
            fill="var(--k-text-muted)" fontSize={unitSize} style={{ fontFamily: 'var(--k-font-mono)' }}
          >
            {unit}
          </text>
        )}
      </svg>
    </div>
  )
}

export interface StrataRow {
  key: string
  rag: 'g' | 'a' | 'r'
  pct: number
  count: number
}

// System Strata — horizontal RAG distribution bars.
export function Strata({ rows }: { rows: StrataRow[] }) {
  return (
    <div className="ks-strata">
      {rows.map(s => (
        <div className="ks-strata-row" key={s.key}>
          <span className="ks-strata-key">{s.key}</span>
          <div className="ks-strata-track">
            <div className={`ks-strata-fill ${s.rag}`} style={{ width: `${Math.max(0, Math.min(100, s.pct))}%` }} />
          </div>
          <span className="ks-strata-pct">{s.pct}%</span>
        </div>
      ))}
    </div>
  )
}
