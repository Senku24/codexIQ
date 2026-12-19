export type Rect = { x: number; y: number; w: number; h: number };

/**
 * Squarified treemap (Bruls, Huijsen, van Wijk). Returns one rectangle per value, in input order.
 * Rectangles tile the container exactly, so they never overlap.
 */
export function squarify(values: number[], box: Rect): Rect[] {
  const total = values.reduce((a, b) => a + b, 0);
  const out: Rect[] = new Array(values.length);
  if (total <= 0 || box.w <= 0 || box.h <= 0) return out.fill({ x: box.x, y: box.y, w: 0, h: 0 });

  const scale = (box.w * box.h) / total;
  const order = values.map((v, i) => ({ i, a: v * scale })).sort((p, q) => q.a - p.a);
  let rest = { ...box };
  let row: { i: number; a: number }[] = [];

  const worst = (r: typeof row, side: number) => {
    const s = r.reduce((acc, c) => acc + c.a, 0);
    const max = Math.max(...r.map((c) => c.a));
    const min = Math.min(...r.map((c) => c.a));
    return Math.max((side * side * max) / (s * s), (s * s) / (side * side * min));
  };

  const layRow = (r: typeof row) => {
    const s = r.reduce((acc, c) => acc + c.a, 0);
    const horizontal = rest.w >= rest.h; // lay the row along the shorter side
    if (horizontal) {
      const h = s / rest.w;
      let x = rest.x;
      for (const c of r) {
        const w = c.a / h;
        out[c.i] = { x, y: rest.y, w, h };
        x += w;
      }
      rest = { x: rest.x, y: rest.y + h, w: rest.w, h: rest.h - h };
    } else {
      const w = s / rest.h;
      let y = rest.y;
      for (const c of r) {
        const h = c.a / w;
        out[c.i] = { x: rest.x, y, w, h };
        y += h;
      }
      rest = { x: rest.x + w, y: rest.y, w: rest.w - w, h: rest.h };
    }
  };

  for (const item of order) {
    const side = Math.min(rest.w, rest.h);
    const candidate = [...row, item];
    if (row.length === 0 || worst(candidate, side) <= worst(row, side)) {
      row = candidate;
    } else {
      layRow(row);
      row = [item];
    }
  }
  if (row.length) layRow(row);
  return out;
}
