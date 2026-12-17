export interface PieSlice {
  /** Ángulos en radianes, en sentido horario desde las 12. */
  start: number;
  end: number;
}

const FULL_CIRCLE = Math.PI * 2;

/** Reparte el círculo proporcionalmente a `values`. */
export const computePieSlices = (values: number[]): PieSlice[] => {
  const total = values.reduce((sum, v) => sum + v, 0);
  if (total <= 0) return values.map(() => ({ start: 0, end: 0 }));
  let cursor = 0;
  return values.map((value) => {
    const start = cursor;
    cursor += (value / total) * FULL_CIRCLE;
    return { start, end: cursor };
  });
};

/** Path SVG de una porción en un círculo de centro (r, r) y radio r. */
export const pieSlicePath = ({ start, end }: PieSlice, r: number): string => {
  const point = (angle: number) =>
    `${(r + r * Math.sin(angle)).toFixed(3)} ${(r - r * Math.cos(angle)).toFixed(3)}`;
  // Un arco SVG no puede dar la vuelta completa: se parte en dos mitades.
  if (end - start >= FULL_CIRCLE - 1e-6) {
    return `M ${point(0)} A ${r} ${r} 0 0 1 ${point(Math.PI)} A ${r} ${r} 0 0 1 ${point(0)} Z`;
  }
  const largeArc = end - start > Math.PI ? 1 : 0;
  return `M ${r} ${r} L ${point(start)} A ${r} ${r} 0 ${largeArc} 1 ${point(end)} Z`;
};

/** Índice de la porción que contiene el punto (x, y), o -1 si cae fuera del círculo. */
export const findPieSliceAt = (slices: PieSlice[], r: number, x: number, y: number): number => {
  const dx = x - r;
  const dy = y - r;
  if (Math.hypot(dx, dy) > r) return -1;
  const angle = (Math.atan2(dx, -dy) + FULL_CIRCLE) % FULL_CIRCLE;
  return slices.findIndex((s) => angle >= s.start && angle < s.end);
};
