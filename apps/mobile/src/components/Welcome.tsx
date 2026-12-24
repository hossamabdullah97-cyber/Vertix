import { useState, type ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import type { FullCard } from '@/lib/card-editor';
import type { Interest, Lead } from '@/lib/crm';
import { currentLang, setLang } from '@/lib/i18n';
import { useColors } from '@/lib/theme';
import { CardFace } from './CardFace';
import { NumberTile } from './charts';
import { LightBar } from './hero';
import { Dots, Pager } from './Pager';
import { LeadCard } from './people';
import { Button, Icon, Row, Text, VMark } from './ui';

const PAGES = ['card', 'people', 'numbers'] as const;
/** The width the examples are drawn at, then made smaller to fit. */
const WIDE = 340;
const nothing = () => undefined;
const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

/** The first thing a new person sees: what the app does, shown with its own pieces and example people. */
export function Welcome({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const { top, bottom } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [at, setAt] = useState(0);
  const other = currentLang() === 'ar' ? 'en' : 'ar';
  const art = Math.max(250, Math.min(370, height - 440));
  return (
    <View style={{ flex: 1, backgroundColor: c.brand, paddingTop: Math.max(top, 14) + 6, paddingBottom: Math.max(bottom, 16) + 8 }}>
      <LightBar />
      <Row style={{ justifyContent: 'space-between', paddingHorizontal: 18 }}>
        <Row gap={11}>
          <VMark size={30} color="#FFFFFF" />
          <Text size="lg" weight="semibold" style={{ color: '#FFFFFF' }}>
            Vertex Connect
          </Text>
        </Row>
        <Pressable accessibilityRole="button" onPress={() => void setLang(other)} style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 14, borderRadius: 14, backgroundColor: pressed ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.16)', flexDirection: 'row', alignItems: 'center', gap: 7 })}>
          <Icon name="globe" size={17} color="#FFFFFF" />
          <Text size="sm" style={{ color: '#FFFFFF' }}>
            {other === 'en' ? 'English' : 'العربية'}
          </Text>
        </Pressable>
      </Row>
      <Pager
        pages={[...PAGES]}
        keyOf={(k) => k}
        onAt={setAt}
        testID="welcome-pages"
        style={{ flex: 1 }}
        render={(k) => (
          <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 24, gap: 26 }}>
            <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: art, alignItems: 'center', justifyContent: 'center' }}>
              <Shrunk to={art}>{k === 'card' ? <ExampleCard /> : k === 'people' ? <ExamplePeople /> : <ExampleNumbers />}</Shrunk>
            </View>
            <View style={{ gap: 6 }}>
              <Text weight="bold" accessibilityRole="header" style={{ color: '#FFFFFF', fontSize: 27, lineHeight: 41, textAlign: 'center' }}>
                {t(`welcome.${k}.title`)}
              </Text>
              <Text style={{ color: '#FFFFFF', opacity: 0.92, fontSize: 16, lineHeight: 26, textAlign: 'center' }}>{t(`welcome.${k}.body`)}</Text>
            </View>
          </View>
        )}
      />
      <View style={{ paddingHorizontal: 18, gap: 10, paddingTop: 16 }}>
        <Dots count={PAGES.length} at={at} light />
        <Button
          label={t('welcome.start')}
          kind="white"
          onPress={() => {
            onDone();
            router.push('/register');
          }}
          style={{ marginTop: 8 }}
          testID="welcome-start"
        />
        <Button label={t('welcome.have')} kind="glass" onPress={onDone} testID="welcome-have" />
      </View>
    </View>
  );
}

/** Drawn at its own size and made smaller when the phone is short. */
function Shrunk({ to, children }: { to: number; children: ReactNode }) {
  const [h, setH] = useState(0);
  return (
    <View onLayout={(e) => setH(e.nativeEvent.layout.height)} style={{ width: WIDE, opacity: h ? 1 : 0, transform: [{ scale: h > to ? to / h : 1 }] }}>
      {children}
    </View>
  );
}

function ExampleCard() {
  const { t } = useTranslation();
  const action = (id: string, type: string, order: number, config: Record<string, unknown>) => ({ id, type, order, isActive: true, config });
  const card: FullCard = {
    id: 'example',
    slug: '',
    ownerId: '',
    isPublished: true,
    templateId: '',
    theme: { accent: '#0E1A33' },
    vcardData: { fullName: t('welcome.example.name'), title: t('welcome.example.title') },
    actions: [action('a', 'WHATSAPP', 0, { phone: '+20 100 000 0000' }), action('b', 'EMAIL', 1, { email: 'hello@example.com' }), action('c', 'WEBSITE', 2, { url: 'https://instagram.com/example' })],
  };
  return <CardFace card={card} width={WIDE} height={482} onOpen={nothing} onShare={nothing} />;
}

function ExamplePeople() {
  const { t } = useTranslation();
  const people: [Interest['sign'], number, Interest['warmth']][] = [
    [{ kind: 'visits', at: ago(2), count: 3 }, 82, 'HOT'],
    [{ kind: 'click', at: ago(5), action: 'WHATSAPP' }, 61, 'WARM'],
    [{ kind: 'save', at: ago(26) }, 44, 'WARM'],
  ];
  return (
    <View style={{ gap: 10 }}>
      {people.map(([sign, score, warmth], i) => {
        const lead: Lead = { id: String(i), name: t(`welcome.example.p${i}`), company: t(`welcome.example.c${i}`), email: null, phone: '01000000000', score: 0, value: 0, temperature: warmth, source: 'QR', stageId: null, createdAt: sign.at, card: null };
        return <LeadCard key={i} lead={lead} interest={{ id: lead.id, score, warmth, sign }} reach={i === 0} />;
      })}
    </View>
  );
}

function ExampleNumbers() {
  const { t } = useTranslation();
  const tiles: [string, string, string, number, number[]][] = [
    ['eye', 'opened', '128', 24, [8, 12, 10, 18, 16, 25, 31]],
    ['bookmark', 'saved', '36', 12, [2, 5, 4, 6, 5, 8, 9]],
    ['pointer', 'clicked', '54', 18, [5, 4, 9, 7, 10, 9, 14]],
    ['nfc', 'tapped', '21', 40, [1, 2, 2, 4, 3, 4, 7]],
  ];
  return (
    <View style={{ gap: 12 }}>
      {[tiles.slice(0, 2), tiles.slice(2)].map((row, i) => (
        <Row key={i} gap={12} align="stretch">
          {row.map(([icon, key, value, pct, values]) => (
            <NumberTile key={key} icon={icon} label={t(`welcome.example.${key}`)} value={value} pct={pct} values={values} />
          ))}
        </Row>
      ))}
    </View>
  );
}
