import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { formatList } from '@/web/format';
import { currentLang } from '@/lib/i18n';
import { useColors } from '@/lib/theme';
import { Face } from '../Face';
import { Row, Text } from '../ui';

interface Person {
  id: string;
  name: string | null;
  email: string;
  avatarUrl: string | null;
}
const EVERY = 20_000;

/** Who else has this card open to change it, on a phone or the website: said, so two do not work over each other. */
export function Presence({ cardId }: { cardId: string }) {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const [people, setPeople] = useState<Person[]>([]);
  useEffect(() => {
    let here = true;
    const beat = () => {
      if (AppState.currentState !== 'background') void api<Person[]>(`/cards/${cardId}/presence`, { method: 'PUT' }).then((list) => here && setPeople(list), () => undefined);
    };
    beat();
    const timer = setInterval(beat, EVERY);
    return () => {
      here = false;
      clearInterval(timer);
      void api(`/cards/${cardId}/presence`, { method: 'DELETE' }).catch(() => undefined);
    };
  }, [cardId]);
  if (!people.length) return null;
  const name = (p: Person) => p.name?.trim() || p.email.split('@')[0]!;
  const names = formatList(people.slice(0, 2).map(name), currentLang());
  return (
    <Row gap={9} style={{ paddingHorizontal: 18, paddingVertical: 8, backgroundColor: c.accentSoft }}>
      <View style={{ flexDirection: 'row' }}>
        {people.slice(0, 3).map((p, i) => (
          <View key={p.id} style={{ marginStart: i ? -7 : 0 }}>
            <Face name={name(p)} photo={p.avatarUrl} size={24} />
          </View>
        ))}
      </View>
      <Text size="sm" tone="accent" weight="medium" numberOfLines={1} style={{ flex: 1 }} testID="editor-presence">
        {t(people.length === 1 ? 'presence.one' : people.length === 2 ? 'presence.two' : 'presence.many', { name: names, names })}
      </Text>
    </Row>
  );
}
