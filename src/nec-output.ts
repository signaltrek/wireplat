export type Z = { r: number; x: number };
export type GainPoint = { elevation: number; phi: number; gain: number };
export type NecResult = { points: { f: number; z: Z }[]; pattern: GainPoint[]; averageGain: number | null };
export class NecError extends Error {}
/** Parse nec2c output. Throws instead of guessing when anything expected is missing. */
export function parseOutput(text: string): NecResult {
  const err = text.match(/^.*\b(?:ERROR|FAULTY|INCORRECT)\b.*$/m);
  if (err) throw new NecError(`NEC reported: ${err[0].trim()}`);
  const points: NecResult['points'] = [];
  const blocks = text.split(/-+ FREQUENCY -+/).slice(1);
  for (const b of blocks) {
    const f = Number(b.match(/FREQUENCY\s*[:=]\s*([\d.E+-]+)/)?.[1]);
    const row = b.split('ANTENNA INPUT PARAMETERS')[1]?.match(/^\s+\d+\s+\d+\s+(.+)$/m)?.[1].match(/[-+]?\d+\.\d+E[-+]\d+/g);
    if (!row || row.length < 6 || !Number.isFinite(f)) throw new NecError('No feedpoint impedance in the solver output');
    const z = { r: Number(row[4]), x: Number(row[5]) };
    if (!Number.isFinite(z.r) || !Number.isFinite(z.x)) throw new NecError('The solver returned a non-numeric impedance');
    if (z.r <= 0) throw new NecError('The solver returned a negative feedpoint resistance');
    points.push({ f, z });
  }
  if (!points.length) throw new NecError('The solver produced no results');
  const pattern: GainPoint[] = [];
  const rp = text.split(/-+ RADIATION PATTERNS -+/)[1];
  if (rp) for (const l of rp.split('\n')) {
    const v = l.match(/^\s*([\d.]+)\s+([\d.]+)\s+(-?[\d.]+)\s*(-?[\d.]+)\s*(-?[\d.]+)\s/);
    if (v) pattern.push({ elevation: 90 - Number(v[1]), phi: Number(v[2]), gain: Number(v[5]) });
  }
  const avg = text.match(/AVERAGE POWER GAIN\s*[:=]\s*([\d.E+-]+)/);
  return { points, pattern, averageGain: avg ? Number(avg[1]) : null };
}
