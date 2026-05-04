import { describe, it, expect } from 'vitest';
import { buildCsv } from './csv-export';

describe('buildCsv', () => {
  it('quotes cells containing commas, quotes, and newlines', () => {
    const csv = buildCsv(
      [
        { name: 'Plain', note: 'simple' },
        { name: 'With, comma', note: 'has "quote"' },
        { name: 'multi\nline', note: 'ok' },
      ],
      [
        { header: 'Name', value: (r) => r.name },
        { header: 'Note', value: (r) => r.note },
      ],
    );
    const expected =
      '﻿' +
      'Name,Note\n' +
      'Plain,simple\n' +
      '"With, comma","has ""quote"""\n' +
      '"multi\nline",ok';
    expect(csv).toBe(expected);
  });

  it('renders null/undefined as empty cells', () => {
    const csv = buildCsv(
      [{ a: null, b: undefined, c: 0 }],
      [
        { header: 'A', value: (r) => r.a },
        { header: 'B', value: (r) => r.b },
        { header: 'C', value: (r) => r.c },
      ],
    );
    const lines = csv.replace('﻿', '').split('\n');
    expect(lines[1]).toBe(',,0');
  });
});
