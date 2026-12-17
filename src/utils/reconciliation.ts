import { BalanceEntry, BankAccount, Transaction } from '../types';
import { roundMoney } from './formatters';

// ---- Pure, testable helpers for account balances and reconciliation ----

/**
 * Efecto neto en la cuenta de los movimientos posteriores a `fromTime` y hasta
 * `toTime` (inclusive): los ingresos suman, los gastos restan, y en las
 * transferencias resta si la cuenta es origen y suma si es destino.
 */
const sumAccountMovements = (
  accountId: string,
  transactions: Transaction[],
  fromTime: number,
  toTime: number
): number =>
  transactions.reduce((sum, t) => {
    const tTime = new Date(t.date).getTime();
    if (tTime <= fromTime || tTime > toTime) return sum;
    let next = sum;
    if (t.accountId === accountId) next += t.type === 'income' ? t.amount : -t.amount;
    if (t.type === 'transfer' && t.toAccountId === accountId) next += t.amount;
    return next;
  }, 0);

/** Último saldo declarado hasta `asOf` (inclusive), por fecha y no por posición. */
export const getLastDeclaredEntry = (
  account: BankAccount,
  asOf?: Date
): BalanceEntry | undefined => {
  const limit = asOf ? asOf.getTime() : Infinity;
  return account.balanceHistory.reduce<BalanceEntry | undefined>((latest, entry) => {
    const time = new Date(entry.date).getTime();
    if (time > limit) return latest;
    return !latest || time >= new Date(latest.date).getTime() ? entry : latest;
  }, undefined);
};

/**
 * Saldo total de la cuenta en `asOf`: el último saldo declarado más los
 * movimientos registrados después. Los anteriores a esa declaración ya están
 * incluidos en ella.
 *
 * Una cuenta que nunca ha declarado saldo parte de 0. Si tiene declaraciones
 * pero todas son posteriores a `asOf`, su saldo de entonces no se conoce: 0.
 */
export const getBalanceAsOf = (
  account: BankAccount,
  transactions: Transaction[],
  asOf: Date
): number => {
  const declared = getLastDeclaredEntry(account, asOf);
  if (!declared && account.balanceHistory.length > 0) return 0;
  const fromTime = declared ? new Date(declared.date).getTime() : -Infinity;
  return roundMoney(
    (declared?.amount ?? 0) +
      sumAccountMovements(account.id, transactions, fromTime, asOf.getTime())
  );
};

/**
 * Saldo implícito de una cuenta a fecha `toDate`, partiendo del último saldo
 * declarado a fecha `fromDate` (o antes) y sumando el efecto neto de los
 * movimientos de esa cuenta ocurridos estrictamente después de `fromDate` y
 * hasta `toDate` (inclusive): los ingresos con `accountId` = cuenta suman,
 * los gastos restan, y en las transferencias resta si la cuenta es origen
 * (`accountId`) y suma si es destino (`toAccountId`).
 *
 * Devuelve `null` cuando no hay saldo previo declarado con el que anclar el
 * cálculo (p. ej. `fromDate` ausente o cuenta sin ningún `balanceHistory`
 * anterior a esa fecha) — no aplicable.
 */
export const computeImpliedBalance = (
  account: BankAccount,
  transactions: Transaction[],
  fromDate: string | undefined,
  toDate: string
): number | null => {
  if (!fromDate) return null;

  const fromTime = new Date(fromDate).getTime();

  const priorEntries = account.balanceHistory
    .filter((entry) => new Date(entry.date).getTime() <= fromTime)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  if (priorEntries.length === 0) return null;

  const base = priorEntries[0].amount;
  const toTime = new Date(toDate).getTime();

  return base + sumAccountMovements(account.id, transactions, fromTime, toTime);
};

/**
 * Descuadre entre el saldo declarado por el usuario y el saldo implícito
 * calculado a partir del histórico y los movimientos.
 *
 * Positivo: el usuario declaró más de lo esperado (sobra dinero).
 * Negativo: el usuario declaró menos de lo esperado (falta dinero).
 * `null` cuando no hay saldo implícito con el que comparar (no aplicable).
 */
export const computeDiscrepancy = (
  declared: number,
  implied: number | null
): number | null => {
  if (implied === null) return null;
  return declared - implied;
};
