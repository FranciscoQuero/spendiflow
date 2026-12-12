import fs from 'fs';
import path from 'path';
import es from './es';
import en from './en';

const SRC = path.resolve(__dirname, '..');

const listFiles = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : [];
  });

const resolve = (dict: unknown, key: string): unknown =>
  key.split('.').reduce<unknown>(
    (node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined),
    dict
  );

const usedKeys = Array.from(
  new Set(
    listFiles(SRC).flatMap((file) =>
      Array.from(fs.readFileSync(file, 'utf8').matchAll(/\bt\(\s*'([a-zA-Z0-9_.]+)'/g), (m) => m[1])
    )
  )
).sort();

describe('i18n keys used in code', () => {
  it('finds keys to check', () => {
    expect(usedKeys.length).toBeGreaterThan(50);
  });

  it.each(usedKeys)('%s exists in es and en', (key) => {
    expect(typeof resolve(es, key)).toBe('string');
    expect(typeof resolve(en, key)).toBe('string');
  });
});
