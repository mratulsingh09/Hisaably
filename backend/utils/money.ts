/**
 * Convert a rupee amount (up to 2 decimal places) to integer paise.
 */
export function toPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

/**
 * Convert integer paise back to rupees with 2 decimal places.
 */
export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

/**
 * Split a total in integer paise into `count` shares that sum exactly to `totalPaise`.
 * Remainder paise are distributed +1 paise to the first `remainder` shares.
 */
export function splitEquallyInPaise(totalPaise: number, count: number): number[] {
  if (count <= 0) {
    throw new Error('Count must be greater than 0');
  }
  const base = Math.floor(totalPaise / count);
  const remainder = totalPaise - base * count;
  const shares: number[] = [];
  for (let i = 0; i < count; i++) {
    shares.push(i < remainder ? base + 1 : base);
  }
  return shares;
}
