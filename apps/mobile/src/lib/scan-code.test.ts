import { describe, expect, it } from '@jest/globals';
import { personFromCode, slugOf } from './scan-code';

const web = 'https://app.example.com';

describe('slugOf', () => {
  it('knows a card of ours however it was opened', () => {
    expect(slugOf('https://app.example.com/c/nour-hassan-ah95?via=qr', web)).toBe('nour-hassan-ah95');
    expect(slugOf('https://app.example.com/c/nour/', web)).toBe('nour');
  });
  it('is not taken in by another site, another page or plain text', () => {
    expect(slugOf('https://other.example.com/c/nour', web)).toBeNull();
    expect(slugOf('https://app.example.com/leads', web)).toBeNull();
    expect(slugOf('BEGIN:VCARD', web)).toBeNull();
  });
});

describe('personFromCode', () => {
  it('reads a contact written in the code', async () => {
    const who = await personFromCode('BEGIN:VCARD\nVERSION:3.0\nFN:Mona Adel\nTEL:+201001234567\nEMAIL:mona@example.com\nEND:VCARD');
    expect(who).toMatchObject({ name: 'Mona Adel', phones: ['+201001234567'], emails: ['mona@example.com'] });
  });
  it('keeps any other link as a website, and nothing for plain text', async () => {
    expect(await personFromCode('https://shop.example.org')).toMatchObject({ website: 'https://shop.example.org', name: null });
    expect(await personFromCode('hello')).toBeNull();
  });
});
