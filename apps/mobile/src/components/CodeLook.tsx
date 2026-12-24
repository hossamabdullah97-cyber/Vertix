import { useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import type { FullCard } from '@/lib/card-editor';
import type { CardFace } from '@/lib/card-face';
import { tick } from '@/lib/haptic';
import { useColors } from '@/lib/theme';
import { QR_DOTS, QR_INKS, QR_MARKS, qrColor, qrLookOf, qrMarkOf, type QrLook } from '@/web/qr-art';
import { CardCode } from './CardCode';
import { Icon, Notice, Row, Sheet, Text } from './ui';

/** Short, so a small one still shows the shape of its dots. */
const SAMPLE = 'vertex';

/** The look of a card's code: each choice shown as the code it makes, and kept at once. */
export function CodeLook({ open, onClose, card, face, url, onCard }: { open: boolean; onClose: () => void; card: FullCard; face: CardFace; url: string; /** The card with its new look, shown before it is kept. */ onCard: (card: FullCard) => void }) {
  const { t } = useTranslation();
  const look = qrLookOf(card.theme);
  const { logo, avatar } = face;
  // One after another, so the last choice is the one that stays.
  const queue = useRef(Promise.resolve());
  const waiting = useRef(0);
  /** The card as the server last had it, to go back to when a choice is not kept. */
  const kept = useRef(card);
  const [problem, setProblem] = useState(false);

  const pick = (to: Partial<QrLook>) => {
    const next = { ...card, theme: { ...card.theme, qr: { ...look, ...to } } };
    tick();
    setProblem(false);
    if (!waiting.current++) kept.current = card;
    onCard(next);
    queue.current = queue.current
      .then(() => api(`/cards/${card.id}`, { method: 'PATCH', json: { theme: { qr: next.theme.qr } } }))
      .then(
        () => {
          kept.current = next;
        },
        () => {
          onCard(kept.current);
          setProblem(true);
        },
      )
      .finally(() => {
        waiting.current -= 1;
      });
  };
  const drawn = (to: Partial<QrLook>): CardFace['code'] => {
    const l = { ...look, ...to };
    return { ...l, color: qrColor(l.ink, face.look.accent), picture: qrMarkOf(l, { logo, avatar }) };
  };
  /** What the card has not got yet is added in the editor, where it belongs to the whole card. */
  const add = (place: 'brand' | 'info') => {
    onClose();
    router.push({ pathname: '/card/edit/[id]', params: { id: card.id, open: place } });
  };

  return (
    <Sheet
      visible={open}
      title={t('share.own.title')}
      onClose={onClose}
      closeLabel={t('share.own.done')}
      doneLabel={t('share.own.done')}
      top={
        <View style={{ alignItems: 'center', paddingBottom: 14 }}>
          <View style={{ backgroundColor: '#FFFFFF', borderRadius: 26, padding: 18 }}>
            <CardCode value={url} code={face.code} size={190} testID="code-look" />
          </View>
        </View>
      }
    >
      {problem && <Notice tone="danger">{t('share.own.failed')}</Notice>}
      <Choices title={t('share.own.dots')}>
        {QR_DOTS.map((d) => (
          <Tile key={d} on={look.dots === d} label={t(`share.own.${d === 'dots' ? 'dotted' : d}`)} onPress={() => pick({ dots: d })} testID={`code-dots-${d}`}>
            <CardCode value={SAMPLE} code={{ ...drawn({ dots: d }), picture: '' }} size={62} />
          </Tile>
        ))}
      </Choices>
      <Choices title={t('share.own.ink')}>
        {QR_INKS.map((i) => (
          <Tile key={i} on={look.ink === i} label={t(`share.own.${i}`)} onPress={() => pick({ ink: i })} testID={`code-ink-${i}`}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: qrColor(i, face.look.accent) }} />
          </Tile>
        ))}
      </Choices>
      <Choices title={t('share.own.mark')}>
        {QR_MARKS.map((m) => {
          const missing = (m === 'logo' && !logo) || (m === 'photo' && !avatar);
          return (
            <Tile key={m} on={!missing && look.mark === m} label={t(missing ? (m === 'logo' ? 'share.own.addLogo' : 'share.own.addPhoto') : `share.own.${m}`)} onPress={() => (missing ? add(m === 'logo' ? 'brand' : 'info') : pick({ mark: m }))} testID={`code-mark-${m}`}>
              {missing ? <Icon name="plus" size={26} color="#5A6270" /> : <CardCode value={SAMPLE} code={drawn({ mark: m })} size={62} />}
            </Tile>
          );
        })}
      </Choices>
      <Text size="sm" tone="muted">
        {t('share.own.hint')}
      </Text>
    </Sheet>
  );
}

function Choices({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Text weight="semibold">{title}</Text>
      <Row gap={10} align="stretch">
        {children}
      </Row>
    </View>
  );
}

function Tile({ on, label, onPress, children, testID }: { on: boolean; label: string; onPress: () => void; children: ReactNode; testID?: string }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={onPress} testID={testID} style={({ pressed }) => ({ flex: 1, gap: 8, opacity: pressed ? 0.8 : 1 })}>
      <View style={{ height: 92, borderRadius: 20, backgroundColor: '#FFFFFF', borderWidth: 2.5, borderColor: on ? c.accent : c.line, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
      <Text size="sm" weight={on ? 'semibold' : 'medium'} tone={on ? undefined : 'muted'} numberOfLines={2} style={{ textAlign: 'center' }}>
        {label}
      </Text>
    </Pressable>
  );
}
