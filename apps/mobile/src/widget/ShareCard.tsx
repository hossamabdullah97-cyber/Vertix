import { FlexWidget, SvgWidget, TextWidget, type WidgetInfo, type WidgetTaskHandlerProps } from 'react-native-android-widget';
import { widgetCard, type WidgetCard } from './card';
import { qrSvg } from './qr';

const OPEN = { clickAction: 'OPEN_URI', clickActionData: { uri: 'vertexconnect://share' } } as const;

/** The person's code on their home screen, under a tap that opens the share screen. Wide enough, it says whose it is. */
export function draw(card: WidgetCard | null, { width, height }: Pick<WidgetInfo, 'width' | 'height'>) {
  const color = (card?.color ?? '#1557E6') as `#${string}`;
  if (!card)
    return (
      <FlexWidget {...OPEN} accessibilityLabel="Vertex Connect" style={{ width: 'match_parent', height: 'match_parent', backgroundColor: color, borderRadius: 26, alignItems: 'center', justifyContent: 'center', padding: 14 }}>
        <TextWidget text="Vertex Connect" style={{ color: '#FFFFFF', fontSize: 16, fontWeight: 'bold', textAlign: 'center' }} />
      </FlexWidget>
    );
  const wide = width >= height * 1.55;
  // The code keeps its white edge: a camera needs it.
  const side = Math.max(72, Math.min(height - 24, wide ? width * 0.45 : width - 24) - (wide ? 0 : 24));
  const code = (
    <FlexWidget style={{ width: side, height: side, backgroundColor: '#FFFFFF', borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}>
      <SvgWidget svg={qrSvg(card.url, card.code)} style={{ width: side - 22, height: side - 22 }} />
    </FlexWidget>
  );
  return (
    <FlexWidget {...OPEN} accessibilityLabel={`${card.name}. ${card.hint}`} style={{ width: 'match_parent', height: 'match_parent', backgroundColor: color, borderRadius: 26, flexDirection: wide ? 'row' : 'column', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
      {code}
      {wide ? (
        <FlexWidget style={{ flex: 1, paddingHorizontal: 14, justifyContent: 'center' }}>
          <TextWidget text={card.name} maxLines={2} truncate="END" style={{ color: '#FFFFFF', fontSize: 18, fontWeight: 'bold' }} />
          <TextWidget text={card.role || card.hint} maxLines={2} truncate="END" style={{ color: '#FFFFFF', fontSize: 13 }} />
        </FlexWidget>
      ) : (
        <TextWidget text={card.name} maxLines={1} truncate="END" style={{ color: '#FFFFFF', fontSize: 13, fontWeight: 'bold', marginTop: 4, textAlign: 'center' }} />
      )}
    </FlexWidget>
  );
}

/** What the phone asks for when the widget is added, resized or due: drawn without opening the app. */
export async function onWidget({ widgetInfo, widgetAction, renderWidget }: WidgetTaskHandlerProps): Promise<void> {
  if (widgetAction === 'WIDGET_DELETED' || widgetAction === 'WIDGET_CLICK') return;
  renderWidget(draw(await widgetCard(), widgetInfo));
}
