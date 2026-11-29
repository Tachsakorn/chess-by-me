import { describe, expect, it } from 'vitest';
import { getMessages } from '@/i18n';
import { CONTACT_EMAIL } from './config';
import { contactMailto } from './contact';

const decode = (mailto: string) => {
  const [address, query] = mailto.slice('mailto:'.length).split('?');
  const params = new URLSearchParams(query);
  return { address, subject: params.get('subject'), body: params.get('body') };
};

describe('contactMailto', () => {
  const info = { version: '1.2.3', screen: { width: 390, height: 844 } };

  it('writes to the support address, in English', () => {
    const mail = decode(contactMailto(getMessages(), info));
    expect(CONTACT_EMAIL).toBe('chessbyme.support@gmail.com');
    expect(mail.address).toBe(CONTACT_EMAIL);
    expect(mail.subject).toBe('Chess by me feedback');
    expect(mail.body).toBe(
      ['Tell us what happened:', '', '', 'App version: 1.2.3', 'Screen: 390×844'].join('\r\n'),
    );
  });

  it('adds the game and the move when it comes from a review', () => {
    const fromReview = {
      ...info,
      game: { url: 'https://lichess.org/abcDEF12', move: '8... d5' },
    };
    const body = decode(contactMailto(getMessages(), fromReview)).body!;
    expect(body.endsWith('Game: https://lichess.org/abcDEF12\r\nMove: 8... d5')).toBe(true);
  });

  it('leaves the game line out when the game has no link (a pasted PGN)', () => {
    const pasted = { ...info, game: { url: null, move: '8... d5' } };
    const body = decode(contactMailto(getMessages(), pasted)).body!;
    expect(body).not.toContain('Game:');
    expect(body.endsWith('Move: 8... d5')).toBe(true);
  });

  it('encodes the subject and body so that every mail app reads them', () => {
    const mailto = contactMailto(getMessages(), info);
    expect(mailto).not.toMatch(/\s/); // no raw spaces or new lines
    expect(mailto).toContain('%0D%0A');
  });
});

describe('contactMailto: the last failure (Fable review 1.1 B8-01)', () => {
  const info = { version: '1.1.1', screen: { width: 390, height: 844 } };
  it('adds the code and the detail of the last failed analysis', () => {
    const mail = decode(
      contactMailto(getMessages(), {
        ...info,
        lastError: { code: 'engine-crashed', detail: 'no answer from the engine within 120000 ms' },
      }),
    );
    expect(mail.body?.split('\r\n').at(-1)).toBe(
      'Last error: engine-crashed (no answer from the engine within 120000 ms)',
    );
  });
  it('writes the code alone when there is no detail', () => {
    const mail = decode(
      contactMailto(getMessages(), {
        ...info,
        lastError: { code: 'engine-load-failed', detail: null },
      }),
    );
    expect(mail.body?.split('\r\n').at(-1)).toBe('Last error: engine-load-failed');
  });
  it('says nothing when nothing failed', () => {
    const mail = decode(contactMailto(getMessages(), { ...info, lastError: null }));
    expect(mail.body).not.toContain('Last error');
  });
});
