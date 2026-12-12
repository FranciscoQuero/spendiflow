import { RecurrenceFrequency } from '../types';

const daysInMonth = (year: number, monthIndex0: number): number => {
  // Día 0 del mes siguiente = último día del mes `monthIndex0` (hora local).
  return new Date(year, monthIndex0 + 1, 0).getDate();
};

/**
 * Avanza una fecha ISO según la frecuencia indicada, trabajando con el
 * calendario local del usuario (no UTC) para que el día no se desplace por
 * la zona horaria.
 *
 * Para 'monthly' | 'quarterly' | 'yearly' usa `anchorDay` (el día del mes en
 * que se configuró la regla) si se indica, o el día de la fecha de partida,
 * haciendo clamp a fin de mes cuando el mes destino tiene menos días. Con
 * `anchorDay` el clamp no es permanente: 31 ene → 28 feb → 31 mar.
 */
export const advanceDate = (
  iso: string,
  frequency: RecurrenceFrequency,
  anchorDay?: number
): string => {
  const date = new Date(iso);
  if (isNaN(date.getTime())) {
    throw new Error(`Invalid date passed to advanceDate: ${iso}`);
  }

  if (frequency === 'weekly') {
    const result = new Date(date);
    result.setDate(result.getDate() + 7);
    return result.toISOString();
  }

  const monthsToAdd = frequency === 'monthly' ? 1 : frequency === 'quarterly' ? 3 : 12;

  const year = date.getFullYear();
  const month = date.getMonth();
  const day = anchorDay && anchorDay >= 1 && anchorDay <= 31 ? anchorDay : date.getDate();

  const targetMonthTotal = month + monthsToAdd;
  const targetYear = year + Math.floor(targetMonthTotal / 12);
  const targetMonth = ((targetMonthTotal % 12) + 12) % 12;
  const targetDay = Math.min(day, daysInMonth(targetYear, targetMonth));

  const result = new Date(date);
  result.setFullYear(targetYear, targetMonth, targetDay);
  return result.toISOString();
};
