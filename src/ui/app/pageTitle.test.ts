import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { en } from '@/i18n/messages/en';

test("the landing page's title is the site's own, as in index.html", () => {
  const html = readFileSync('index.html', 'utf8');
  expect(html).toContain(`<title>${en.pageTitles.site}</title>`);
});
