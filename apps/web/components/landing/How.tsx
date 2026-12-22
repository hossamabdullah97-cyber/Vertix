import { getT, serverLocale } from '@/lib/i18n/server';
import { formatRelativeTime } from '@/lib/format';
import { TEMPLATES } from '@/lib/templates';
import { Icon } from '@/components/Icon';
import { ChipCard } from './HeroVisual';
import { Initials, SectionHead, WRAP } from './shared';

/**
 * How it works, which is also what it is: a card, a tap, a lead. Each step
 * with a picture drawn from the app's own pieces.
 */
export async function How() {
  const t = getT((await serverLocale()), 'landing');
  const steps = [
    { id: 'create', picture: <Templates /> },
    { id: 'share', picture: <Share name={t('sample.name')} title={t('sample.title')} /> },
    { id: 'follow', picture: <Leads /> },
  ];
  return (
    <section id="how" aria-labelledby="how-title" className="scroll-mt-16 border-t border-line py-10 sm:py-24">
      <div className={WRAP}>
        <SectionHead id="how-title" title={t('how.title')} />
        <ol className="mt-7 grid gap-8 sm:mt-12 md:grid-cols-3 md:gap-8">
          {steps.map((s, i) => (
            <li key={s.id} className="flex min-w-0 flex-col">
              <h3 className="flex items-baseline gap-2.5 text-md font-medium text-ink">
                <span className="tabular text-sm text-faint">{i + 1}</span>
                {t(`how.steps.${s.id}.title`)}
              </h3>
              <p className="mt-1 text-base leading-relaxed text-muted">{t(`how.steps.${s.id}.body`)}</p>
              {/* Illustration: read by the text above, not by a screen reader. */}
              <div aria-hidden className="mt-3.5 flex h-[148px] select-none flex-col justify-center overflow-hidden rounded-xl bg-elevated/70 px-5 sm:mt-5 sm:h-[212px]">
                {s.picture}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* --- Templates ----------------------------------------------------------- */

const SHOWN = ['swiss-blue', 'noir-teal', 'swiss-coral', 'carbon', 'swiss-green', 'noir-amber', 'swiss-violet', 'noir-pink', 'swiss-slate'];

function Templates() {
  const shown = SHOWN.map((id) => TEMPLATES.find((x) => x.id === id)!).filter(Boolean);
  return (
    // Their tops in full; the frame cuts them off below.
    <div className="-me-5 -ms-1 flex h-full gap-3 overflow-hidden px-1 pt-5 [mask-image:linear-gradient(to_right,black_80%,transparent)] rtl:[mask-image:linear-gradient(to_left,black_80%,transparent)]">
      {shown.map((tpl, i) => (
        <MiniCard key={tpl.id} accent={tpl.accent} dark={tpl.mode === 'dark'} active={i === 0} />
      ))}
    </div>
  );
}

function MiniCard({ accent, dark, active }: { accent: string; dark: boolean; active: boolean }) {
  const line = dark ? 'bg-white/20' : 'bg-black/10';
  return (
    <div
      className={`relative h-[150px] w-[98px] shrink-0 overflow-hidden rounded-[10px] ring-1 ${dark ? 'bg-[#141416] ring-white/10' : 'bg-white ring-black/[0.08]'} ${active ? 'outline outline-2 outline-offset-2 outline-accent' : ''}`}
    >
      <div className="h-9" style={{ background: accent, opacity: dark ? 0.85 : 1 }} />
      <span className="absolute start-2.5 top-5 h-8 w-8 rounded-full ring-2" style={{ background: accent, ['--tw-ring-color' as string]: dark ? '#141416' : '#fff' }} />
      <div className="space-y-1.5 px-2.5 pt-8">
        <span className={`block h-1.5 w-14 rounded-full ${dark ? 'bg-white/70' : 'bg-black/70'}`} />
        <span className={`block h-1.5 w-10 rounded-full ${line}`} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-1.5 px-2.5">
        <span className="h-4 rounded-[4px]" style={{ background: accent }} />
        <span className={`h-4 rounded-[4px] ring-1 ring-inset ${dark ? 'ring-white/20' : 'ring-black/10'}`} />
      </div>
      <div className="mt-1.5 space-y-1.5 px-2.5">
        <span className={`block h-4 rounded-[4px] ${dark ? 'bg-white/[0.06]' : 'bg-black/[0.04]'}`} />
      </div>
    </div>
  );
}

/* --- Chip and QR --------------------------------------------------------- */

function Share({ name, title }: { name: string; title: string }) {
  return (
    <div className="flex items-center justify-center gap-6">
      <div className="w-[168px] -rotate-6 rtl:rotate-6">
        <ChipCard name={name} title={title} />
      </div>
      <span className="flex h-[92px] w-[92px] shrink-0 items-center justify-center rounded-xl bg-white text-[#17171a] shadow-sm ring-1 ring-line">
        <Icon name="qr" size={62} />
      </span>
    </div>
  );
}

/* --- Leads --------------------------------------------------------------- */

async function Leads() {
  const t = getT((await serverLocale()), 'landing');
  const locale = (await serverLocale());
  const now = Date.now();
  const rows = [
    { name: t('sample.people.omar'), kind: 'MEETING', icon: 'calendar', ago: 2 * 60e3, hue: 215 },
    { name: t('sample.people.salma'), kind: 'QUOTE', icon: 'quote', ago: 64 * 60e3, hue: 340 },
    { name: t('sample.people.youssef'), kind: 'CONTACT', icon: 'user-plus', ago: 3 * 3600e3, hue: 150 },
  ];
  return (
    <ul className="space-y-2">
      {rows.map((r, i) => (
        <li key={r.name} className={`items-center ${i === 2 ? 'hidden sm:flex' : 'flex'} gap-3 rounded-lg bg-surface px-3 py-2.5 ring-1 ring-line`}>
          <Initials name={r.name} hue={r.hue} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-ink">{r.name}</span>
            <span className="flex items-center gap-1 text-xs text-muted">
              <Icon name={r.icon} size={12} />
              <span className="truncate">{t(`product.leads.kinds.${r.kind}`)}</span>
            </span>
          </span>
          <span className="shrink-0 text-2xs text-faint">{formatRelativeTime(now - r.ago, locale, 'short')}</span>
        </li>
      ))}
    </ul>
  );
}
