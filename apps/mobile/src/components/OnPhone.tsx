import { useEffect } from 'react';
import { Platform } from 'react-native';
import { router, type Href } from 'expo-router';
import * as QuickActions from 'expo-quick-actions';
import { useTranslation } from 'react-i18next';
import { identityOf, lookOf, type FullCard } from '@/lib/card-editor';
import { cardName, cardUrl } from '@/lib/cards';
import { reportError } from '@/lib/errors';
import { useSession } from '@/lib/session';
import { qrColor, qrLookOf } from '@/web/qr-art';
import { ground } from '@/lib/tint';
import { useApi } from '@/lib/use-api';
import { setWidgetCard } from '@/widget/card';

const GO = [
  { id: 'share', icon: { android: 'shortcut_share', ios: 'symbol:qrcode' }, href: '/share' },
  { id: 'scan', icon: { android: 'shortcut_scan', ios: 'symbol:viewfinder' }, href: '/scan' },
  { id: 'add', icon: { android: 'shortcut_add', ios: 'symbol:person.badge.plus' }, href: '/lead/new' },
] as const;

let started = false;

/** The app outside itself while someone is signed in: what a press on its icon offers, and their code on the home screen. */
export function OnPhone() {
  const { t } = useTranslation();
  const { me } = useSession();
  const cards = useApi<FullCard[]>('/cards');

  useEffect(() => {
    void QuickActions.setItems(GO.map((g) => ({ id: g.id, title: t(`shortcuts.${g.id}`), icon: Platform.OS === 'ios' ? g.icon.ios : g.icon.android }))).catch(reportError);
    const open = (id?: string) => {
      const to = GO.find((g) => g.id === id)?.href;
      if (to) router.push(to as Href);
    };
    // What the app was started with is gone to once, not again after a change of language or person.
    if (!started) open(QuickActions.initial?.id);
    started = true;
    const sub = QuickActions.addListener((a) => open(a.id));
    return () => {
      sub.remove();
      void QuickActions.setItems([]).catch(() => undefined);
    };
  }, [t]);

  const card = cards.data?.find((x) => x.ownerId === me?.id && x.isPublished) ?? null;
  const known = !!cards.data;
  useEffect(() => {
    if (!known) return;
    const who = card && identityOf(card);
    void setWidgetCard(card && who ? { name: cardName(card), role: who.title.trim() || who.company.trim(), url: `${cardUrl(card.slug)}?via=qr`, color: ground(lookOf(card).accent, '#1557E6'), hint: t('widget.hint'), code: { color: qrColor(qrLookOf(card.theme).ink, lookOf(card).accent), dots: qrLookOf(card.theme).dots } } : null).catch(reportError);
  }, [known, card, t]);
  // Signed out: nobody's code stays on the home screen.
  useEffect(() => () => void setWidgetCard(null).catch(() => undefined), []);
  return null;
}
