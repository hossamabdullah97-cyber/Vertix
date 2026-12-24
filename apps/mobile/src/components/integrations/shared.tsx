import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { tick } from '@/lib/haptic';
import { sure } from '@/lib/say';
import { useColors } from '@/lib/theme';
import { EVENT_GROUPS } from '@/web/integrations';
import { Button, Card, Icon, Notice, Row, SectionTitle, Sheet, Text } from '../ui';

/** What one part asks another to open: an app pointing at a webhook, or at a ready automation. */
export type Handoff = { kind: 'webhook' } | { kind: 'automation'; template: string } | { kind: 'keys' };
export type Said = { tone: 'success' | 'danger' | 'warning'; text: string } | null;

/** An event in words, or its own key when it has none. */
export const eventLabel = (t: TFunction, key: string): string => (key === '*' ? t('integrations:events.all') : t(`integrations:events.${key}`, { defaultValue: key }));
/** A name in either script kept in its place inside a sentence. */
export const iso = (v: string) => `\u2068${v}\u2069`;

export const eventOptions = (t: TFunction, events: readonly string[] = EVENT_GROUPS.flatMap((g) => g.events)) => events.map((e) => ({ value: e, label: eventLabel(t, e) }));

/** A part of a page: its name, a line about it, and what it holds. */
export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle>{title}</SectionTitle>
      {hint ? (
        <Text size="sm" tone="muted" style={{ marginTop: -4 }}>
          {hint}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

/** Something to copy, left to right in either language. */
export function CopyField({ value, onCopied, testID }: { value: string; onCopied?: () => void; testID?: string }) {
  const { t } = useTranslation('integrations');
  const c = useColors();
  const [copied, setCopied] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('copy')}
      testID={testID}
      onPress={async () => {
        await Clipboard.setStringAsync(value);
        tick();
        setCopied(true);
        onCopied?.();
        setTimeout(() => setCopied(false), 1800);
      }}
      style={({ pressed }) => ({ borderRadius: 16, backgroundColor: pressed ? c.elevated : c.canvas, padding: 14, gap: 10 })}
    >
      <Text size="sm" selectable style={{ writingDirection: 'ltr', textAlign: 'left' }}>
        {value}
      </Text>
      <Row gap={6}>
        <Icon name={copied ? 'check' : 'copy'} size={16} color={c.accentText} />
        <Text size="sm" weight="medium" tone="accent">
          {t(copied ? 'copied' : 'copy')}
        </Text>
      </Row>
    </Pressable>
  );
}

/** A secret that is shown only this once: closed without being copied, it asks first. */
export function Secret({ value, title, children, onDone }: { value: string; title: string; children?: ReactNode; onDone: () => void }) {
  const { t } = useTranslation('integrations');
  const [copied, setCopied] = useState(false);
  const leave = async () => {
    if (!copied && !(await sure(title, t('translation:tools.leaveSecret'), t('secretDialog.body')))) return;
    setCopied(false);
    onDone();
  };
  return (
    <Sheet visible={!!value} title={title} onClose={() => void leave()} closeLabel={t('close')}>
      <Notice tone="warning">{t('secretDialog.body')}</Notice>
      <CopyField value={value} onCopied={() => setCopied(true)} testID="secret-copy" />
      {children}
      <Button label={t('secretDialog.done')} onPress={() => void leave()} testID="secret-done" />
    </Sheet>
  );
}

/** Steps to follow somewhere else, numbered. */
export function Steps({ steps }: { steps: string[] }) {
  const c = useColors();
  return (
    <View style={{ gap: 12 }}>
      {steps.map((s, i) => (
        <Row key={s} gap={12} align="flex-start">
          <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Text size="sm" weight="semibold" tone="accent">
              {i + 1}
            </Text>
          </View>
          <Text style={{ flex: 1 }}>{s}</Text>
        </Row>
      ))}
    </View>
  );
}

/** One of a list, picked by a tap. */
export function PickOne({ items, value, onPick, testID }: { items: { id: string; name: string; note?: string }[]; value: string | null; onPick: (id: string) => void; testID?: string }) {
  const c = useColors();
  return (
    <Card padded={false}>
      {items.map((x) => {
        const on = x.id === value;
        return (
          <Pressable key={x.id} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onPick(x.id)} testID={testID} style={({ pressed }) => ({ backgroundColor: pressed ? c.canvas : 'transparent', paddingHorizontal: 16 })}>
            <Row gap={12} style={{ minHeight: 54 }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: on ? 7 : 1.5, borderColor: on ? c.accent : c.lineStrong }} />
              <Text weight={on ? 'medium' : 'regular'} numberOfLines={1} style={{ flex: 1 }}>
                {x.name}
              </Text>
              {x.note ? (
                <Text size="sm" tone="muted">
                  {x.note}
                </Text>
              ) : null}
            </Row>
          </Pressable>
        );
      })}
    </Card>
  );
}

export const LTR = { textAlign: 'left', writingDirection: 'ltr' } as const;
/** For addresses and keys: nothing corrected, nothing remembered. */
export const CODE = { autoCapitalize: 'none', autoCorrect: false, autoComplete: 'off', spellCheck: false } as const;
