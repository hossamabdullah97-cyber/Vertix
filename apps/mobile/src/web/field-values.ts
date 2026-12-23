// Copied from packages/shared/src/index.ts by scripts/sync-web.mjs: change it there.
import type { CustomFieldDef, CustomFieldValue } from './shared';

export function coerceFieldValue(field: Pick<CustomFieldDef, 'type' | 'options'>, raw: unknown): CustomFieldValue | null | undefined {
  if (raw === null || raw === undefined || (typeof raw === 'string' && !raw.trim())) return null;
  switch (field.type) {
    case 'TEXT': {
      const v = String(raw).trim();
      return v.length <= 500 ? v : undefined;
    }
    case 'URL': {
      let v = String(raw).trim();
      if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
      // A web address: http(s), a host with a dot, no spaces.
      return /^https?:\/\/[^\s/:?#]+\.[^\s/:?#]+(:\d+)?([/?#]\S*)?$/i.test(v) && v.length <= 500 ? v : undefined;
    }
    case 'NUMBER': {
      const n = typeof raw === 'number' ? raw : Number(String(raw).replace(/[\s,]/g, ''));
      return Number.isFinite(n) && Math.abs(n) < 1e15 ? n : undefined;
    }
    case 'DATE': {
      const v = raw instanceof Date ? raw.toISOString().slice(0, 10) : String(raw).trim().slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return undefined;
      const d = new Date(`${v}T00:00:00Z`);
      return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : undefined;
    }
    case 'CHECKBOX': {
      if (typeof raw === 'boolean') return raw;
      const v = String(raw).trim().toLowerCase();
      if (['true', 'yes', 'y', '1', 'نعم', 'أيوه', 'ايوه', '✓'].includes(v)) return true;
      if (['false', 'no', 'n', '0', 'لا'].includes(v)) return false;
      return undefined;
    }
    case 'SELECT': {
      const v = String(raw).trim().toLowerCase();
      return field.options.find((o) => o.toLowerCase() === v);
    }
  }
}

