import { getT, serverLocale } from '@/lib/i18n/server';
import { Icon } from '@/components/Icon';
import { SECTION, SectionHead, TILE, WRAP } from './shared';

const POINTS = ['logo', 'team', 'own'] as const;
/** The sample company's colours, as they would be read from its logo. */
const COLORS = ['#14284B', '#2F6F8F', '#E0A83C', '#F1EDE4'];

/** One logo in, the whole team's cards out: the company's look, shared. */
export async function Identity() {
  const t = getT(await serverLocale(), 'landing');
  const team = (['nour', 'karim', 'salma'] as const).map((k) => ({ name: t(`sample.people.${k}`), job: t(`identity.jobs.${k}`) }));
  return (
    <section id="identity" aria-labelledby="identity-title" className={SECTION}>
      <div className={`${WRAP} grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:items-center lg:gap-14`}>
        <div>
          <SectionHead id="identity-title" title={t('identity.title')} subtitle={t('identity.subtitle')} />
          <ul className="mt-7 space-y-3 text-md leading-relaxed text-ink max-sm:hidden">
            {POINTS.map((k) => (
              <li key={k} className="flex items-start gap-3">
                <Icon name="check" size={18} className="mt-1 shrink-0 text-accent" />
                <span>{t(`identity.points.${k}`)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div aria-hidden className={`${TILE} select-none p-4 sm:p-8`}>
          <div className="flex items-center gap-3 sm:gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[18px] bg-white text-[#14284B] sm:h-[72px] sm:w-[72px] sm:rounded-[22px]">
              <SampleMark size={36} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-md font-semibold text-ink sm:text-lg">{t('identity.company')}</span>
              <span className="block truncate text-sm text-muted">{t('identity.read')}</span>
            </span>
            <span className="flex shrink-0 -space-x-2 rtl:space-x-reverse">
              {COLORS.map((c) => (
                <span key={c} className="h-8 w-8 rounded-full border-2 border-surface sm:h-9 sm:w-9" style={{ background: c }} />
              ))}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2.5 sm:mt-7 sm:gap-4">
            {team.map((p) => (
              <TeamCard key={p.name} {...p} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/** A teammate's card in small, in the company's colour with its mark. */
function TeamCard({ name, job }: { name: string; job: string }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-[18px] bg-white text-[#14171c] ring-1 ring-black/[0.07] sm:rounded-[24px]">
      <div className="flex h-[118px] flex-col justify-between rounded-b-[18px] bg-[#14284B] p-3 text-white sm:h-[172px] sm:rounded-b-[24px] sm:p-4">
        <span className="flex h-7 w-7 items-center justify-center rounded-[9px] bg-white text-[#14284B] sm:h-9 sm:w-9 sm:rounded-[12px]">
          <SampleMark size={18} />
        </span>
        <span className="min-w-0">
          <span className="block text-base font-semibold leading-tight sm:text-lg">{name}</span>
          <span className="mt-0.5 block truncate text-2xs text-white/80 sm:text-sm">{job}</span>
        </span>
      </div>
      <div className="flex justify-between gap-1 px-3 pt-3 sm:px-4 sm:pt-4">
        {(
          [
            ['phone', '#14833b'],
            ['whatsapp', '#25d366'],
            ['mail', '#e8453c'],
          ] as const
        ).map(([icon, color]) => (
          <span key={icon} className="flex h-6 w-6 items-center justify-center rounded-[8px] text-white sm:h-9 sm:w-9 sm:rounded-[12px]" style={{ background: color }}>
            <Icon name={icon} size={14} />
          </span>
        ))}
      </div>
      <div className="m-3 h-6 rounded-[8px] bg-[#14284B] sm:m-4 sm:h-9 sm:rounded-[12px]" />
    </div>
  );
}

/** The sample company's mark: three bends of a river. */
function SampleMark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round">
      <path d="M5 11c5-5 10-5 15 0s10 5 15 0" />
      <path d="M5 21c5-5 10-5 15 0s10 5 15 0" />
      <path d="M5 31c5-5 10-5 15 0s10 5 15 0" />
    </svg>
  );
}
