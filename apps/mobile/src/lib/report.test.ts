import { beforeAll, describe, expect, it, jest } from '@jest/globals';

let mockLang = 'ar';
jest.mock('./i18n', () => ({ currentLang: () => mockLang }));
import i18n, { type TFunction } from 'i18next';
import ar from '../locales/ar.json';
import en from '../locales/en.json';
import companyAr from '../locales/web/ar/company.json';
import companyEn from '../locales/web/en/company.json';
import type { CompanyReport } from '@/web/company-report';
import { reportText, sinceOf, spanOf, todoSaid, todoWords } from './report';

const person = { id: 'a', name: 'أحمد سمير', email: 'a@x.co', avatarUrl: null };
const report: CompanyReport = {
  days: 30,
  zone: 'Africa/Cairo',
  from: '2026-12-01',
  to: '2026-12-30',
  todo: { waiting: { count: 7, top: { person, count: 4 }, occasion: null }, quiet: { count: 1, value: 60_000 }, returned: { count: 0 }, unexplained: { count: 0 }, unvalued: { count: 0 } },
  now: { leads: 64, won: 9, value: 412_000, lost: 11, replyHours: 3, timed: 60 },
  before: { leads: 54, won: 8, value: 376_000, lost: 10, replyHours: 2, timed: 54 },
  imported: 0,
  members: [],
  sources: [{ source: 'chip', leads: 24, won: 4, value: 210_000 }],
  occasion: { id: 'o', name: 'المعرض', startsOn: '2026-12-22', endsOn: '2026-12-25', cost: 45_000, leads: 31, won: { count: 3, value: 165_000 }, open: { count: 0, value: 0 } },
  lost: [{ reason: 'SLOW', count: 3 }],
  forecast: { open: { count: 0, value: 0, unvalued: 0 }, year: { won: 0, closed: 0 }, expected: null },
};
let t: TFunction;
const speak = (lang: 'ar' | 'en') => ((mockLang = lang), (t = i18n.getFixedT(lang)));
const plain = (s: string) => s.replace(/[\u200e\u200f\u2066-\u2069]/g, '').replace(/\u00a0/g, ' ');

describe('the company report on the phone', () => {
  beforeAll(async () => {
    await i18n.init({ lng: 'ar', resources: { ar: { translation: ar, company: companyAr }, en: { translation: en, company: companyEn } }, interpolation: { escapeValue: false } });
  });

  it('says how long in its own words, and never rounds a wait up', () => {
    speak('ar');
    expect([spanOf(0.75, t), spanOf(2, t), spanOf(5, t), spanOf(72, t)]).toEqual(['45 دقيقة', 'ساعتان', '5 ساعات', '3 أيام']);
    speak('en');
    const now = Date.parse('2026-12-30T12:00:00Z');
    expect([sinceOf('2026-12-27T18:00:00Z', t, now), sinceOf('2026-12-30T09:10:00Z', t, now)]).toEqual(['2 days', '2 hours']);
  });

  it('says what needs doing, and with whom', () => {
    speak('ar');
    expect(plain(todoSaid(report, 'waiting', t))).toBe('7 عملاء ينتظرون الرد منذ أكثر من يومين');
    expect(plain(todoWords(report, 'waiting', t).sub)).toBe('4 منهم عند أحمد سمير.');
    // One is said in the word itself.
    expect(todoSaid(report, 'quiet', t)).toBe('صفقة مفتوحة بلا متابعة منذ أسبوع');
    speak('en');
    expect(todoSaid(report, 'quiet', t)).toBe('1 open deal untouched for a week');
  });

  it('is sent as a short message, with what to do at its end', () => {
    speak('ar');
    const text = plain(reportText(report, 'نيل هومز', t));
    expect(text).toContain('تقرير نيل هومز، 1 ديسمبر إلى 30 ديسمبر 2026');
    expect(text).toContain('كسبت الشركة 9 صفقات قيمتها 412,000 ج.م (+9.6% عن الشهر السابق).');
    expect(text).toContain('وخسرت 11 صفقة، 3 منها لأن الرد تأخر.');
    expect(text).toContain('أي 3.7 جنيه مقابل كل جنيه.');
    expect(text).toMatch(/المطلوب الآن:\n1\. 7 عملاء ينتظرون .*\n2\. صفقة مفتوحة/);
    speak('en');
    expect(plain(reportText(report, 'Nile', t))).not.toMatch(/\{\{|company:|undefined/);
  });
});
