import { useState } from 'react';
import { View } from 'react-native';
import { router, Stack, useLocalSearchParams, type Href } from 'expo-router';
import { Button, Card, Empty, Icon, Row, Screen, SectionTitle, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { currentLang } from '@/lib/i18n';
import { appRoute } from '@/lib/links';
import { useColors } from '@/lib/theme';
import { article, HELP } from '@/web/help';
import { Articles } from './index';

/** One help article, and the screen where it is done. */
export default function HelpArticleScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const [answer, setAnswer] = useState<boolean | null>(null);
  const c = useColors();
  const lang = currentLang();
  const { ui } = HELP[lang];
  const a = article(lang, slug);
  if (!a)
    return (
      <Screen edges={[]}>
        <Empty icon="help" title={ui.notFound} body={ui.notFoundBody} />
      </Screen>
    );
  const to = a.href ? appRoute(a.href) : null;
  const related = (a.related ?? []).map((s) => article(lang, s)).filter((x) => !!x);
  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: ui.title }} />
      <Text weight="bold" style={{ fontSize: 21, lineHeight: 32 }} accessibilityRole="header">
        {a.title}
      </Text>
      <Card style={{ gap: 16 }}>
        {a.body.map((b, i) =>
          'p' in b ? (
            <Text key={i} style={{ fontSize: 14.5, lineHeight: 25 }}>
              {b.p}
            </Text>
          ) : 'steps' in b ? (
            <View key={i} style={{ gap: 12 }}>
              {b.steps.map((s, n) => (
                <Row key={n} gap={12} align="flex-start">
                  <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                    <Text weight="semibold" tone="accent" size="sm">
                      {n + 1}
                    </Text>
                  </View>
                  <Text style={{ flex: 1, fontSize: 14.5, lineHeight: 25 }}>{s}</Text>
                </Row>
              ))}
            </View>
          ) : (
            <Row key={i} gap={10} align="flex-start" style={{ backgroundColor: c.canvas, borderRadius: 16, padding: 14 }}>
              <Icon name="info" size={19} color={c.accentText} />
              <Text style={{ flex: 1 }}>{b.tip}</Text>
            </Row>
          ),
        )}
        {to && a.action ? <Button label={a.action} onPress={() => router.push(to as Href)} /> : null}
      </Card>
      <Card style={{ gap: 12 }}>
        <Text weight="medium">{answer === null ? ui.helpful : answer ? ui.thanks : ui.thanksNo}</Text>
        {answer === null ? (
          <Row gap={10}>
            {([true, false] as const).map((yes) => (
              <Button key={String(yes)} small kind="secondary" label={yes ? ui.yes : ui.no} onPress={() => (setAnswer(yes), void api('/support/feedback', { method: 'POST', json: { article: slug, helpful: yes } }).catch(() => undefined))} style={{ minWidth: 84 }} testID={`help-${yes ? 'yes' : 'no'}`} />
            ))}
          </Row>
        ) : answer ? null : (
          <Button small label={ui.contact} icon="message" onPress={() => router.push({ pathname: '/help', params: { write: '1' } })} style={{ alignSelf: 'flex-start' }} />
        )}
      </Card>
      {related.length ? (
        <>
          <SectionTitle>{ui.related}</SectionTitle>
          <Articles list={related} />
        </>
      ) : null}
    </Screen>
  );
}
