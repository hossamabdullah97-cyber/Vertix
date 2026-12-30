import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useFonts } from 'expo-font';
import { Almarai_700Bold } from '@expo-google-fonts/almarai/700Bold';
import { Cairo_600SemiBold } from '@expo-google-fonts/cairo/600SemiBold';
import { Changa_600SemiBold } from '@expo-google-fonts/changa/600SemiBold';
import { ElMessiri_600SemiBold } from '@expo-google-fonts/el-messiri/600SemiBold';
import { PlayfairDisplay_600SemiBold } from '@expo-google-fonts/playfair-display/600SemiBold';
import { ReadexPro_600SemiBold } from '@expo-google-fonts/readex-pro/600SemiBold';
import { ReemKufi_600SemiBold } from '@expo-google-fonts/reem-kufi/600SemiBold';
import { Tajawal_700Bold } from '@expo-google-fonts/tajawal/700Bold';
import { WEB_BASE } from '@/lib/config';
import { useStudio } from '@/lib/studio';
import { radius, useColors } from '@/lib/theme';
import { CARD_COLORS, READY_COVERS, readyCoverOf, readyCoverThumb, readyCoverUrl } from '@/web/covers';
import { kindOf, shortName } from '@/web/link-kinds';
import { BUTTON_STYLES, CARD_FONTS, COVER_H, COVER_STYLES, DESIGNS, DESIGN_FIELDS, dress, GALLERY_STYLES, LAYOUTS, LINK_STYLES, MENU_STYLES, NAME_SIZE, PANELS, PHOTO_SHAPES, surprise, wears, type CardFont, type DesignField, type Look, type MainAction } from '@/web/look';
import { isWorkKind, textOf, workName } from '@/web/work';
import { BrandTile } from '../BrandTile';
import { Button, Icon, Notice, Row, Text } from '../ui';
import { MoreRow } from './EditPage';
import { Looks, type LookChoice } from './Looks';
import { Colors, Fold, Part, RoundButton, Slide, Swipe, SwitchRow, useRing, Word } from './parts';
import { usePhoto } from './PhotoField';
import { useMainName, WORK_ICONS } from './WorkPane';

/** Everything of the look that has a page. */
export type LookStep = LookDetail | 'ready' | 'brand' | 'colors';
const LOOK_ICONS: Record<LookStep, string> = { ready: 'copy', colors: 'palette', cover: 'image', layout: 'layout', name: 'user', apps: 'grid', sections: 'list', buttons: 'button', brand: 'building', language: 'globe' };
export type LookDetail = 'cover' | 'layout' | 'name' | 'apps' | 'sections' | 'buttons' | 'language';

const BACKGROUNDS = ['#FFFFFF', '#FAF6EF', '#F1F4F9', '#14171C', '#0C1B33', '#201018'] as const;
/** The height each layout gives its cover when the owner has not set one. */
const OWN_HEIGHT: Record<Look['layout'], number> = { classic: 400, centered: 164, spotlight: 380, banner: 300, split: 240, minimal: COVER_H.min };

export function Locked() {
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  return (
    <Row gap={10} style={{ borderRadius: radius.md, backgroundColor: c.canvas, paddingHorizontal: 16, paddingVertical: 14 }}>
      <Icon name="lock" size={17} color={c.muted} />
      <Text size="sm" tone="muted" style={{ flex: 1 }}>
        {t('look.locked')}
      </Text>
    </Row>
  );
}

/** Ready designs, each drawn with the owner's own card. */
export function ReadyDesigns() {
  const { t } = useTranslation('cardEditor');
  const { look, coverImage, onDressed, locked } = useStudio();
  const [field, setField] = useState<DesignField | null>(null);
  // The switch is about this visit: their choices are kept until they say otherwise.
  const [keep, setKeep] = useState(true);
  const list = [...DESIGNS.filter((d) => !field || d.field === field), ...(field ? DESIGNS.filter((d) => d.field !== field) : [])];
  const choices: LookChoice[] = list.map((d) => ({ key: d.key, name: t(`look.designs.${d.key}`), ...dress(look, coverImage, d, keep) }));
  const on = list.find((d) => wears(look, coverImage, d, keep))?.key ?? null;
  return (
    <View style={{ gap: 22 }}>
      {look.own.length > 0 && <SwitchRow on={keep} onChange={() => setKeep(!keep)} title={t('look.keep.title', { what: look.own.map((k) => t(`look.keep.${k}`)).join(t('look.keep.and')) })} hint={t('look.keep.hint')} testID="look-keep" />}
      {locked.includes('colors') && <Locked />}
      <Swipe label={t('look.field')}>
        <Word on={!field} onPick={() => setField(null)}>
          {t('look.fields.all')}
        </Word>
        {DESIGN_FIELDS.map((f) => (
          <Word key={f} on={field === f} onPick={() => setField(f)} testID={`field-${f}`}>
            {t(`look.fields.${f}`)}
          </Word>
        ))}
      </Swipe>
      <Part title={t('look.allYours')}>
        <Looks choices={choices} on={on} onPick={onDressed} />
      </Part>
    </View>
  );
}

