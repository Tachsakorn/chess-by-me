import { afterEach, describe, expect, it, vi } from 'vitest';
import { perfMark } from './perfMark';

describe('perfMark', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    performance.clearMarks();
  });

  it('puts a named mark on the timeline', () => {
    perfMark('cbm:test');
    expect(performance.getEntriesByName('cbm:test', 'mark')).toHaveLength(1);
  });

  it('keeps only the latest mark of a name', () => {
    perfMark('cbm:test');
    perfMark('cbm:test');
    perfMark('cbm:other');
    expect(performance.getEntriesByName('cbm:test', 'mark')).toHaveLength(1);
    expect(performance.getEntriesByName('cbm:other', 'mark')).toHaveLength(1);
  });

  it('does nothing where there is no timeline', () => {
    vi.stubGlobal('performance', undefined);
    expect(() => perfMark('cbm:test')).not.toThrow();
  });

  it('never throws when the timeline refuses a mark', () => {
    vi.stubGlobal('performance', {
      clearMarks: () => {},
      mark: () => {
        throw new Error('refused');
      },
    });
    expect(() => perfMark('cbm:test')).not.toThrow();
  });
});
