import { describe, expect, it } from '@jest/globals';
import { peopleInFile, peopleInText, type People } from './people-file';

/** A workbook as Excel writes it: a header in Arabic, a phone kept as a number, and an address that is not one. */
const BOOK = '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';
const buffer = (b64: string) => {
  const b = Buffer.from(b64, 'base64');
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
const none = () => Promise.reject(new Error('not asked for'));

describe('people from a file', () => {
  it('are read from Excel, each row checked', async () => {
    const { rows } = (await peopleInFile('فريق.xlsx', async () => buffer(BOOK), none)) as People;
    expect(rows.map((r) => [r.email, r.name, r.phone, r.team, r.role, r.problem])).toEqual([
      ['mariam@company.com', 'مريم خالد', '01001234567', 'المبيعات', 'MANAGER', undefined],
      ['omar@company', 'عمر عادل', '01112345678', 'المبيعات', 'EMPLOYEE', 'badEmail'],
    ]);
  });

  it('are read from CSV', async () => {
    const { rows } = (await peopleInFile('team.CSV', none, async () => '\ufeffName;Email\r\nMona;mona@x.com\r\n')) as People;
    expect(rows).toMatchObject([{ name: 'Mona', email: 'mona@x.com' }]);
  });

  it('say what is wrong with a file', async () => {
    expect(await peopleInFile('team.pdf', none, none)).toBe('type');
    expect(await peopleInFile('team.xlsx', async () => buffer('AAAA'), none)).toBe('read');
    expect(await peopleInFile('team.csv', none, async () => 'Name,Phone\nMona,1')).toBe('noEmail');
    expect(await peopleInFile('team.csv', none, async () => 'Name,Email\n')).toBe('empty');
  });
});

describe('people pasted', () => {
  it('are an address a line, or several in one, with a name beside them', () => {
    const rows = (s: string) => (peopleInText(s) as People).rows.map((r) => [r.email, r.name]);
    expect(rows('mona@x.com\nOmar Adel <omar@x.com>\nأحمد سالم، ahmed@x.com')).toEqual([['mona@x.com', ''], ['omar@x.com', 'Omar Adel'], ['ahmed@x.com', 'أحمد سالم']]);
    expect(rows('a@x.com, b@x.com;c@x.com')).toEqual([['a@x.com', ''], ['b@x.com', ''], ['c@x.com', '']]);
  });

  it('are a table copied from a sheet', () => {
    expect((peopleInText('Name\tEmail\tTeam\nMona\tmona@x.com\tSales') as People).rows).toMatchObject([{ name: 'Mona', email: 'mona@x.com', team: 'Sales' }]);
  });

  it('keep what was meant as an address and is not one', () => {
    expect((peopleInText('mona@x.com\nomar@x\nhello') as People).rows.map((r) => [r.email, r.problem])).toEqual([['mona@x.com', undefined], ['omar@x', 'badEmail']]);
  });

  it('are none in words alone', () => {
    expect(peopleInText('hello there')).toBe('noEmail');
  });
});