const FONT: Record<CardFont, string> = { modern: 'ReadexPro_600SemiBold', cairo: 'Cairo_600SemiBold', tajawal: 'Tajawal_700Bold', almarai: 'Almarai_700Bold', messiri: 'ElMessiri_600SemiBold', elegant: 'PlayfairDisplay_600SemiBold', kufi: 'ReemKufi_600SemiBold', changa: 'Changa_600SemiBold' };

/** The card's colours and its typeface. */
export function ColorsAndFont() {
  const { t: app } = useTranslation();
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const ring = useRing();
  const { look, profile, onLook, offered, locked } = useStudio();
  useFonts({ Almarai_700Bold, Cairo_600SemiBold, Changa_600SemiBold, ElMessiri_600SemiBold, PlayfairDisplay_600SemiBold, ReadexPro_600SemiBold, ReemKufi_600SemiBold, Tajawal_700Bold });
  const colors = [...offered, ...CARD_COLORS, '#0E7C86', '#6D4AFF'];
  const auto = look.mode === 'auto' && !look.bg;
  const bg = look.bg ?? (look.mode === 'dark' ? '#14171C' : '#FFFFFF');
  // White and near-black are the card's own light and dark, drawn with their own greys.
  const setBg = (x: string) => onLook(x === '#FFFFFF' ? { bg: null, mode: 'light' } : x === '#14171C' ? { bg: null, mode: 'dark' } : { bg: x }, 'colors');
  return (
    <View style={{ gap: 28 }}>
      {locked.includes('colors') ? (
        <Locked />
      ) : (
        <Part title={t('look.accent')} hint={t('look.accentHint')}>
          <Colors name={t('look.accent')} value={look.accent} offered={colors} onPick={(accent) => onLook({ accent }, 'colors')} />
        </Part>
      )}
      {locked.includes('font') ? (
        <Locked />
      ) : (
        <Part title={t('designTab.font')}>
          <Swipe label={t('designTab.font')} at={CARD_FONTS.indexOf(look.font)}>
            {CARD_FONTS.map((f) => (
              <Pressable key={f} onPress={() => onLook({ font: f }, 'font')} accessibilityRole="button" accessibilityState={{ selected: look.font === f }} testID={`font-${f}`} style={[{ minHeight: 84, maxWidth: 210, justifyContent: 'center', backgroundColor: c.canvas, paddingHorizontal: 18 }, ring(look.font === f, 16)]}>
                <Text size="lg" numberOfLines={1} style={{ fontFamily: FONT[f], lineHeight: 34 }}>
                  {profile.name}
                </Text>
                <Text size="sm" tone="muted">
                  {t(`designTab.fonts.${f}.label`)}
                </Text>
              </Pressable>
            ))}
          </Swipe>
        </Part>
      )}
      {!locked.includes('colors') && (
        <Fold title={t('infoPart.more')} hint={app('editor.steps.moreColors')} testID="colors-more">
          <Part title={t('look.background')} hint={auto ? t('design.autoHint') : t('look.backgroundHint')}>
            <Colors
              name={t('look.background')}
              value={bg}
              offered={BACKGROUNDS}
              onPick={setBg}
              extra={
                <Word on={auto} onPick={() => onLook({ bg: null, mode: 'auto' }, 'colors')} testID="bg-auto">
                  {t('look.followPhone')}
                </Word>
              }
            />
          </Part>
          <Part title={t('look.accent2')} hint={t('look.accent2Hint')}>
            <Colors name={t('look.accent2')} value={look.accent2 ?? look.accent} offered={colors} onPick={(accent2) => onLook({ accent2 }, 'colors')} />
          </Part>
        </Fold>
      )}
    </View>
  );
}

