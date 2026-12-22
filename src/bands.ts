/** US amateur band edges in MHz, with the frequency each band is modelled at. */
export type Band = { id: string; label: string; lo: number; hi: number; f: number };
export const BANDS: Band[] = [
  { id: '80', label: '80 m', lo: 3.5, hi: 4.0, f: 3.7 }, { id: '60', label: '60 m', lo: 5.33, hi: 5.405, f: 5.36 },
  { id: '40', label: '40 m', lo: 7.0, hi: 7.3, f: 7.12 }, { id: '30', label: '30 m', lo: 10.1, hi: 10.15, f: 10.125 },
  { id: '20', label: '20 m', lo: 14.0, hi: 14.35, f: 14.15 }, { id: '17', label: '17 m', lo: 18.068, hi: 18.168, f: 18.118 },
  { id: '15', label: '15 m', lo: 21.0, hi: 21.45, f: 21.2 }, { id: '12', label: '12 m', lo: 24.89, hi: 24.99, f: 24.94 },
  { id: '10', label: '10 m', lo: 28.0, hi: 29.7, f: 28.4 },
];
export const band = (id: string) => { const b = BANDS.find(b => b.id === id); if (!b) throw new RangeError(`Unknown band ${id}`); return b; };
