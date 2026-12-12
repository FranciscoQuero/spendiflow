import { advanceDate } from './recurrence';

// Las fechas se construyen en hora local para que los tests no dependan de la
// zona horaria de la máquina.
const local = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).toISOString();
const parts = (iso: string) => {
  const d = new Date(iso);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours()];
};

describe('advanceDate', () => {
  it('advances a normal month keeping the day and time', () => {
    expect(parts(advanceDate(local(2026, 3, 15, 10), 'monthly'))).toEqual([2026, 4, 15, 10]);
  });

  it('clamps to end of month when the target month is shorter (31 Jan -> Feb)', () => {
    expect(parts(advanceDate(local(2026, 1, 31), 'monthly'))).toEqual([2026, 2, 28, 12]);
  });

  it('clamps to end of month on a leap year (31 Jan 2028 -> 29 Feb)', () => {
    expect(parts(advanceDate(local(2028, 1, 31), 'monthly'))).toEqual([2028, 2, 29, 12]);
  });

  it('advances a quarter, clamping when needed (31 Jan -> 30 Apr)', () => {
    expect(parts(advanceDate(local(2026, 1, 31), 'quarterly'))).toEqual([2026, 4, 30, 12]);
  });

  it('advances a year, preserving the day when possible', () => {
    expect(parts(advanceDate(local(2026, 6, 10), 'yearly'))).toEqual([2027, 6, 10, 12]);
  });

  it('clamps a yearly advance from a leap day (29 Feb 2028 -> 28 Feb 2029)', () => {
    expect(parts(advanceDate(local(2028, 2, 29), 'yearly'))).toEqual([2029, 2, 28, 12]);
  });

  it('advances a week by exactly 7 days', () => {
    expect(parts(advanceDate(local(2026, 8, 26), 'weekly'))).toEqual([2026, 9, 2, 12]);
  });

  it('rolls over to the next year when advancing a month from December', () => {
    expect(parts(advanceDate(local(2026, 12, 15), 'monthly'))).toEqual([2027, 1, 15, 12]);
  });

  it('keeps the anchor day after a clamped month (31 -> 28 Feb -> 31 Mar)', () => {
    const feb = advanceDate(local(2026, 1, 31), 'monthly', 31);
    expect(parts(feb)).toEqual([2026, 2, 28, 12]);
    expect(parts(advanceDate(feb, 'monthly', 31))).toEqual([2026, 3, 31, 12]);
  });

  it('does not shift the day for dates created just after local midnight', () => {
    const iso = new Date(2026, 0, 31, 0, 30).toISOString();
    const feb = advanceDate(iso, 'monthly', 31);
    const mar = advanceDate(feb, 'monthly', 31);
    expect(parts(mar).slice(0, 3)).toEqual([2026, 3, 31]);
  });

  it('throws on an invalid date', () => {
    expect(() => advanceDate('not-a-date', 'monthly')).toThrow();
  });
});
