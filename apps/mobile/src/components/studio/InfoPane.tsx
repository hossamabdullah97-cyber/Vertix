import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, View, type TextInput } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useStudio } from '@/lib/studio';
import { useColors } from '@/lib/theme';
import type { LogoRead } from '../LogoReader';
import { Field, Icon, Notice, Row, Text } from '../ui';
import { Fold, Quiet, SwitchRow } from './parts';
import { usePhoto } from './PhotoField';

const str = (v: unknown) => (typeof v === 'string' ? v : '');
export const phoneProblem = (v: string) => (v.trim() && (v.replace(/\D/g, '').length < 7 || !/^[+\d\s().-]+$/.test(v.trim())) ? 'phone' : null);
export const emailProblem = (v: string) => (v.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? 'email' : null);

/** What is asked of everyone; the rest is folded under it. */
const SHORT = ['fullName', 'title', 'company'];

/**
 * Who the card is for: the photo or logo, the name and work. A few
 * lines about them, the number and email people save, languages and the second
 * language are folded under them (apps/web/components/studio/InfoPane.tsx).
 */
export function InfoPane({ read, at }: { read: (src: string) => Promise<LogoRead>; /** The line pressed on the card: ready to be written in. */ at?: { field: string } }) {
  const { t: app } = useTranslation();
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const { vcard, setVcard, about, setAbout, saveAbout, followContact, offerColors } = useStudio();
  const avatar = str(vcard.avatar);
  const photo = usePhoto(t('infoPart.photo'), [1, 1], (url, local) => {
    setVcard({ avatar: url });
    void read(url || local).then((r) => r.colors.length && offerColors(r.colors.slice(0, 3)));
  });
  const [left, setLeft] = useState({ phone: false, email: false });
  // What the number was when it was tapped, to know which apps carry it.
  const before = useRef({ phone: '', email: '' });

  const inputs = useRef<Record<string, TextInput | null>>({});
  useEffect(() => {
    if (!at) return;
    // Once what holds it has come to rest.
    const timer = setTimeout(() => inputs.current[at.field]?.focus(), 340);
    return () => clearTimeout(timer);
  }, [at]);

  const line = (key: string, label: string, placeholder: string, more: object = {}) => <Field ref={(el) => void (inputs.current[key] = el)} label={label} value={str(vcard[key])} onChangeText={(v) => setVcard({ [key]: v })} placeholder={placeholder} testID={`info-${key}`} {...more} />;
  const contact = (key: 'phone' | 'email') => {
    const value = str(vcard[key]);
    const problem = (key === 'phone' ? phoneProblem : emailProblem)(value);
    return line(key, t(key === 'phone' ? 'infoPart.mobile' : 'profile.email'), t(key === 'phone' ? 'infoPart.mobilePlaceholder' : 'profile.emailPlaceholder'), {
      keyboardType: key === 'phone' ? 'phone-pad' : 'email-address',
      autoCapitalize: 'none',
      autoCorrect: false,
      style: { textAlign: 'left' },
      error: left[key] && problem ? t(`common:validation.${problem}`) : null,
      onFocus: () => (before.current[key] = value),
      onBlur: () => {
        setLeft((l) => ({ ...l, [key]: true }));
        const [from, to] = [before.current[key].trim(), value.trim()];
        if (from && to && from !== to && !problem) followContact(key, from, to);
      },
    });
  };

  return (
    <View style={{ gap: 16 }}>
      <Row gap={14}>
        <Pressable onPress={photo.open} accessibilityRole="button" accessibilityLabel={t('phoneFace.changePhoto')} testID="face-photo" style={{ width: 72, height: 72, borderRadius: 20, backgroundColor: c.canvas, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
          {photo.busy ? <ActivityIndicator color={c.muted} /> : avatar ? <Image source={{ uri: avatar }} style={{ width: '100%', height: '100%' }} /> : <Icon name="camera" size={25} />}
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text weight="medium">{t('infoPart.photo')}</Text>
          <Row gap={18}>
            <Quiet label={photo.busy ? t('upload.uploading') : t(avatar ? 'upload.replace' : 'infoPart.choose')} onPress={photo.library} />
            {avatar ? <Quiet label={t('upload.remove')} tone="muted" onPress={() => setVcard({ avatar: '' })} /> : null}
          </Row>
        </View>
      </Row>
      {photo.problem ? <Notice tone="danger">{photo.problem}</Notice> : null}

      {line('fullName', t('profile.fullName'), t('profile.fullNamePlaceholder'), { autoComplete: 'name' })}
      {line('title', t('profile.jobTitle'), t('profile.jobTitlePlaceholder'), { autoComplete: 'organization-title' })}
      {line('company', t('profile.company'), t('profile.companyPlaceholder'), { autoComplete: 'organization' })}

      <Fold title={t('infoPart.more')} hint={app('editor.tap.moreInfo')} open={!!at && !SHORT.includes(at.field)} testID="info-more">
        <Field ref={(el) => void (inputs.current.about = el)} label={t('profileTab.about')} value={about} onChangeText={setAbout} onBlur={() => void saveAbout()} placeholder={t('sections.bioPlaceholder')} multiline maxLength={1000} textAlignVertical="top" style={{ minHeight: 118, paddingTop: 14 }} testID="info-about" />
        {line('location', t('profile.location'), t('profile.locationPlaceholder'))}
        <Text size="sm" tone="muted">
          {t('infoPart.savedContact')}
        </Text>
        {contact('phone')}
        {contact('email')}
        {line('greeting', t('profile.greeting'), t('profile.greetingPlaceholder'), { maxLength: 60 })}
        {line('languages', t('profile.languages'), t('profile.languagesPlaceholder'))}
        {line('responseTime', t('profile.responseTime'), t('profile.responseTimePlaceholder'))}
        <SecondLanguage />
      </Fold>
    </View>
  );
}

type Lang = 'en' | 'ar';
type AltKey = 'fullName' | 'title' | 'company' | 'location' | 'greeting' | 'about';
type Alt = { lang: Lang } & Partial<Record<AltKey, string>>;

/** The card written once more in the other language: visitors whose phone is in it see it first. */
function SecondLanguage() {
  const { t } = useTranslation('cardEditor');
  const { vcard, setVcard, lang } = useStudio();
  const other: Lang = lang === 'ar' ? 'en' : 'ar';
  const stored = vcard.alt as Alt | undefined;
  // Written for the language the card is now in (it was switched): start over.
  const now = stored?.lang === other ? stored : undefined;
  const put = (alt: Alt | undefined) =>
    setVcard((v) => {
      const { alt: _was, ...rest } = v;
      return alt ? { ...rest, alt } : rest;
    });
  const name = t('second.title', { language: t(`second.lang.${other}`) });
  const field = (key: AltKey, label: string, ar: string, en: string, more: object = {}) => (
    <Field label={label} value={now?.[key] ?? ''} onChangeText={(v) => put({ ...(now ?? { lang: other }), [key]: v })} placeholder={other === 'ar' ? ar : en} style={{ textAlign: other === 'ar' ? 'right' : 'left' }} testID={`alt-${key}`} {...more} />
  );
  return (
    <View style={{ gap: 12 }}>
      <SwitchRow on={!!now} onChange={() => put(now ? undefined : { lang: other })} title={name} hint={t('second.hint', { language: t(`second.lang.${other}`) })} testID="second-language" />
      {now && (
        <>
          {field('fullName', t('profile.fullName'), 'مريم خالد', 'Mariam Khaled')}
          {field('title', t('profile.jobTitle'), 'مديرة المبيعات', 'Sales Director')}
          {field('company', t('profile.company'), 'فيرتكس للمقاولات', 'Vertex Build')}
          {field('location', t('profile.location'), 'القاهرة، مصر', 'Cairo, Egypt')}
          {field('greeting', t('profile.greeting'), 'أهلاً بك في بطاقتي الرقمية', 'Welcome to my digital card')}
          {field('about', t('second.about'), '', '', { multiline: true, textAlignVertical: 'top', style: { minHeight: 92, paddingTop: 14, textAlign: other === 'ar' ? 'right' : 'left' } })}
          {!now.fullName?.trim() && (
            <Text size="sm" tone="warning">
              {t('second.needName')}
            </Text>
          )}
        </>
      )}
    </View>
  );
}
