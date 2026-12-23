// Copied from packages/shared/src/index.ts by scripts/sync-web.mjs: change it there.
export const TEMPLATE_FIELDS = ['first_name', 'name', 'company', 'my_name', 'my_company', 'my_phone', 'card_link'] as const;
export type TemplateField = (typeof TEMPLATE_FIELDS)[number];

/**
 * Fills a ready message. A field with no value is dropped along with the
 * space before it, so "Hi {{first_name}}," reads "Hi," rather than "Hi ,";
 * unknown {{fields}} are left as typed, so a typo shows instead of vanishing.
 */
export function renderTemplate(text: string, values: Partial<Record<TemplateField, string | null | undefined>>): string {
  return text
    .replace(/([ \t]?)\{\{\s*([a-z_]+)\s*\}\}/g, (whole, space: string, key: string) => {
      if (!(TEMPLATE_FIELDS as readonly string[]).includes(key)) return whole;
      const v = values[key as TemplateField]?.trim();
      return v ? `${space}${v}` : '';
    })
    .replace(/[ \t]+([,.!?،؟])/g, '$1');
}

