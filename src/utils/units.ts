// A value with its unit: "95%" (percent sign attached), "360 sec", "4.5 days".
// Never doubled: "95%" with unit "%" stays "95%"; a dash (no value) stays a dash.
export function withUnit(value: string | number, unit: string | null | undefined): string {
  const u = (unit ?? '').trim()
  const v = String(value)
  // Already formatted with the unit (e.g. a percentage KPI rendered as "95%").
  if (!u || v === '\u2014' || v.endsWith(u)) return v
  return u === '%' ? `${v}%` : `${v} ${u}`
}
