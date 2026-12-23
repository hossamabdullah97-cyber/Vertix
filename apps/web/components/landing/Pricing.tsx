import Link from 'next/link';
import { getT, serverLocale } from '@/lib/i18n/server';
import { PLAN_LIMITS, type Plan } from '@vertex/shared';
import { formatCurrency } from '@/lib/format';
import { SALES_MAILTO } from '@/lib/contact';
import { Icon } from '@/components/Icon';
import { REGISTER, SECTION, SectionHead, TILE, WRAP } from './shared';

const PLANS: Plan[] = ['FREE', 'PRO', 'BUSINESS', 'ENTERPRISE'];
const PERSONAL_SIGNUP = `${REGISTER}&kind=personal`;

/**
 * The same plans, prices and limits the Billing page sells, in the same
 * words. Prices are the server's settings, in Egyptian pounds.
 */
export async function Pricing({ prices }: { prices: Partial<Record<'PERSONAL' | 'PRO' | 'BUSINESS', number | null>> }) {
  const t = getT((await serverLocale()), ['landing', 'billing']);
  const locale = (await serverLocale());

  return (
    <section id="pricing" aria-labelledby="pricing-title" className={SECTION}>
      <div className={WRAP}>
        <SectionHead id="pricing-title" title={t('pricing.title')} subtitle={t('pricing.subtitle')} />

        <Short prices={prices} />

        <div className="max-md:hidden">
        {/* For one person: their own card and leads, no seats. */}
        <Personal price={prices.PERSONAL ?? null} />

        <h3 className="mt-10 text-lg font-semibold text-ink">{t('pricing.teamsHeading')}</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PLANS.map((plan) => {
            const def = PLAN_LIMITS[plan];
            const price = plan === 'FREE' ? 0 : plan === 'ENTERPRISE' ? null : prices[plan as 'PRO' | 'BUSINESS'] ?? null;
            const features = (['cards', 'members', 'nfcTags'] as const).map((k) =>
              def[k] === null ? t(`billing:features.${k}Unlimited`) : t(`billing:features.${k}`, { count: def[k] as number }),
            );
            if (plan !== 'FREE') features.push(t('billing:features.verified'));
            return (
              <div key={plan} className={`${TILE} flex flex-col p-6`}>
                <h3 className="text-lg font-semibold text-ink">{t(`billing:plans.${plan}`, { defaultValue: def.label })}</h3>
                <p className="mt-1 min-h-[2.6em] text-base leading-snug text-muted">{t(`billing:taglines.${plan}`)}</p>
                <p className="mt-5 flex items-baseline gap-1.5">
                  {plan === 'ENTERPRISE' ? (
                    <span className="text-4xl font-semibold leading-none tracking-[-0.02em] text-ink rtl:tracking-normal">{t('billing:plan.custom')}</span>
                  ) : price !== null ? (
                    <>
                      <span className="tabular text-4xl font-semibold leading-none tracking-[-0.02em] text-ink rtl:tracking-normal">{formatCurrency(price, locale, 'EGP')}</span>
                      <span className="text-sm text-muted">{t('billing:plan.perMonth')}</span>
                    </>
                  ) : (
                    <span className="text-lg font-medium leading-[30px] text-muted">{t('billing:plan.priceSoon')}</span>
                  )}
                </p>
                {plan === 'ENTERPRISE' ? (
                  <a href={SALES_MAILTO} className="v-btn v-btn-ghost mt-6 !h-12 w-full !bg-surface">
                    {t('billing:plan.contactSales')}
                  </a>
                ) : (
                  <Link href={REGISTER} className={`v-btn mt-6 !h-12 w-full ${plan === 'FREE' ? '' : 'v-btn-ghost !bg-surface'}`}>
                    {t('pricing.start')}
                  </Link>
                )}
                <ul className="mt-6 space-y-2.5 text-base text-ink">
                  {features.map((f) => (
                    <li key={f} className="flex items-start gap-2.5">
                      <Icon name="check" size={16} className="mt-[3px] shrink-0 text-accent" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-muted">{t('pricing.note')}</p>
      </div>
    </section>
  );
}

/**
 * The plans on a phone: one short row each, what it holds and what it costs,
 * so all five are seen together rather than one after another.
 */
async function Short({ prices }: { prices: Partial<Record<'PERSONAL' | 'PRO' | 'BUSINESS', number | null>> }) {
  const locale = await serverLocale();
  const t = getT(locale, ['landing', 'billing']);
  const rows = (['FREE', 'PERSONAL', 'PRO', 'BUSINESS', 'ENTERPRISE'] as const).map((plan) => {
    const def = PLAN_LIMITS[plan];
    const price = plan === 'FREE' ? 0 : plan === 'ENTERPRISE' ? null : prices[plan] ?? null;
    const holds = (plan === 'PERSONAL' ? (['cards', 'nfcTags'] as const) : (['cards', 'members', 'nfcTags'] as const))
      .map((k) => (def[k] === null ? t(`billing:features.${k}Unlimited`) : t(`billing:features.${k}`, { count: def[k] as number })))
      .join('\u00a0· ');
    return { plan, name: t(`billing:plans.${plan}`, { defaultValue: def.label }), holds, price };
  });
  const row = 'flex items-center gap-3 rounded-[18px] bg-elevated px-4 py-3 active:bg-line';
  return (
    <ul className="mt-5 space-y-2 md:hidden">
      {rows.map(({ plan, name, holds, price }) => {
        const body = (
          <>
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-semibold text-ink">{name}</span>
              <span className="mt-0.5 block text-sm leading-snug text-muted">{holds}</span>
            </span>
            <span className="shrink-0 text-end">
              {price !== null ? (
                <>
                  <span className="tabular block text-lg font-semibold text-ink">{formatCurrency(price, locale, 'EGP')}</span>
                  {price > 0 && <span className="block text-xs text-muted">{t('billing:plan.perMonth')}</span>}
                </>
              ) : (
                <span className="block text-sm text-muted">{t(plan === 'ENTERPRISE' ? 'billing:plan.contactSales' : 'billing:plan.priceSoon')}</span>
              )}
            </span>
          </>
        );
        return (
          <li key={plan}>
            {plan === 'ENTERPRISE' ? (
              <a href={SALES_MAILTO} className={row}>
                {body}
              </a>
            ) : (
              <Link href={plan === 'PERSONAL' || plan === 'FREE' ? PERSONAL_SIGNUP : `${REGISTER}&kind=team`} className={row}>
                {body}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

async function Personal({ price }: { price: number | null }) {
  const t = getT((await serverLocale()), ['landing', 'billing']);
  const locale = (await serverLocale());
  const def = PLAN_LIMITS.PERSONAL;
  const features = [
    t('billing:features.cards', { count: def.cards as number }),
    t('billing:features.nfcTags', { count: def.nfcTags as number }),
    t('billing:features.verified'),
    t('pricing.personalAll'),
  ];
  return (
    <div className={`${TILE} mt-10 grid grid-cols-[minmax(0,1fr)] gap-6 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center`}>
      <div>
        <p className="text-base text-muted">{t('pricing.personalLabel')}</p>
        <h3 className="mt-0.5 text-2xl font-semibold text-ink">{t('billing:plans.PERSONAL', { defaultValue: def.label })}</h3>
        <p className="mt-1 max-w-xl text-md leading-relaxed text-muted">{t('billing:taglines.PERSONAL')}</p>
        <ul className="mt-5 grid gap-x-6 gap-y-2.5 text-md text-ink sm:grid-cols-2">
          {features.map((f) => (
            <li key={f} className="flex items-start gap-2.5">
              <Icon name="check" size={16} className="mt-[3px] shrink-0 text-accent" />
              <span>{f}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-col gap-3 lg:min-w-[220px] lg:items-stretch">
        <p className="flex items-baseline gap-1.5">
          {price !== null ? (
            <>
              <span className="tabular text-4xl font-semibold leading-none tracking-[-0.02em] text-ink rtl:tracking-normal">{formatCurrency(price, locale, 'EGP')}</span>
              <span className="text-sm text-muted">{t('billing:plan.perMonth')}</span>
            </>
          ) : (
            <span className="text-lg font-medium leading-[30px] text-muted">{t('billing:plan.priceSoon')}</span>
          )}
        </p>
        <Link href={PERSONAL_SIGNUP} className="v-btn !h-12 w-full">
          {t('pricing.personalStart')}
        </Link>
        <p className="max-w-[240px] text-sm leading-relaxed text-muted">{t('pricing.personalFree')}</p>
      </div>
    </div>
  );
}
