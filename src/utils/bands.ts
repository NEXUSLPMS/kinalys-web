// KINALYS-BAND-SOURCE
// The ONE performance band source for the web. Since W6 (9 Dec 2026) the bands
// are the organisation's, read from the API (GET /org-setup/bands: the current
// cycle's organisation default + department overrides, frozen at activation -
// the same rules the API scores with, apps/api/src/services/bands.ts). App.tsx
// calls setBands() once after sign-in. Until then the platform default 85/70.
//
// BAND_GREEN_MIN / BAND_AMBER_MIN are live bindings to the ORGANISATION DEFAULT
// (they update when setBands runs), for org-wide labels and aggregates.
//
// To colour one person's score, pass `who`: preferably the `bands` object the API
// returned with that person's data (resolved for their department AND the cycle
// being viewed, so past cycles keep the bands they ran on); else their department
// id (current cycle's bands); else nothing (organisation default).

export type ScoreBand = 'green' | 'amber' | 'red'
export interface Bands { green: number; amber: number }
export interface BandsSnapshot { default: Bands; departments: Record<string, Bands> }

export let BAND_GREEN_MIN = 85 // organisation default: score >= this -> green
export let BAND_AMBER_MIN = 70 // organisation default: score >= this -> amber; below -> red

let departments: Record<string, Bands> = {}

export function setBands(snapshot: Partial<BandsSnapshot> | null | undefined): void {
  const d = snapshot?.default
  if (d && Number(d.green) > Number(d.amber)) {
    BAND_GREEN_MIN = Number(d.green)
    BAND_AMBER_MIN = Number(d.amber)
  }
  departments = {}
  for (const [id, b] of Object.entries(snapshot?.departments ?? {})) {
    if (b && Number(b.green) > Number(b.amber)) departments[id] = { green: Number(b.green), amber: Number(b.amber) }
  }
}

export type BandsWho = Bands | string | null | undefined

const isBands = (b: any): b is Bands => !!b && typeof b === 'object' && Number(b.green) > Number(b.amber)

/** Resolved bands (from the API), else a department's override, else the organisation default. */
export function bandsFor(who?: BandsWho): Bands {
  if (isBands(who)) return { green: Number(who.green), amber: Number(who.amber) }
  return (typeof who === 'string' && departments[who]) || { green: BAND_GREEN_MIN, amber: BAND_AMBER_MIN }
}

export function bandForScore(score: number, who?: BandsWho): ScoreBand {
  const b = bandsFor(who)
  return score >= b.green ? 'green' : score >= b.amber ? 'amber' : 'red'
}

// Theme-aware design tokens for band text / backgrounds.
export function colorForBand(band: string): string {
  if (band === 'green') return 'var(--k-success-text)'
  if (band === 'amber') return 'var(--k-warning-text)'
  return 'var(--k-danger-text)'
}

export function bgForBand(band: string): string {
  if (band === 'green') return 'var(--k-success-bg)'
  if (band === 'amber') return 'var(--k-warning-bg)'
  return 'var(--k-danger-bg)'
}

export function colorForScore(score: number, who?: BandsWho): string {
  return colorForBand(bandForScore(score, who))
}

export function bgForScore(score: number, who?: BandsWho): string {
  return bgForBand(bandForScore(score, who))
}

// Band display labels keyed to the same boundaries.
export function labelForScore(score: number, who?: BandsWho): string {
  const band = bandForScore(score, who)
  if (band === 'green') return 'High Performance'
  if (band === 'amber') return 'Medium Performance'
  return 'Needs Improvement'
}
