import { parseAmount, parseNumber, roundMoney, formatAmountForInput, toLocalDateKey, formatCurrency } from './formatters';

describe('parseAmount', () => {
  it.each([
    ['12,50', 12.5],
    ['12.50', 12.5],
    ['1.500', 1500],
    ['1,500', 1500],
    ['1.234,56', 1234.56],
    ['1,234.56', 1234.56],
    ['1.234.567', 1234567],
    ['0,125', 0.13],
    ['0.5', 0.5],
    ['-150', -150],
    ['-1.500,25', -1500.25],
    [' 42 € ', 42],
    ['7', 7],
  ])('parses %s as %s', (input, expected) => {
    expect(parseAmount(input)).toBe(expected);
  });

  it.each(['', 'abc', '12abc', '1.2.3', '-', ',', '1.23.456'])('rejects %s', (input) => {
    expect(parseAmount(input)).toBeNaN();
  });

  it('parseNumber returns 0 for invalid input', () => {
    expect(parseNumber('abc')).toBe(0);
    expect(parseNumber('1.500')).toBe(1500);
  });
});

describe('roundMoney', () => {
  it('removes floating point residue', () => {
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
    expect(roundMoney(4 - 1.01 - 2.02)).toBe(0.97);
  });
});

describe('formatAmountForInput', () => {
  it('uses the language decimal separator', () => {
    expect(formatAmountForInput(12.5, 'es')).toBe('12,50');
    expect(formatAmountForInput(12.5, 'en')).toBe('12.50');
    expect(formatAmountForInput(100, 'es')).toBe('100');
  });
});

describe('toLocalDateKey', () => {
  it('uses the local day, not UTC', () => {
    const justAfterMidnight = new Date(2026, 2, 1, 0, 30);
    expect(toLocalDateKey(justAfterMidnight.toISOString())).toBe('2026-03-01');
  });
});

describe('formatCurrency symbol position', () => {
  it('puts the symbol after the amount in Spanish', () => {
    expect(formatCurrency(1234.5, '€', 'es-ES')).toMatch(/^1\.?234,50 €$/);
  });
  it('puts the symbol before the amount in English', () => {
    expect(formatCurrency(1234.5, '$', 'en-US')).toBe('$1,234.50');
    expect(formatCurrency(-7500, '$', 'en-US')).toBe('-$7,500.00');
    expect(formatCurrency(-0.001, '$', 'en-US')).toBe('$0.00');
  });
});