/** A choice of words, one in use. */
function Words<T extends string>({ title, hint, list, value, say, onPick, id }: { title: string; hint?: string; list: readonly T[]; value: T; say: (v: T) => string; onPick: (v: T) => void; id: string }) {
  return (
    <Part title={title} hint={hint}>
      <Swipe label={title} at={list.indexOf(value)}>
        {list.map((v) => (
          <Word key={v} on={v === value} onPick={() => onPick(v)} testID={`${id}-${v}`}>
            {say(v)}
          </Word>
        ))}
      </Swipe>
    </Part>
  );
}

/** One part of how the card looks. */
export function Detail({ id }: { id: LookDetail }) {
  const { t } = useTranslation('cardEditor');
  const s = useStudio();
  const { look, coverImage, onLook, sections, uiLang } = s;
  const mainName = useMainName();
  const parts: Record<LookDetail, () => React.ReactNode> = {
      cover: () => (
        <CoverPart />
      ),
      layout: () => (
        <Looks choices={LAYOUTS.map((l) => ({ key: l, name: t(`look.layouts.${l}`), look: { ...look, layout: l, coverH: null }, coverImage }))} on={look.layout} onPick={(x) => onLook({ layout: x.look.layout, coverH: null })} />
      ),
      name: () => (
        <>
          <Part title={t('look.nameSize')}>
            <Slide name={t('look.nameSize')} low={t('look.small')} high={t('look.big')} min={NAME_SIZE.min} max={NAME_SIZE.max} value={look.nameSize ?? 30} onChange={(nameSize) => onLook({ nameSize })} />
          </Part>
          {look.layout === 'classic' && coverImage ? <Words id="panel" title={t('look.panel')} list={PANELS} value={look.panel} say={(p) => t(`look.panels.${p}`)} onPick={(panel) => onLook({ panel })} /> : null}
          <Words id="shape" title={t('look.photoShape')} list={PHOTO_SHAPES} value={look.photoShape ?? (look.layout === 'centered' ? 'circle' : 'rounded')} say={(p) => t(`look.shapes.${p}`)} onPick={(photoShape) => onLook({ photoShape })} />
        </>
      ),
      apps: () => (
        <>
          <Words id="links" title={t('look.linksShape')} list={LINK_STYLES} value={look.links} say={(l) => t(`look.links.${l}`)} onPick={(links) => onLook({ links, linksPicked: true })} />
          <SwitchRow on={look.mono} onChange={() => onLook({ mono: !look.mono })} title={t('look.mono')} hint={t('look.monoHint')} testID="look-mono" />
          {s.actions.length > 1 && (
            <Part title={t('look.order')}>
              {s.actions.map((a, i) => {
                const kind = kindOf(a);
                const name = shortName(kind, uiLang);
                const to = (j: number) => {
                  const ids = s.actions.map((x) => x.id);
                  ids.splice(j, 0, ids.splice(i, 1)[0]!);
                  s.reorderApps(ids);
                };
                return <OrderRow key={a.id} name={name} lead={<View style={{ opacity: a.isActive ? 1 : 0.35 }}><BrandTile icon={kind.icon} color={kind.color} size={38} /></View>} up={i > 0 ? () => to(i - 1) : undefined} down={i < s.actions.length - 1 ? () => to(i + 1) : undefined} />;
              })}
            </Part>
          )}
        </>
      ),
      sections: () => (
          <>
            {sections.length > 1 && (
              <Part title={t('look.sectionOrder')}>
                {sections.map((x, i) => {
                  const kind = isWorkKind(x.type) ? x.type : 'SOCIAL';
                  return <OrderRow key={x.id} name={textOf(x.content.title) || workName(kind, look.trade, uiLang)} lead={<Icon name={WORK_ICONS[kind]} size={20} />} up={i > 0 ? () => s.moveWork(i, -1) : undefined} down={i < sections.length - 1 ? () => s.moveWork(i, 1) : undefined} />;
                })}
              </Part>
            )}
            {sections.some((x) => x.type === 'PORTFOLIO') && <Words id="gallery" title={t('look.gallery')} list={GALLERY_STYLES} value={look.gallery} say={(g) => t(`look.galleries.${g}`)} onPick={(gallery) => onLook({ gallery })} />}
            {sections.some((x) => x.type === 'MENU') && <Words id="menu" title={workName('MENU', look.trade, uiLang)} list={MENU_STYLES} value={look.menu} say={(m) => t(`look.menus.${m}`)} onPick={(menu) => onLook({ menu })} />}
            <SwitchRow on={look.frame === 'boxed'} onChange={() => onLook({ frame: look.frame === 'boxed' ? 'plain' : 'boxed' })} title={t('look.boxed')} hint={t('look.boxedHint')} testID="look-boxed" />
          </>
        ),
      buttons: () => (
        <>
          <Words id="main" title={t('look.mainTitle')} hint={t('look.mainHint')} list={(Object.keys(s.mainReady) as MainAction[]).filter((m) => s.mainReady[m])} value={s.main} say={mainName} onPick={(cta) => onLook({ cta })} />
          <Words id="buttons" title={t('look.buttonShape')} list={BUTTON_STYLES} value={look.buttons} say={(b) => t(`look.buttons.${b}`)} onPick={(buttons) => onLook({ buttons })} />
          <Part title={t('look.corners')}>
            <Slide name={t('look.corners')} low={t('look.sharp')} high={t('look.round')} min={0} max={1.2} step={0.1} value={look.radius} onChange={(r) => onLook({ radius: Math.round(r * 10) / 10 })} />
          </Part>
        </>
      ),
      language: () => (
        <>
          <Words id="lang" title={t('design.cardLanguage')} list={['ar', 'en'] as const} value={s.lang} say={(l) => (l === 'ar' ? 'العربية' : 'English')} onPick={s.setLang} />
          {s.brand !== null && !s.locked.includes('logo') && <SwitchRow on={s.brand} onChange={() => s.setBrand(!s.brand)} title={t('design.brand.title')} hint={t('design.brand.hint')} />}
        </>
      ),
  };
  return <View style={{ gap: 26 }}>{parts[id]()}</View>;
}

