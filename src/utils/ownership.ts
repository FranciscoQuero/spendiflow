import { BankAccount, Transaction } from '../types';
import { roundMoney } from './formatters';

// ---- Titularidad: qué parte de cada movimiento cuenta para el usuario ----
//
// Los movimientos se guardan siempre con su importe REAL (lo que sale o entra
// de la cuenta). En una cuenta compartida solo cuenta la parte del usuario:
// un gasto de 50 € en una cuenta al 50 % es un gasto propio de 25 €.

/** Titularidad (0-1) del usuario en una cuenta. Sin cuenta, el movimiento es 100 % suyo. */
const shareOf = (accountId: string | undefined, accounts: BankAccount[]): number | undefined =>
  accountId ? accounts.find((a) => a.id === accountId)?.ownershipShare : undefined;

/**
 * Titularidad aplicable a un gasto/ingreso. Si la cuenta ya no existe se usa
 * la copia guardada al borrarla (`ownershipShare`), para no alterar el
 * histórico. En transferencias siempre es 1: no son gasto ni ingreso.
 */
export const getTransactionShare = (transaction: Transaction, accounts: BankAccount[]): number => {
  if (transaction.type === 'transfer') return 1;
  return shareOf(transaction.accountId, accounts) ?? transaction.ownershipShare ?? 1;
};

/** Importe del gasto/ingreso que le corresponde al usuario. */
export const getMyTransactionAmount = (
  transaction: Transaction,
  accounts: BankAccount[]
): number => {
  const share = getTransactionShare(transaction, accounts);
  return share === 1 ? transaction.amount : roundMoney(transaction.amount * share);
};

/** Copia de los movimientos con `amount` reducido a la parte del usuario, para resúmenes. */
export const toMyTransactions = (
  transactions: Transaction[],
  accounts: BankAccount[]
): Transaction[] =>
  transactions.map((tx) => {
    const amount = getMyTransactionAmount(tx, accounts);
    return amount === tx.amount ? tx : { ...tx, amount };
  });

/**
 * Variación del patrimonio por una transferencia: pasar 500 € de una cuenta
 * propia a una compartida al 50 % lo reduce en 250 €.
 */
export const getTransferNetWorthEffect = (
  amount: number,
  fromAccountId: string | undefined,
  toAccountId: string | undefined,
  accounts: BankAccount[]
): number => {
  const from = shareOf(fromAccountId, accounts);
  const to = shareOf(toAccountId, accounts);
  // Si falta alguna de las dos cuentas no se puede saber el efecto.
  if (from === undefined || to === undefined) return 0;
  return roundMoney(amount * (to - from));
};
