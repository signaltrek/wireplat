export const C = 299.792458; // m·MHz
export const FT = 0.3048;    // m
export const wavelength = (fMHz: number) => C / fMHz;
export const db = (ratio: number) => 10 * Math.log10(ratio);
export const undb = (d: number) => 10 ** (d / 10);
/** AWG to wire radius in metres. */
export const awgRadius = (awg: number) => (0.000127 * 92 ** ((36 - awg) / 39)) / 2;
