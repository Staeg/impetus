/** Hex coordinates. Pointy-top hexes of radius 1, axial (q, r), laid on the XZ plane. */
export type Hex = readonly [q: number, r: number];

const S3 = Math.sqrt(3);
export const WORLD_SIDE = 5;

/** Neighbour i lies at angle 60*i degrees; edge i runs from corner i to corner i+1. */
export const DIRS: readonly Hex[] = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
export const CORNERS = Array.from({ length: 6 }, (_, i) => {
  const a = ((60 * i - 30) * Math.PI) / 180;
  return [Math.cos(a), Math.sin(a)] as const;
});
export const NORMALS = Array.from({ length: 6 }, (_, i) => {
  const a = (60 * i * Math.PI) / 180;
  return [Math.cos(a), Math.sin(a)] as const;
});

export const key = (q: number, r: number) => `${q},${r}`;
export const centre = (q: number, r: number): [number, number] => [S3 * (q + r / 2), 1.5 * r];
export const neighbours = ([q, r]: Hex): Hex[] => DIRS.map(([a, b]) => [q + a, r + b]);

export function allPlaces(side = WORLD_SIDE): Hex[] {
  const n = side - 1;
  const out: Hex[] = [];
  for (let q = -n; q <= n; q++)
    for (let r = Math.max(-n, -q - n); r <= Math.min(n, -q + n); r++) out.push([q, r]);
  return out;
}

export function hexAt(x: number, z: number): Hex {
  const r = z / 1.5;
  const q = x / S3 - r / 2;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(-q - r);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  const ds = Math.abs(rs + q + r);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  return [rq + 0, rr + 0];
}