/** A line of an order, moved one place at a time. */
function OrderRow({ name, lead, up, down }: { name: string; lead: React.ReactNode; up?: () => void; down?: () => void }) {
  const { t } = useTranslation('cardEditor');
  return (
    <Row gap={12} style={{ minHeight: 52 }}>
      {lead}
      <Text style={{ flex: 1 }} numberOfLines={1}>
        {name}
      </Text>
      <RoundButton icon="chevron-up" label={t('look.moveUp', { name })} disabled={!up} onPress={() => up?.()} />
      <RoundButton icon="chevron-down" label={t('look.moveDown', { name })} disabled={!down} onPress={() => down?.()} />
    </Row>
  );
}

/** What most owners change of the look, on one page: a design, the colour, the picture; the rest is a press further. */
export function LookStart({ onOpen }: { onOpen: (what: LookStep) => void }) {
  const { t: app } = useTranslation();
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const { look, coverImage, onLook, onDressed, offered, locked, profile, sections } = useStudio();
  // The one worn first, then the next to try.
  const worn = DESIGNS.find((d) => wears(look, coverImage, d, true));
  const list = [...(worn ? [worn] : []), ...DESIGNS.filter((d) => d !== worn)].slice(0, 3);
  const more: LookStep[] = ['brand', 'colors', 'cover', 'layout', 'name', 'apps', ...(sections.length ? (['sections'] as const) : []), 'buttons', 'language'];
  return (
    <View style={{ gap: 26 }}>
      <Part title={app('editor.steps.design')}>
        <Looks choices={list.map((d): LookChoice => ({ key: d.key, name: t(`look.designs.${d.key}`), ...dress(look, coverImage, d, true) }))} on={worn?.key ?? null} onPick={onDressed} />
        <Row gap={10}>
          <Button small kind="secondary" label={app('editor.steps.allDesigns')} onPress={() => onOpen('ready')} style={{ flex: 1 }} testID="look-ready" />
          <Button small kind="secondary" icon="shuffle" label={t('look.surprise')} onPress={() => onDressed(surprise(look, coverImage, !!profile.brand?.mark))} style={{ flex: 1 }} testID="look-surprise" />
        </Row>
      </Part>
      <Part title={app('editor.steps.colour')}>{locked.includes('colors') ? <Locked /> : <Colors name={t('look.accent')} value={look.accent} offered={[...offered, ...CARD_COLORS, '#0E7C86', '#6D4AFF']} onPick={(accent) => onLook({ accent }, 'colors')} />}</Part>
      {locked.includes('cover') ? null : <CoverPhotos none />}
      <Part title={app('editor.steps.moreLook')}>
        <View style={{ borderRadius: 22, borderWidth: 1, borderColor: c.line, overflow: 'hidden' }}>
          {more.map((k, i) => (
            <MoreRow key={k} first={!i} icon={LOOK_ICONS[k]} title={app(`editor.steps.looks.${k}`)} onPress={() => onOpen(k)} testID={`look-${k}`} />
          ))}
        </View>
      </Part>
    </View>
  );
}

