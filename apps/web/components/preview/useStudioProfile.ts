'use client';

import { useEffect, useMemo, useState } from 'react';
import { authFetch, getActiveOrgId, type Card, type Section, type CardAction } from '@/lib/client';
import { ORG_UPDATED } from '@/components/OrgMark';
import { buildProfile, type CardBrand, type ProfileData } from '@/lib/profile';
import { profileStrings } from '@/lib/profileI18n';
import { isPaidPlan, type Plan } from '@vertex/shared';

/** The payment links the Studio holds; only what the card shows is needed. */
export interface PreviewPaymentLink {
  id: string;
  platform: string;
  displayName: string;
  url?: string;
  description?: string | null;
  isActive?: boolean;
  order?: number;
}

/**
 * The card as the Studio is editing it, drawn the way the published page
 * draws it: the workspace's name and logo and the verified badge its plan
 * earns included. Shared by the preview and the phone's edit-on-the-card view.
 */
export function useStudioProfile({
  card,
  sections,
  actions,
  paymentLinks = [],
  slug,
  viewLang = null,
}: {
  card: Card;
  sections: Section[];
  actions: CardAction[];
  paymentLinks?: PreviewPaymentLink[];
  slug: string;
  viewLang?: 'en' | 'ar' | null;
}): ProfileData {
  const [brand, setBrand] = useState<CardBrand | null>(null);
  const [verified, setVerified] = useState(false);
  useEffect(() => {
    if (!getActiveOrgId()) return;
    const read = () => authFetch<{ name: string; kind?: string; plan: Plan; branding: Record<string, unknown> | null }>('/orgs/current')
      .then((o) => {
        // A person's own workspace is their name, not a company: the published card shows none.
        setBrand(o.kind === 'PERSONAL' ? null : { name: o.name, logo: typeof o.branding?.logo === 'string' && o.branding.logo ? o.branding.logo : null, mark: o.branding?.markOf === o.branding?.logo && typeof o.branding?.logoMark === 'string' ? o.branding.logoMark : null });
        setVerified(isPaidPlan(o.plan));
      })
      .catch(() => {});
    void read();
    // A new logo shows on the card at once, wherever it was put.
    window.addEventListener(ORG_UPDATED, read);
    return () => window.removeEventListener(ORG_UPDATED, read);
  }, []);

  return useMemo(
    () =>
      buildProfile({
        slug,
        brand,
        verified,
        theme: card.theme,
        vcardData: card.vcardData,
        sections,
        actions: actions.filter((a) => a.isActive),
        paymentLinks: paymentLinks
          .filter((l) => l.isActive !== false)
          .map((l, i) => ({ id: l.id, platform: l.platform, displayName: l.displayName, url: l.url ?? '#', description: l.description ?? null, order: l.order ?? i })),
        fallbackName: profileStrings(card.theme?.lang === 'ar' ? 'ar' : 'en').yourName,
        viewLang: viewLang ?? undefined,
      }),
    [slug, brand, verified, card.theme, card.vcardData, sections, actions, paymentLinks, viewLang],
  );
}

