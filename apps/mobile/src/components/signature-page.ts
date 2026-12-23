import { SAMPLE } from '@/web/signature';

/** The signature under a short message, on white as mail shows it. */
export function signaturePage(html: string, lang: 'ar' | 'en') {
  const lines = SAMPLE[lang].map((l) => `<p style="margin:0 0 10px">${l}</p>`).join('');
  return `<!doctype html><html dir="${lang === 'ar' ? 'rtl' : 'ltr'}" lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;background:#fff"><div id="all" style="padding:22px 20px 24px;color:#3b414a;font:15px/1.6 'Segoe UI',Arial,sans-serif;overflow-x:auto">${lines}<div style="height:12px"></div>${html}</div></body></html>`;
}
