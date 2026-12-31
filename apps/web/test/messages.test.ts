import { describe, expect, it } from 'vitest';
import { fraction, percent, whole } from '@/lib/format';
import { classLabel, stanceKey } from '@/lib/game';
import { MESSAGES } from '@/lib/i18n';
import siegesEn from '@/sieges/messages/en.json';
import siegesRu from '@/sieges/messages/ru.json';

const keys = (o: object, prefix = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === 'object' ? keys(v as object, `${prefix}${k}.`) : [`${prefix}${k}`],
  );

describe('messages', () => {
  it('every language has the keys of ru.json', () => {
    expect(keys(MESSAGES.en).sort()).toEqual(keys(MESSAGES.ru).sort());
  });

  // Languages have different plural forms (ru: one/few/many/other, en: one/other).
  it('the map has the same keys in both languages', () => {
    const base = (o: object) =>
      [...new Set(keys(o).map((k) => k.replace(/_(zero|one|two|few|many|other)$/, '')))].sort();
    expect(base(siegesEn)).toEqual(base(siegesRu));
  });
});

describe('game codes', () => {
  it('names classes and stances', () => {
    expect(classLabel('ru', 16)).toBe('Мистик');
    expect(classLabel('en', 99)).toBe('#99');
    expect([stanceKey(16, 1), stanceKey(16, 2), stanceKey(32, 1), stanceKey(12, 0)]).toEqual([
      'awakening',
      'succession',
      'ascension',
      'none',
    ]);
  });
});

describe('numbers', () => {
  it('keep one digit and a dot', () => {
    expect([percent(56), percent(81.134), fraction(3.8), whole(110006.6)]).toEqual(['56.0%', '81.1%', '3.8', '110007']);
  });
});
