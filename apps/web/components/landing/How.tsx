import { getT, serverLocale } from '@/lib/i18n/server';
import { Icon } from '@/components/Icon';
import { readyCoverThumb, type ReadyCover } from '@/lib/covers';
import { ChipCard } from './HeroVisual';
import { SECTION, SectionHead, WRAP } from './shared';

/**
 * How it works: a card, a tap, a lead. Each step with a picture drawn from
 * the app's own pieces; on a phone the words are enough.
 */
export async function How() {
  const t = getT(await serverLocale(), 'landing');
  const steps = [
    { id: 'create', picture: <Designs name={t('sample.name')} /> },
    { id: 'share', picture: <Share name={t('sample.name')} title={t('sample.title')} /> },
    { id: 'follow', picture: <Reached who={t('sample.people.omar')} what={t('sample.lead.what')} via={t('sample.lead.via')} /> },
  ];
  return (
    <section id="how" aria-labelledby="how-title" className={SECTION}>
      <div className={WRAP}>
        <SectionHead id="how-title" title={t('how.title')} />
        <ol className="mt-2 grid max-md:divide-y max-md:divide-line md:mt-10 md:grid-cols-3 md:gap-5">
          {steps.map((s, i) => (
            <li key={s.id} className="flex min-w-0 gap-3.5 max-md:py-3.5 md:flex-col md:gap-5 md:rounded-[30px] md:bg-surface md:p-7 md:shadow-[var(--v-sheet)]">
              {/* Illustration: read by the text beside it, not by a screen reader. */}
              <div aria-hidden className="flex h-[190px] select-none items-center justify-center max-md:hidden">
                {s.picture}
              </div>
              <span className="tabular flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-lg font-semibold text-white md:hidden">{i + 1}</span>
              <div className="min-w-0">
                <h3 className="text-lg font-semibold text-ink md:text-xl">
                  <span className="tabular max-md:hidden">{i + 1}. </span>
                  {t(`how.steps.${s.id}.title`)}
                </h3>
                <p className="mt-1 text-md leading-relaxed text-muted">{t(`how.steps.${s.id}.body`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** Three cards out of the many: a photo, a colour, a pale one. */
function Designs({ name }: { name: string }) {
  const cards: { photo?: ReadyCover; color: string; tilt: string }[] = [
    { color: '#FFC22E', tilt: '-me-6 scale-90' },
    { photo: 'towers', color: '#1557E6', tilt: 'z-10' },
    { color: '#1F3D36', tilt: '-ms-6 scale-90' },
  ];
  return (
    <div className="flex items-center">
      {cards.map((c) => (
        <div key={c.color} className={`relative h-[190px] w-[122px] overflow-hidden rounded-[20px] bg-white ring-4 ring-surface shadow-[0_10px_30px_-14px_rgb(11_20_50/0.45)] ${c.tilt}`}>
          <div
            className="flex h-[106px] items-end rounded-b-[16px] bg-cover bg-center p-2 text-white"
            style={c.photo ? { backgroundImage: `url(${readyCoverThumb(c.photo)})`} : { background: c.color }}
          >
            {c.photo && <span className="w-full truncate rounded-[10px] bg-[#0f141c]/70 px-2 py-1.5 text-sm font-semibold">{name}</span>}
          </div>
          <div className="flex justify-center gap-1.5 pt-3">
            {(['#14833b', '#25d366', '#0a66c2'] as const).map((x, i) => (
              <span key={x} className="flex h-6 w-6 items-center justify-center rounded-[8px] text-white" style={{ background: x }}>
                <Icon name={(['phone', 'whatsapp', 'linkedin'] as const)[i]} size={13} />
              </span>
            ))}
          </div>
          <div className="mx-3 mt-3 h-6 rounded-[8px]" style={{ background: c.color }} />
        </div>
      ))}
    </div>
  );
}

function Share({ name, title }: { name: string; title: string }) {
  return (
    <div className="flex items-center justify-center gap-4">
      <div className="w-[176px] min-w-0">
        <ChipCard name={name} title={title} />
      </div>
      <span className="flex h-[96px] w-[96px] shrink-0 items-center justify-center rounded-[22px] bg-[#f1f4f9] text-[#14171c]">
        <Icon name="qr" size={62} />
      </span>
    </div>
  );
}

function Reached({ who, what, via }: { who: string; what: string; via: string }) {
  return (
    <div className="w-full max-w-[290px] rounded-[22px] bg-elevated p-4">
      <p className="text-lg font-semibold text-ink">{who}</p>
      <p className="text-md text-muted">
        {what}. {via}
      </p>
      <div className="mt-3 flex gap-2">
        <span className="flex h-11 flex-1 items-center justify-center rounded-full bg-[#d5f0df] text-[#14833b] dark:bg-[#13301f] dark:text-[#86d5a5]">
          <Icon name="whatsapp" size={21} />
        </span>
        <span className="flex h-11 flex-1 items-center justify-center rounded-full bg-surface text-ink">
          <Icon name="phone" size={20} />
        </span>
      </div>
    </div>
  );
}
