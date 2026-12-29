import { api } from './api';
import { currentLang } from './i18n';
import { tableOf } from './people-file';
import { leadsCsv } from '@/web/export-leads';
import { identifies, parseLeadRows, type ParsedLead } from '@/web/import-leads';
import { sourceMeta, stageKey, type Lead, type Stage } from '@/web/crm';
import { LEAD_IMPORT_BATCH, type CustomFieldDef, type ImportLeadsResult } from '@/web/shared';
import arCrm from '@/locales/web/ar/crm.json';
import enCrm from '@/locales/web/en/crm.json';

export type LeadFileProblem = 'type' | 'read' | 'noColumns' | 'empty';
export type Duplicates = 'skip' | 'fill';

/** Every name a stage may have in a file: as stored, and as shown in either language. */
const namesOf = (stages: Stage[]) =>
  stages.map((s) => {
    const key = s.name.trim().toLowerCase();
    const said = (words: Record<string, string>) => words[key];
    return { id: s.id, names: [s.name, said(enCrm.stages), said(arCrm.stages)].filter((n): n is string => !!n) };
  });

/** The leads in a spreadsheet, each row read; or what is wrong with it. */
export async function leadsInFile(file: { name: string; bytes: () => Promise<ArrayBuffer>; text: () => Promise<string> }, stages: Stage[], fields: CustomFieldDef[]): Promise<{ leads: ParsedLead[]; tooMany: boolean } | LeadFileProblem> {
  try {
    const table = await tableOf(file.name, file.bytes, file.text);
    if (!table) return 'type';
    const parsed = parseLeadRows(table, namesOf(stages), fields);
    if (!identifies(parsed.columns)) return 'noColumns';
    return parsed.leads.length ? { leads: parsed.leads, tooMany: parsed.tooMany } : 'empty';
  } catch {
    return 'read';
  }
}

/** Sends the rows as many at a time as the server takes, adding its answers up; with `dryRun` it only says what would happen. */
export async function sendLeads(leads: ParsedLead[], duplicates: Duplicates, dryRun: boolean, onBatch?: (sent: number) => void): Promise<ImportLeadsResult> {
  const rows = leads.filter((l) => !l.problem).map((l) => l.row);
  const all: ImportLeadsResult = { created: 0, filled: 0, duplicates: 0, invalid: 0, rows: [] };
  for (let i = 0; i < rows.length; i += LEAD_IMPORT_BATCH) {
    const part = await api<ImportLeadsResult>('/leads/import', { method: 'POST', json: { rows: rows.slice(i, i + LEAD_IMPORT_BATCH), duplicates, dryRun } });
    for (const k of ['created', 'filled', 'duplicates', 'invalid'] as const) all[k] += part[k];
    all.rows.push(...part.rows);
    onBatch?.(Math.min(rows.length, i + LEAD_IMPORT_BATCH));
  }
  return all;
}

type Say = (key: string, opts?: Record<string, unknown>) => string;
/** The leads as a file Excel opens, in the app's language. `t` is of the crm words. */
export function leadsFile(leads: Lead[], stages: Stage[], fields: CustomFieldDef[], t: Say): { name: string; text: string } {
  const h = (k: string) => t(`export.headers.${k}`);
  const text = leadsCsv(leads, stages, {
    headers: { name: h('name'), company: h('company'), email: h('email'), phone: h('phone'), stage: h('stage'), temperature: h('temperature'), value: h('value'), source: h('source'), card: h('card'), added: h('added') },
    stage: (s) => t(stageKey(s.name), { defaultValue: s.name }),
    temperature: (v) => t(`temperature.${v.toLowerCase()}`),
    source: (v) => t(`sources.${v}`, { defaultValue: sourceMeta(v).label }),
    fields,
    yesNo: [t('fields.yes'), t('fields.no')],
  });
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  return { name: `${currentLang() === 'ar' ? 'عملاء' : 'leads'}-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.csv`, text };
}
