import { MAX_ROWS, parseCsv, parseRows, type ParsedRow } from '@/web/import-members';

export type PeopleProblem = 'type' | 'noEmail' | 'empty' | 'read';
export type People = { rows: ParsedRow[]; tooMany: boolean };

const EMAIL = /[^\s@<>,;:"'()]+@[^\s@<>,;:"'()]+\.[^\s@<>,;:"'()]+/;

const checked = (table: unknown[][]): People | PeopleProblem => {
  const { rows, columns, tooMany } = parseRows(table);
  if (columns.email === undefined) return 'noEmail';
  return rows.length ? { rows, tooMany } : 'empty';
};

/** The rows of an Excel or CSV file; null when it is neither. */
export async function tableOf(name: string, bytes: () => Promise<ArrayBuffer>, text: () => Promise<string>): Promise<unknown[][] | null> {
  if (!/\.(xlsx|csv)$/i.test(name)) return null;
  if (/\.csv$/i.test(name)) return parseCsv(await text());
  // The reader made for places without a page: neither has a phone one.
  const { default: readXlsx } = require('read-excel-file/web-worker') as { default: (b: ArrayBuffer) => Promise<unknown[][]> };
  return readXlsx(await bytes());
}

/** The people in an Excel or CSV file, each row checked; or what is wrong with it. */
export async function peopleInFile(name: string, bytes: () => Promise<ArrayBuffer>, text: () => Promise<string>): Promise<People | PeopleProblem> {
  try {
    const table = await tableOf(name, bytes, text);
    return table ? checked(table) : 'type';
  } catch {
    return 'read';
  }
}

/** The people in something pasted: an address a line, with their name beside it if it is there, or a table copied from a sheet. */
export function peopleInText(text: string): People | PeopleProblem {
  const table = parseCsv(text.trim());
  if (table.length > 1) {
    const found = checked(table);
    if (typeof found !== 'string') return found;
  }
  const lines = text.split(/\r?\n/).flatMap((l) => ((l.match(/@/g) ?? []).length > 1 ? l.split(/[,;\s]+/) : [l]));
  const people = lines.flatMap((l) => {
    const email = EMAIL.exec(l)?.[0];
    // Meant as an address and not one: kept, so it is said rather than lost.
    if (!email) return l.includes('@') ? [[l.split(/\s+/).find((w) => w.includes('@'))!, '']] : [];
    const name = l.replace(email, '').replace(/[<>()"،,;:\t|-]+/g, ' ').replace(/\s+/g, ' ').trim();
    return [[email, name]];
  });
  return people.length ? checked([['email', 'name'], ...people]) : 'noEmail';
}

export { MAX_ROWS };
