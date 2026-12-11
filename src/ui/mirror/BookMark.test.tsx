import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BadgeMark } from '@/ui/review/BoardBadge';
import { BookMark } from './BookMark';

describe('BookMark', () => {
  // owner, 2026-12-11: the small brown square next to a bot move from the user's own book read as
  // nothing; it is the Book badge's open book now, named for screen readers as before.
  it("draws the Book badge's open book, named 'From your book'", () => {
    const html = renderToStaticMarkup(<BookMark />);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="From your book"');
    expect(html).toContain('title="From your book"');
    expect(html).toContain(renderToStaticMarkup(<BadgeMark mark="book" />));
  });
});
