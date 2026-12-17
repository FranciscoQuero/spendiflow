import { BankAccount, Transaction } from '../types';
import {
  getAccountBalance,
  getMyAvailableBalance,
  getMyShareBalance,
  getNetWorth,
} from '../hooks/useAccounts';
import { computePeriodSummary } from '../hooks/useTransactions';
import { computeMonthlyNetWorthSeries } from './netWorthHistory';
import { getBalanceAsOf } from './reconciliation';
import { getMyTransactionAmount, getTransferNetWorthEffect, toMyTransactions } from './ownership';

const account = (overrides: Partial<BankAccount>): BankAccount => ({
  id: 'shared',
  name: 'BBVA',
  bankName: 'BBVA',
  role: 'shared',
  ownershipShare: 0.5,
  archived: false,
  balanceHistory: [{ id: 'b1', amount: 1000, date: '2026-01-31T10:00:00.000Z' }],
  createdAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const tx = (overrides: Partial<Transaction>): Transaction => ({
  id: 't1',
  type: 'expense',
  amount: 50,
  concept: 'Compra',
  categoryId: 'comida',
  accountId: 'shared',
  scope: 'personal',
  date: '2026-02-10T12:00:00.000Z',
  month: 2,
  year: 2026,
  createdAt: '2026-02-10T12:00:00.000Z',
  ...overrides,
});

const shared = account({});
const own = account({ id: 'own', role: 'personal', ownershipShare: 1 });
const accounts = [shared, own];

const netWorthChange = (transaction: Transaction) =>
  getNetWorth(accounts, [], [], [transaction]) - getNetWorth(accounts, [], [], []);

describe('cuenta compartida al 50 %', () => {
  it('del saldo declarado cuenta la mitad', () => {
    expect(getAccountBalance(shared, [])).toBe(1000);
    expect(getMyShareBalance(shared, [])).toBe(500);
  });

  it('un gasto de 50 son 25 de gasto, de saldo propio y de patrimonio', () => {
    const expense = tx({});
    const summary = computePeriodSummary(toMyTransactions([expense], accounts), []);
    expect(summary.totalExpenses).toBe(25);
    expect(summary.byCategory[0].total).toBe(25);
    expect(getAccountBalance(shared, [expense])).toBe(950);
    expect(getMyAvailableBalance(shared, [], [expense])).toBe(475);
    expect(netWorthChange(expense)).toBe(-25);
  });

  it('un ingreso de 500 son 250 de ingreso y de patrimonio', () => {
    const income = tx({ type: 'income', amount: 500 });
    expect(computePeriodSummary(toMyTransactions([income], accounts), []).totalIncome).toBe(250);
    expect(netWorthChange(income)).toBe(250);
  });

  it('una transferencia desde una cuenta propia resta la mitad, sin ser gasto', () => {
    const transfer = tx({ type: 'transfer', amount: 500, accountId: 'own', toAccountId: 'shared' });
    expect(netWorthChange(transfer)).toBe(-250);
    expect(getTransferNetWorthEffect(500, 'own', 'shared', accounts)).toBe(-250);
    expect(getTransferNetWorthEffect(500, 'shared', 'own', accounts)).toBe(250);
    expect(computePeriodSummary(toMyTransactions([transfer], accounts), []).totalExpenses).toBe(0);
  });

  it('una cuenta propia o un movimiento sin cuenta cuentan enteros', () => {
    expect(getMyTransactionAmount(tx({ accountId: 'own' }), accounts)).toBe(50);
    expect(getMyTransactionAmount(tx({ accountId: undefined }), accounts)).toBe(50);
  });

  it('conserva la titularidad guardada si la cuenta se borró', () => {
    expect(getMyTransactionAmount(tx({ ownershipShare: 0.5 }), [own])).toBe(25);
  });
});

describe('getBalanceAsOf', () => {
  const asOf = new Date('2026-02-28T12:00:00.000Z');

  it('ignora los movimientos anteriores al saldo declarado y los futuros', () => {
    const before = tx({ date: '2026-01-15T12:00:00.000Z' });
    const after = tx({ date: '2026-03-15T12:00:00.000Z' });
    expect(getBalanceAsOf(shared, [before, after], asOf)).toBe(1000);
  });

  it('sin saldo declarado parte de 0', () => {
    const cash = account({ balanceHistory: [] });
    expect(getBalanceAsOf(cash, [tx({ type: 'income', amount: 80 })], asOf)).toBe(80);
  });

  it('antes de la primera declaración el saldo no se conoce', () => {
    expect(getBalanceAsOf(shared, [tx({})], new Date('2026-01-20T12:00:00.000Z'))).toBe(0);
  });

  it('el histórico de patrimonio incluye los movimientos de cada mes', () => {
    const series = computeMonthlyNetWorthSeries([shared], [], [], [tx({})], 12, asOf);
    expect(series.map((p) => p.value)).toEqual([500, 475]);
  });
});
