'use client';

import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import type { Member, Role } from '@/lib/client';
import { useLocale } from '@/components/i18n/LanguageProvider';
import { formatNumber } from '@/lib/format';
import { ROLE_GUIDE, ROLES } from '@/lib/role-guide';
import { Icon } from '@/components/Icon';

export function RolesView({ myRole, members }: { myRole?: Role; members: Member[] }) {
  const { t } = useTranslation('teams');
  const { locale } = useLocale();
  const count = (r: Role) => members.filter((m) => m.role === r).length;

  return (
    <div className="mt-4 space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {ROLES.map((r) => (
          <div key={r} className={`v-card p-5 ${r === myRole ? '!border-accent' : ''}`}>
            <p className="flex items-center gap-2 text-lg font-semibold text-ink">
              {t(`roles.${r}.name`)}
              {r === myRole && <span className="v-badge v-badge-neutral">{t('rolesView.yours')}</span>}
              <span className="tabular ms-auto text-sm font-normal text-muted">{t('rolesView.people', { count: count(r), value: formatNumber(count(r), locale) })}</span>
            </p>
            <p className="mt-1 text-base leading-relaxed text-muted">{t(`roles.${r}.summary`)}</p>
          </div>
        ))}
      </div>

      <div className="v-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="v-table">
            <thead>
              <tr>
                <th>{t('rolesView.capability')}</th>
                {ROLES.map((r) => (
                  <th key={r} className={`!text-center ${r === myRole ? '!text-ink' : ''}`}>
                    {t(`roles.${r}.name`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROLE_GUIDE.map((g) => (
                <Fragment key={g.key}>
                  <tr className="[&>td]:!bg-elevated hover:[&>td]:!bg-elevated">
                    <td colSpan={ROLES.length + 1} className="!py-2.5 text-sm font-semibold text-muted">
                      {t(`rolesView.groups.${g.key}`)}
                    </td>
                  </tr>
                  {g.perms.map((p) => (
                    <tr key={p.key}>
                      <td className="min-w-[220px]">
                        <span className="block text-md text-ink">{t(`rolesView.perms.${p.key}.label`)}</span>
                        <span className="block text-sm text-muted">{t(`rolesView.perms.${p.key}.desc`)}</span>
                      </td>
                      {ROLES.map((r) => {
                        const allowed = p.allow.includes(r);
                        return (
                          <td key={r} className="text-center">
                            {allowed ? (
                              <Icon name="check" size={18} className="inline text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <span className="text-faint" aria-label={t('rolesView.notAllowed')}>
                                —
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-sm leading-relaxed text-muted">{t('rolesView.note')}</p>
    </div>
  );
}
