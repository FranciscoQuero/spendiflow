import { Transaction } from '../types';
import { computeMonthlyAverage, computeMonthlyTotals, filterCategoryExpenses } from './categoryTrend';
import { computePieSlices, findPieSliceAt, pieSlicePath } from './pie';

const tx = (overrides: Partial<Transaction>): Transaction => ({
  id: 't1',
  type: 'expense',
  amount: 10,
  concept: 'x',
  categoryId: 'casa',
  scope: 'personal',
  date: '2026-12-05T12:00:00.000Z',
  month: 12,
  year: 2026,
  createdAt: '2026-12-05T12:00:00.000Z',
  ...overrides,
});
const now = new Date(2026, 11, 17, 12);

describe('filterCategoryExpenses', () => {
  it('descarta otras categorías, ámbitos, ingresos y ajustes', () => {
    const items = [
      tx({ id: 'ok' }),
      tx({ categoryId: 'ocio' }),
      tx({ scope: 'business' }),
      tx({ type: 'income' }),
      tx({ isAdjustment: true }),
    ];
    expect(filterCategoryExpenses(items, 'casa', 'personal').map((t) => t.id)).toEqual(['ok']);
    expect(filterCategoryExpenses(items, 'casa')).toHaveLength(2);
  });
});

describe('computeMonthlyTotals', () => {
  it('rellena con ceros hasta un mínimo de 6 meses y cruza el año', () => {
    const months = computeMonthlyTotals(
      [tx({ date: '2026-11-05T12:00:00.000Z' }), tx({ amount: 5 })],
      new Date(2027, 1, 1),
      new Date(2027, 1, 10)
    );
    expect(months.map((m) => [m.year, m.month, m.total])).toEqual([
      [2026, 9, 0],
      [2026, 10, 0],
      [2026, 11, 10],
      [2026, 12, 5],
      [2027, 1, 0],
      [2027, 2, 0],
    ]);
  });

  it('nunca pasa de 12 meses y siempre incluye el mes del ancla', () => {
    const old = [tx({ date: '2024-01-05T12:00:00.000Z' })];
    expect(computeMonthlyTotals(old, now, now)).toHaveLength(12);
    const past = computeMonthlyTotals(old, new Date(2024, 5, 1), now);
    expect(past[past.length - 1]).toMatchObject({ year: 2024, month: 6 });
    const edge = computeMonthlyTotals(old, new Date(2026, 0, 1), now);
    expect(edge[0]).toMatchObject({ year: 2026, month: 1 });
  });
});

describe('computeMonthlyAverage', () => {
  it('excluye el mes en curso y los meses previos al primer gasto', () => {
    const months = [
      { year: 2026, month: 9, total: 0 },
      { year: 2026, month: 10, total: 100 },
      { year: 2026, month: 11, total: 0 },
      { year: 2026, month: 12, total: 999 },
    ];
    expect(computeMonthlyAverage(months, now)).toBe(50);
    expect(computeMonthlyAverage([months[3]], now)).toBeUndefined();
  });
});

describe('pastel', () => {
  const slices = computePieSlices([25, 25, 50]);

  it('localiza la porción pulsada en sentido horario desde las 12', () => {
    expect(findPieSliceAt(slices, 100, 150, 50)).toBe(0);
    expect(findPieSliceAt(slices, 100, 150, 150)).toBe(1);
    expect(findPieSliceAt(slices, 100, 40, 100)).toBe(2);
    expect(findPieSliceAt(slices, 100, 2, 2)).toBe(-1);
  });

  it('dibuja el círculo completo cuando solo hay una categoría', () => {
    expect(pieSlicePath(computePieSlices([10])[0], 100).match(/A /g)).toHaveLength(2);
  });
});
