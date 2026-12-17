import { Transaction, TransactionScope } from '../types';

export interface MonthlyTotal {
  year: number;
  month: number; // 1-12
  total: number;
}

const MIN_MONTHS = 6;
const MAX_MONTHS = 12;

const indexOf = (year: number, month: number): number => year * 12 + (month - 1);
const indexOfDate = (date: Date): number => indexOf(date.getFullYear(), date.getMonth() + 1);

/** Gastos reales (sin ajustes de conciliación) de una categoría y ámbito. */
export const filterCategoryExpenses = (
  transactions: Transaction[],
  categoryId: string,
  scope?: TransactionScope
): Transaction[] =>
  transactions.filter(
    (tx) =>
      tx.type === 'expense' &&
      !tx.isAdjustment &&
      tx.categoryId === categoryId &&
      (scope === undefined || tx.scope === scope)
  );

/**
 * Total por mes natural, con los meses sin gasto a 0. La ventana termina en el
 * mes actual (o en el de `anchor`, si este queda fuera) y abarca desde el
 * primer gasto, con un mínimo de 6 y un máximo de 12 meses.
 */
export const computeMonthlyTotals = (
  expenses: Transaction[],
  anchor: Date,
  now: Date = new Date()
): MonthlyTotal[] => {
  const totals = new Map<number, number>();
  expenses.forEach((tx) => {
    const index = indexOfDate(new Date(tx.date));
    totals.set(index, (totals.get(index) ?? 0) + tx.amount);
  });

  const anchorIndex = indexOfDate(anchor);
  const current = indexOfDate(now);
  const end = anchorIndex > current - MAX_MONTHS ? Math.max(current, anchorIndex) : anchorIndex;
  const first = totals.size > 0 ? Math.min(...totals.keys()) : end;
  const wanted = end - Math.min(first, anchorIndex) + 1;
  const count = Math.min(Math.max(wanted, MIN_MONTHS), MAX_MONTHS);

  return Array.from({ length: count }, (_, i) => {
    const index = end - count + 1 + i;
    return {
      year: Math.floor(index / 12),
      month: (index % 12) + 1,
      total: totals.get(index) ?? 0,
    };
  });
};

/**
 * Media mensual de los meses completos (sin el mes en curso, que la falsearía)
 * desde el primer mes con gasto. `undefined` si aún no hay ninguno.
 */
export const computeMonthlyAverage = (
  months: MonthlyTotal[],
  now: Date = new Date()
): number | undefined => {
  const current = indexOfDate(now);
  const complete = months.filter((m) => indexOf(m.year, m.month) < current);
  const firstWithData = complete.findIndex((m) => m.total > 0);
  if (firstWithData === -1) return undefined;
  const relevant = complete.slice(firstWithData);
  return relevant.reduce((sum, m) => sum + m.total, 0) / relevant.length;
};
