import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { hasWidget, pinWidget, widgetCard, type WidgetCard } from '@/widget/card';
import { useColors } from '@/lib/theme';
import { Button, Card, Loading, Notice, Sheet, Text } from './ui';

/** The home-screen widget before it is put there: how it will look, drawn by the phone as it will be, and one button. */
export function WidgetSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const [card, setCard] = useState<WidgetCard | null | undefined>();
  const [byHand, setByHand] = useState(false);
  useEffect(() => {
    if (open) void widgetCard().then(setCard);
  }, [open]);
  return (
    <Sheet visible={open} title={t('widget.add')} onClose={onClose} closeLabel={t('common.close')}>
      <Text tone="muted">{t(card === null ? 'share.noneBody' : 'widget.about')}</Text>
      {card === undefined ? <Loading /> : card ? <Preview card={card} /> : null}
      {byHand ? <Notice>{t('widget.failed')}</Notice> : null}
      {card ? (
        <Button
          label={t('widget.put')}
          icon="plus"
          testID="widget-put"
          onPress={() =>
            void pinWidget().then(
              (ok) => (ok ? onClose() : setByHand(true)),
              () => setByHand(true),
            )
          }
        />
      ) : null}
    </Sheet>
  );
}

function Preview({ card }: { card: WidgetCard }) {
  const c = useColors();
  const render = useCallback(
    (size: { width: number; height: number }) => {
      const { draw } = require('@/widget/ShareCard') as typeof import('@/widget/ShareCard');
      return draw(card, size);
    },
    [card],
  );
  if (!hasWidget) return null;
  // Loaded only where it is there: loading it is what fails on an older build.
  const { WidgetPreview } = require('react-native-android-widget') as typeof import('react-native-android-widget');
  return (
    <Card tile style={{ alignItems: 'center', paddingVertical: 28, backgroundColor: c.elevated }}>
      <View testID="widget-preview">
        <WidgetPreview renderWidget={render} width={190} height={200} />
      </View>
    </Card>
  );
}
