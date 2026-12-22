/** Ground and feedline data. Every entry names its source; see docs/data-sources.md. */
export type Ground = { id: string; label: string; eps: number; sigma: number; sea?: boolean };
const CEBIK = 'Cebik (W4RNL), after ARRL Antenna Book and Terman';
export const GROUND_SOURCE = CEBIK;
export const GROUNDS: Record<string, Ground> = {
  veryPoor: { id: 'veryPoor', label: 'Very poor: city, industrial', eps: 5, sigma: 0.001 },
  dry: { id: 'dry', label: 'Dry: sandy, flat', eps: 10, sigma: 0.002 },
  poor: { id: 'poor', label: 'Poor: rocky, mountainous', eps: 13, sigma: 0.002 },
  average: { id: 'average', label: 'Average: medium hills, clay', eps: 13, sigma: 0.005 },
  good: { id: 'good', label: 'Good: low hills, rich soil', eps: 14, sigma: 0.01 },
  veryGood: { id: 'veryGood', label: 'Very good: rich, moist soil', eps: 20, sigma: 0.0303 },
  sea: { id: 'sea', label: 'Seawater', eps: 81, sigma: 5, sea: true },
};
/** Matched loss in dB per 100 ft = k1*sqrt(f) + k2*f, f in MHz. */
export type Line = { id: string; label: string; z0: number; vf: number; k1: number; k2: number; source: string; /** Highest rated voltage, RMS, for one named product. Ladder line has no published rating here. */ volts?: number; voltsFor?: string };
const n7ws = (id: string, label: string, z0: number, vf: number, at50: number): Line =>
  ({ id, label, z0, vf, k1: at50 / Math.sqrt(50), k2: 0, source: 'N7WS, measured at 50 MHz, scaled by sqrt(f)' });
const TMS = 'Times Microwave k1/k2', TAB = 'Fit to published table (10, 30, 50 MHz)';
export const LINES: Record<string, Line> = {
  rg58: { id: 'rg58', label: 'RG-58', z0: 50, vf: 0.66, k1: 0.4449, k2: 0, source: TAB, volts: 1900, voltsFor: 'Belden 8240' },
  rg8x: { id: 'rg8x', label: 'RG-8X', z0: 50, vf: 0.8, k1: 0.3533, k2: 0, source: TAB, volts: 300, voltsFor: 'Belden 9258' },
  rg213: { id: 'rg213', label: 'RG-213', z0: 50, vf: 0.66, k1: 0.2198, k2: 0, source: TAB, volts: 3700, voltsFor: 'Belden 8267' },
  lmr240: { id: 'lmr240', label: 'LMR-240', z0: 50, vf: 0.84, k1: 0.24208, k2: 0.00033, source: TMS, volts: 1060, voltsFor: 'Times Microwave LMR-240' },
  lmr400: { id: 'lmr400', label: 'LMR-400', z0: 50, vf: 0.86, k1: 0.12229, k2: 0.00026, source: TMS, volts: 1760, voltsFor: 'Times Microwave LMR-400' },
  w551: n7ws('w551', '450-ohm window line, 18 AWG solid (Wireman 551)', 405, 0.902, 0.33),
  w554: n7ws('w554', '450-ohm window line, 14 AWG stranded (Wireman 554)', 359, 0.928, 0.41),
  w551wet: n7ws('w551wet', 'Wireman 551, wet', 387, 0.864, 5.8),
  w554wet: n7ws('w554wet', 'Wireman 554, wet', 343, 0.887, 6.1),
};
