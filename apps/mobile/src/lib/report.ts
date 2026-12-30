import type { TFunction } from 'i18next';
import { against, perPound, pounds, todosOf, type CompanyReport, type Todo } from '@/web/company-report';
import { date, number } from './format';
import { currentLang } from './i18n';

/** "45 minutes", "3 hours", "2 days": in the app's own words, as a phone may not know the units'. */
export function spanOf(hours: number, t: TFunction): string {
  const minutes = Math.max(1, Math.round(hours * 60));
  if (minutes < 60) return t('translation:report.span.minutes', { count: minutes });
  return hours < 47.5 ? t('translation:report.span.hours', { count: Math.max(1, Math.round(hours)) }) : t('translation:report.span.days', { count: Math.round(hours / 24) });
}
/** How long it has been so, never rounded up. */
export function sinceOf(iso: string, t: TFunction, now = Date.now()): string {
  const hours = Math.max(0, (now - Date.parse(iso)) / 3_600_000);
  return hours < 48 ? spanOf(Math.max(1, Math.floor(hours)), t) : t('translation:report.span.days', { count: Math.floor(hours / 24) });
}

const iso = (v: string) => `\u2068${v}\u2069`;
/** What needs doing, in words: how many, the line, and what is under it (the same as the website's CompanyView). */
export function todoWords(r: CompanyReport, k: Todo, t: TFunction): { n: number | null; line: string; sub: string } {
  if (k === 'cost') return { n: null, line: t('company:todo.cost', { name: iso(r.occasion?.name ?? '') }), sub: t('company:todo.costSub') };
  const n = r.todo[k].count;
  const line = t(`company:todo.${k}`, { count: n });
  if (k === 'waiting') {
    const { top, occasion } = r.todo.waiting;
    const parts = [
      top ? t(top.count === n ? 'company:todo.waitingAllWith' : 'company:todo.waitingWith', { n: number(top.count), name: iso(top.person.name || top.person.email) }) : '',
      occasion ? t('company:todo.waitingFrom', { n: number(occasion.count), occasion: iso(occasion.name) }) : '',
    ].filter(Boolean);
    return { n, line, sub: parts.join(' ') || t('company:todo.waitingSub') };
  }
  if (k === 'quiet') return { n, line, sub: r.todo.quiet.value > 0 ? t('company:todo.quietValue', { value: pounds(r.todo.quiet.value, currentLang()) }) : t('company:todo.quietSub') };
  return { n, line, sub: t(`company:todo.${k}Sub`) };
}
/** A to-do as one sentence. Arabic says one and two in the word itself. */
export function todoSaid(r: CompanyReport, k: Todo, t: TFunction): string {
  const { n, line } = todoWords(r, k, t);
  return n === null || (currentLang() === 'ar' && n <= 2) ? line : `${number(n)} ${line}`;
}

export const reportDay = (key: string, year = true) => date(`${key}T12:00:00Z`, { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' });

/** The report as a message: what a manager sends the team, or the owner. */
export function reportText(r: CompanyReport, org: string, t: TFunction): string {
  const lang = currentLang();
  const period = t(`company:before.${r.days}`);
  const money = (v: number) => pounds(v, lang);
  const deals = t('company:count.deals', { count: r.now.won });
  const leads = t('company:count.leads', { count: r.now.leads });
  const grew = against(r.now.value, r.before.value, r.before.won * 4);
  const came = against(r.now.leads, r.before.leads);
  const best = r.sources.find((s) => s.value > 0);
  const o = r.occasion;
  const back = o ? perPound(o.won.value, o.cost) : null;
  const slow = r.lost.find((l) => l.reason === 'SLOW')?.count ?? 0;
  const lines = [
    t('translation:report.shared', { org, from: reportDay(r.from, r.from.slice(0, 4) !== r.to.slice(0, 4)), to: reportDay(r.to) }),
    '',
    r.now.won ? t(grew ? 'company:doc.wonAgainst' : 'company:doc.won', { deals, value: money(r.now.value), pct: grew, period }) : t('company:doc.wonNone'),
    r.now.leads ? t(came ? 'company:doc.leadsAgainst' : 'company:doc.leads', { leads, pct: came, period }) : t('company:doc.leadsNone'),
    !r.now.timed ? '' : r.now.replyHours === null ? t('company:doc.replyNone') : t('company:doc.reply', { span: spanOf(r.now.replyHours, t) }),
    r.now.lost ? `${t('company:doc.lostLine', { deals: t('company:count.deals', { count: r.now.lost }) })}${slow ? `${lang === 'ar' ? '، ' : ', '}${t('company:lost.slow', { count: slow }).replace(/\.$/, '')}` : ''}.` : '',
    best ? t('translation:report.best', { source: t(`company:sources.${best.source}`), value: money(best.value) }) : '',
    o && back !== null ? `${o.name}: ${t('company:doc.occasion', { cost: money(o.cost!), leads: t('company:count.leads', { count: o.leads }), value: money(o.won.value), ratio: number(back) })}` : '',
  ];
  const todo = todosOf(r);
  return [...lines.filter((l, i) => i === 1 || l), ...(todo.length ? ['', `${t('company:doc.todo')}:`, ...todo.map((k, i) => `${number(i + 1)}. ${todoSaid(r, k, t)}`)] : [])].join('\n');
}
