import { useStore } from '../store/useStore';
import {
  BankAccount,
  Provision,
  Investment,
  Debt,
  RecurringRule,
  Transaction,
} from '../types';
import { getBalanceAsOf } from '../utils/reconciliation';

// ---- Pure, testable selector functions ----

/** Final del día de hoy: los movimientos con fecha futura aún no afectan al saldo. */
const endOfToday = (): Date => {
  const d = new Date();
  d.setHours(23, 59, 59, 999);
  return d;
};

/** Saldo total actual de la cuenta: último declarado más los movimientos posteriores. */
export const getAccountBalance = (account: BankAccount, transactions: Transaction[]): number =>
  getBalanceAsOf(account, transactions, endOfToday());

export const getProvisionBalance = (provision: Provision): number =>
  provision.entries.reduce((sum, entry) => sum + entry.amount, 0);

export const getAccountProvisionedTotal = (
  accountId: string,
  provisions: Provision[]
): number =>
  provisions
    .filter((p) => p.accountId === accountId && !p.archived)
    .reduce((sum, p) => sum + getProvisionBalance(p), 0);

/** Lo que de verdad se puede gastar/mover: saldo menos suelo menos provisionado. */
export const getAvailableBalance = (
  account: BankAccount,
  provisions: Provision[],
  transactions: Transaction[]
): number => {
  const balance = getAccountBalance(account, transactions);
  const floor = account.floor ?? 0;
  const provisioned = getAccountProvisionedTotal(account.id, provisions);
  return balance - floor - provisioned;
};

/** Parte del usuario en el saldo: en una cuenta al 50 %, la mitad. */
export const getMyShareBalance = (account: BankAccount, transactions: Transaction[]): number =>
  getAccountBalance(account, transactions) * account.ownershipShare;

/** Parte del usuario en lo disponible (el suelo y las huchas son de la cuenta entera). */
export const getMyAvailableBalance = (
  account: BankAccount,
  provisions: Provision[],
  transactions: Transaction[]
): number => getAvailableBalance(account, provisions, transactions) * account.ownershipShare;

/** Valor de una inversión: la entrada más reciente por fecha, o `currentValue` como fallback si no hay histórico. */
export const getInvestmentValue = (investment: Investment): number => {
  if (investment.valueHistory.length === 0) return investment.currentValue ?? 0;
  const sorted = [...investment.valueHistory].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );
  return sorted[sorted.length - 1].value;
};

/**
 * Valor previo de una inversión: la penúltima entrada por fecha, o la última
 * entrada anterior a `beforeDate` cuando se indica. `undefined` si no hay
 * ningún valor anterior con el que comparar.
 */
export const getPreviousInvestmentValue = (
  investment: Investment,
  beforeDate?: string
): number | undefined => {
  const sorted = [...investment.valueHistory].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  if (beforeDate === undefined) {
    if (sorted.length < 2) return undefined;
    return sorted[sorted.length - 2].value;
  }

  const beforeTime = new Date(beforeDate).getTime();
  const priorEntries = sorted.filter((e) => new Date(e.date).getTime() < beforeTime);
  if (priorEntries.length === 0) return undefined;
  return priorEntries[priorEntries.length - 1].value;
};

const outstandingDebt = (debt: Debt): number =>
  Math.max(debt.totalAmount - debt.payments.reduce((sum, p) => sum + p.amount, 0), 0);

export const getNetWorth = (
  accounts: BankAccount[],
  investments: Investment[],
  debts: Debt[],
  transactions: Transaction[]
): number => {
  const accountsTotal = accounts
    .filter((a) => !a.archived)
    .reduce((sum, a) => sum + getMyShareBalance(a, transactions), 0);

  const investmentsTotal = investments.reduce((sum, i) => sum + getInvestmentValue(i), 0);

  const iOweTotal = debts
    .filter((d) => d.direction === 'iOwe')
    .reduce((sum, d) => sum + outstandingDebt(d), 0);

  const owedToMeTotal = debts
    .filter((d) => d.direction === 'owedToMe')
    .reduce((sum, d) => sum + outstandingDebt(d), 0);

  return accountsTotal + investmentsTotal - iOweTotal + owedToMeTotal;
};

export const getDueRecurrences = (
  rules: RecurringRule[],
  asOfDate: string
): RecurringRule[] => {
  // Una regla vence durante todo su día (local), no a la hora exacta en que
  // se creó: se compara con el final del día de `asOfDate`.
  const endOfDay = new Date(asOfDate);
  endOfDay.setHours(23, 59, 59, 999);
  const asOfTime = endOfDay.getTime();
  return rules.filter((r) => r.active && new Date(r.nextDueDate).getTime() <= asOfTime);
};

// ---- Hook: connects the pure selectors to the store ----

export const useAccounts = () => {
  const bankAccounts = useStore((state) => state.bankAccounts);
  const provisions = useStore((state) => state.provisions);
  const investments = useStore((state) => state.investments);
  const debts = useStore((state) => state.debts);
  const recurringRules = useStore((state) => state.recurringRules);
  const transactions = useStore((state) => state.transactions);

  return {
    bankAccounts,
    provisions,
    investments,
    debts,
    recurringRules,
    getProvisionBalance,
    getAccountProvisionedTotal: (accountId: string) =>
      getAccountProvisionedTotal(accountId, provisions),
    getNetWorth: () => getNetWorth(bankAccounts, investments, debts, transactions),
    getDueRecurrences: (asOfDate: string = new Date().toISOString()) =>
      getDueRecurrences(recurringRules, asOfDate),
  };
};
