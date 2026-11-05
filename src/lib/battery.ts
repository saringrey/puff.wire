/** Open-circuit voltage of a single Li-ion cell for a state of charge, for the battery readout. */
export function ocvFromSoc(soc: number): number {
  const pts: Array<[number, number]> = [
    [0, 3.3], [5, 3.5], [20, 3.65], [50, 3.8], [80, 4.0], [100, 4.2],
  ];
  for (let i = 1; i < pts.length; i++) {
    const [s1, v1] = pts[i]!;
    const [s0, v0] = pts[i - 1]!;
    if (soc <= s1) return v0 + ((soc - s0) / (s1 - s0)) * (v1 - v0);
  }
  return 4.2;
}