/** The owner's picture over the card, or one of ours. */
function CoverPhotos({ none = false }: { /** With none at all as a choice too. */ none?: boolean }) {
  const { t: app } = useTranslation();
  const { t } = useTranslation('cardEditor');
  const c = useColors();
  const ring = useRing();
  const { coverImage, ownCover, onCover } = useStudio();
  const photo = usePhoto(t('profile.coverLabel'), [4, 3], (url) => onCover(url, true));
  const mine = [coverImage, ownCover].find((url) => url && !readyCoverOf(url)) ?? '';
  const tile = { width: 72, height: 72, backgroundColor: c.canvas } as const;
  const picture = (key: string, uri: string, on: boolean, label: string, pick: () => void) => (
    <Pressable key={key} onPress={pick} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} testID={`cover-${key}`} style={[tile, ring(on, 16)]}>
      <Image source={{ uri }} style={{ width: 72, height: 72, borderRadius: 16 }} />
    </Pressable>
  );
  const at = readyCoverOf(coverImage);
  return (
    <Part title={t('look.coverPhoto')}>
      <Swipe label={t('look.coverPhoto')} at={at ? READY_COVERS.indexOf(at) + (mine ? 2 : 1) + (none ? 1 : 0) : undefined}>
        <Pressable onPress={photo.library} accessibilityRole="button" accessibilityLabel={t('coverPart.upload')} testID="cover-upload" style={[tile, { borderRadius: 16, alignItems: 'center', justifyContent: 'center' }]}>
          {photo.busy ? <ActivityIndicator color={c.muted} /> : <Icon name="camera" size={23} />}
        </Pressable>
        {none && (
          <Pressable onPress={() => onCover('')} accessibilityRole="button" accessibilityState={{ selected: !coverImage }} testID="cover-none" style={[tile, ring(!coverImage, 16), { alignItems: 'center', justifyContent: 'center' }]}>
            <Text size="sm">{app('editor.steps.none')}</Text>
          </Pressable>
        )}
        {mine ? picture('mine', mine, coverImage === mine, t('coverPart.mine'), () => onCover(mine, true)) : null}
        {READY_COVERS.map((k) => picture(k, `${WEB_BASE}${readyCoverThumb(k)}`, at === k, t(`coverPart.ready.${k}`), () => onCover(readyCoverUrl(k))))}
      </Swipe>
      {photo.problem ? <Notice tone="danger">{photo.problem}</Notice> : null}
    </Part>
  );
}

function CoverPart() {
  const { t: app } = useTranslation();
  const { t } = useTranslation('cardEditor');
  const { look, coverImage, onLook, onCover, locked, profile } = useStudio();
  if (locked.includes('cover')) return <Locked />;
  const patterns = COVER_STYLES.filter((x) => x !== 'logo' || profile.brand?.mark);
  return (
    <>
      <CoverPhotos />
      <Part title={t('look.orColour')}>
        <Looks
          height={78}
          // Shown as the cover would draw them: the card itself, cut to its cover.
          choices={patterns.map((x) => ({ key: x, name: t(`design.covers.${x}`), look: { ...look, layout: 'centered', coverH: 340, logoTag: false, cover: x }, coverImage: '' }))}
          on={coverImage ? null : look.cover}
          onPick={(x) => {
            onLook({ cover: x.look.cover });
            if (coverImage) onCover('');
          }}
        />
      </Part>
      {look.layout !== 'minimal' || coverImage ? (
        <Fold title={t('infoPart.more')} hint={app('editor.steps.moreCover')} testID="cover-more">
          {look.layout !== 'minimal' && (
            <Part title={t('look.coverHeight')}>
              <Slide name={t('look.coverHeight')} low={t('look.short')} high={t('look.tall')} min={COVER_H.min} max={COVER_H.max} step={10} value={look.coverH ?? OWN_HEIGHT[look.layout]} onChange={(coverH) => onLook({ coverH })} />
            </Part>
          )}
          {coverImage ? (
            <>
              <Part title={t('look.coverDim')}>
                <Slide name={t('look.coverDim')} low={t('look.lightest')} high={t('look.darkest')} min={0} max={70} step={5} value={look.coverDim} onChange={(coverDim) => onLook({ coverDim })} />
              </Part>
              <Part title={t('look.coverPos')}>
                <Slide name={t('look.coverPos')} low={t('look.top')} high={t('look.foot')} min={0} max={100} step={5} value={look.coverPos} onChange={(coverPos) => onLook({ coverPos })} />
              </Part>
            </>
          ) : null}
        </Fold>
      ) : null}
    </>
  );
}
