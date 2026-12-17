import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SwitchRow } from './GroupedList';

// R4 Task 7: a switch row can carry a note under its label (the background status line), as a
// Row does (the Depth warning), read out as the switch's description.
describe('SwitchRow', () => {
  it('draws the note under the label and names it as the switch description', () => {
    const html = renderToStaticMarkup(
      <SwitchRow label="Analyze" checked onChange={() => {}} note="Working" noteId="n1" />,
    );
    expect(html).toContain('<span id="n1"');
    expect(html).toContain('>Working</span>');
    expect(html).toContain('aria-describedby="n1"');
  });

  it('has no note and no description without one', () => {
    const html = renderToStaticMarkup(<SwitchRow label="Sound" checked onChange={() => {}} />);
    expect(html).not.toContain('aria-describedby');
    expect(html).not.toContain('id=');
  });
});
