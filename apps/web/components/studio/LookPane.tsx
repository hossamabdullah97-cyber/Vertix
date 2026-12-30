'use client';

import { useTranslation } from 'react-i18next';
import { useMemo, useState } from 'react';
import { Icon } from '@/components/Icon';
import { ImageUpload } from '@/components/ImageUpload';
import { CARD_COLORS, READY_COVERS, readyCoverOf, readyCoverThumb, readyCoverUrl } from '@/lib/covers';
import { kindOf, shortName } from '@/lib/link-kinds';
import { useLocale } from '@/components/i18n/LanguageProvider';
import type { CardAction, Section } from '@/lib/client';
import { isWorkKind, textOf, workName } from '@/lib/work';
import { WORK_ICONS } from './WorkPane';
import {
  BUTTON_STYLES,
  CARD_FONTS,
  COVER_H,
  COVER_STYLES,
  DESIGNS,
  DESIGN_FIELDS,
  GALLERY_STYLES,
  MENU_STYLES,
  dress,
  LAYOUTS,
  LINK_STYLES,
  NAME_SIZE,
  PANELS,
  PHOTO_SHAPES,
  wears,
  type DesignField,
  type Look,
  type MainAction,
  surprise,
  type OwnPart,
} from '@/lib/look';
import { FONT_STACKS, type ProfileData } from '@/lib/profile';
import type { TeamLock } from '@vertex/shared';
import { AppTile } from './AppsPane';
import { SortableApps } from './SortableApps';
import { LookChoice } from './LookThumb';
import { Colors, Part, RING, Slide, Swipe, Switch, Word } from './lookParts';
import { Heading, ListRow, Rows } from './steps';

const LOOK_DETAILS = ['cover', 'layout', 'name', 'apps', 'sections', 'buttons', 'language'] as const;
type LookDetail = (typeof LOOK_DETAILS)[number];
/** The look's parts, each on a page of its own. */
export type LookStep = 'ready' | 'brand' | 'colors' | LookDetail;
const LOOK_ICONS: Record<LookStep, string> = { ready: 'grid', brand: 'award', colors: 'palette', cover: 'image', layout: 'layout', name: 'user', apps: 'grid', sections: 'list', buttons: 'button', language: 'globe' };

const BACKGROUNDS = ['#FFFFFF', '#FAF6EF', '#F1F4F9', '#14171C', '#0C1B33', '#201018'] as const;
/** The height each layout gives its cover when the owner has not set one. */
const OWN_HEIGHT: Record<Look['layout'], number> = { classic: 400, centered: 164, spotlight: 380, banner: 300, split: 240, minimal: COVER_H.min };

export interface LookPaneProps {
  /** The card as it is being edited. */
  profile: ProfileData;
  look: Look;
  coverImage: string;
  /** The owner's own last upload, offered beside the ready photos. */
  ownCover: string;
  /** A change, and which of the owner's choices it is, if it is one. */
  onLook: (patch: Partial<Look>, own?: OwnPart) => void;
  onCover: (url: string, own?: boolean) => void;
  onDressed: (look: Look, coverImage: string) => void;
  actions: CardAction[];
  onReorder: (ids: string[]) => void;
  /** Which first buttons have something to open. */
  mainReady: Record<MainAction, boolean>;
  /** What the first button says, whichever it is. */
  mainName: (m: MainAction) => string;
  /** The button that stands first now. */
  main: MainAction;
  /** The card's sections, in order. */
  sections: Section[];
  onMoveSection: (index: number, dir: -1 | 1) => void;
  /** Colours found in the owner's pictures and logo. */
  offered: string[];
  /** The parts the company keeps to itself, which cannot be changed here. */
  locked: TeamLock[];
  lang: 'en' | 'ar';
  onLang: (lang: 'en' | 'ar') => void;
  /** Whether the workspace's name and logo show; null where there is no company behind the card. */
  brand: boolean | null;
  onBrand: () => void;
}

function Locked() {
  const { t } = useTranslation('cardEditor');
  return (
    <p className="flex items-center gap-2.5 rounded-[15px] bg-elevated px-4 py-3.5 text-sm text-muted" data-testid="look-locked">
      <Icon name="lock" size={16} className="shrink-0" />
      {t('look.locked')}
    </p>
  );
}

/** What most owners change of the look, on one page: a design, the colour, the picture; the rest is a press further. */
export function LookStart({ onOpen, ...props }: LookPaneProps & { onOpen: (what: LookStep) => void }) {
  const { t } = useTranslation('cardEditor');
  const { look, coverImage, onLook, onDressed, offered, locked, profile, sections } = props;
  // The one worn first, then the next to try; it keeps its place while the others are tried.
  const [list] = useState(() => {
    const worn = DESIGNS.find((d) => wears(look, coverImage, d, true));
    return [...(worn ? [worn] : []), ...DESIGNS.filter((d) => d !== worn)].slice(0, 3);
  });
  const more: LookStep[] = ['brand', 'colors', 'cover', 'layout', 'name', 'apps', ...(sections.length ? (['sections'] as const) : []), 'buttons', 'language'];
  return (
    <div className="space-y-8">
      <Part title={t('steps.design')}>
        <Grid>
          {list.map((d) => {
            const to = dress(look, coverImage, d, true);
            return <LookChoice key={d.key} testId={`design-${d.key}`} name={t(`look.designs.${d.key as 'villa'}`)} on={wears(look, coverImage, d, true)} profile={profile} look={to.look} coverImage={to.coverImage} onPick={() => onDressed(to.look, to.coverImage)} />;
          })}
        </Grid>
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button type="button" onClick={() => onOpen('ready')} className="v-btn v-btn-ghost !h-11" data-testid="look-ready">
            {t('steps.allDesigns')}
          </button>
          <button
            type="button"
            onClick={() => {
              const to = surprise(look, coverImage, !!profile.brand?.mark);
              onDressed(to.look, to.coverImage);
            }}
            className="v-btn v-btn-ghost !h-11"
            data-testid="look-surprise"
          >
            <Icon name="shuffle" size={16} /> {t('look.surprise')}
          </button>
        </div>
      </Part>
      <Part title={t('steps.colour')}>{locked.includes('colors') ? <Locked /> : <Colors name={t('look.accent')} value={look.accent} offered={[...offered, ...CARD_COLORS, '#0E7C86', '#6D4AFF']} onPick={(c) => onLook({ accent: c }, 'colors')} />}</Part>
      {!locked.includes('cover') && <CoverPhotos {...props} none />}
      <div>
        <Heading title={t('steps.moreLook')} />
        <Rows>
          {more.map((k) => (
            <ListRow
              key={k}
              testId={`look-${k}`}
              onOpen={() => onOpen(k)}
              lead={
                <span className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-elevated text-ink">
                  <Icon name={LOOK_ICONS[k]} size={18} />
                </span>
              }
              title={t(`steps.looks.${k}`)}
            />
          ))}
        </Rows>
      </div>
    </div>
  );
}

/** Ready designs, each drawn with the owner's own card. */
export function ReadyDesigns({ profile, look, coverImage, onDressed, locked }: LookPaneProps) {
  const { t } = useTranslation('cardEditor');
  const [field, setField] = useState<DesignField | null>(null);
  // The switch is about this visit: their choices are kept until they say otherwise.
  const [keep, setKeep] = useState(true);
  const mine = look.own.length > 0;
  const tile = (d: (typeof DESIGNS)[number]) => {
    const to = dress(look, coverImage, d, keep);
    return <LookChoice key={d.key} testId={`design-${d.key}`} name={t(`look.designs.${d.key as 'villa'}`)} on={wears(look, coverImage, d, keep)} profile={profile} look={to.look} coverImage={to.coverImage} onPick={() => onDressed(to.look, to.coverImage)} />;
  };
  const first = DESIGNS.filter((d) => !field || d.field === field);
  const rest = field ? DESIGNS.filter((d) => d.field !== field) : [];
  return (
    <div className="space-y-6">
      {mine && (
        <Switch
          on={keep}
          onChange={() => setKeep(!keep)}
          title={t('look.keep.title', { what: look.own.map((k) => t(`look.keep.${k}`)).join(t('look.keep.and')) })}
          hint={t('look.keep.hint')}
          testId="look-keep"
        />
      )}
      {locked.includes('colors') && <Locked />}
      <Swipe label={t('look.field')}>
        <Word on={!field} onPick={() => setField(null)}>
          {t('look.fields.all')}
        </Word>
        {DESIGN_FIELDS.map((f) => (
          <Word key={f} on={field === f} onPick={() => setField(f)} testId={`field-${f}`}>
            {t(`look.fields.${f}`)}
          </Word>
        ))}
      </Swipe>
      <Part title={t('look.allYours')}>
        <Grid>{first.map(tile)}</Grid>
      </Part>
      {rest.length > 0 && (
        <Part title={t('look.others')}>
          <Grid>{rest.map(tile)}</Grid>
        </Part>
      )}
    </div>
  );
}

export function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-3 justify-items-center gap-x-3 gap-y-5">{children}</div>;
}

/** The card's colours and its typeface. */
export function ColorsAndFont({ profile, look, onLook, offered, locked }: LookPaneProps) {
  const { t } = useTranslation('cardEditor');
  const colors = [...offered, ...CARD_COLORS, '#0E7C86', '#6D4AFF'];
  const bg = look.bg ?? (look.mode === 'dark' ? '#14171C' : look.mode === 'auto' ? '' : '#FFFFFF');
  // White and near-black are the card's own light and dark, drawn with their own greys.
  const setBg = (c: string) => onLook(c === '#FFFFFF' ? { bg: null, mode: 'light' } : c === '#14171C' ? { bg: null, mode: 'dark' } : { bg: c }, 'colors');
  return (
    <div className="space-y-7">
      {locked.includes('colors') ? (
        <Locked />
      ) : (
        <Part title={t('look.accent')} hint={t('look.accentHint')}>
          <Colors name={t('look.accent')} value={look.accent} offered={colors} onPick={(c) => onLook({ accent: c }, 'colors')} />
        </Part>
      )}
      {locked.includes('font') ? (
        <Locked />
      ) : (
        <Part title={t('designTab.font')}>
          <Swipe label={t('designTab.font')}>
            {CARD_FONTS.map((f) => (
              <button key={f} type="button" onClick={() => onLook({ font: f }, 'font')} aria-pressed={look.font === f} data-testid={`font-${f}`} className={`min-h-[76px] max-w-[200px] rounded-[16px] bg-elevated px-[18px] py-2 text-ink transition-shadow ${look.font === f ? RING : 'hover:bg-line'}`}>
                <span className="block truncate text-xl font-semibold leading-snug" style={{ fontFamily: FONT_STACKS[f] }}>
                  {profile.name}
                </span>
                <span className="block text-sm text-muted">{t(`designTab.fonts.${f}.label`)}</span>
              </button>
            ))}
          </Swipe>
        </Part>
      )}
      {!locked.includes('colors') && (
        <>
          <Part title={t('look.background')} hint={look.mode === 'auto' && !look.bg ? t('design.autoHint') : t('look.backgroundHint')}>
            <Colors
              name={t('look.background')}
              value={bg || '#FFFFFF'}
              offered={BACKGROUNDS}
              onPick={setBg}
              extra={
                <Word on={look.mode === 'auto' && !look.bg} onPick={() => onLook({ bg: null, mode: 'auto' }, 'colors')} testId="bg-auto">
                  {t('look.followPhone')}
                </Word>
              }
            />
          </Part>
          <Part title={t('look.accent2')} hint={t('look.accent2Hint')}>
            <Colors name={t('look.accent2')} value={look.accent2 ?? look.accent} offered={colors} onPick={(c) => onLook({ accent2: c }, 'colors')} />
          </Part>
        </>
      )}
    </div>
  );
}

/** One part of the look, all of it. */
export function Detail({ what, ...props }: LookPaneProps & { what: LookDetail }) {
  const { t } = useTranslation('cardEditor');
  const { look, coverImage, profile, onLook, mainReady, actions } = props;
  const { locale } = useLocale();
  const layoutOn = look.layout;
  const { main, mainName, sections } = props;
  const uiLang = locale === 'ar' ? 'ar' : 'en';
  const parts: Record<LookDetail, () => React.ReactNode> = {
      cover: () => (
        <CoverPart {...props} />
      ),
      layout: () => (
        <Grid>
          {LAYOUTS.map((l) => (
            <LookChoice key={l} testId={`layout-${l}`} name={t(`look.layouts.${l}`)} on={l === layoutOn} profile={profile} look={{ ...look, layout: l, coverH: null }} coverImage={coverImage} onPick={() => onLook({ layout: l, coverH: null })} />
          ))}
        </Grid>
      ),
      name: () => (
        <>
          <Part title={t('look.nameSize')}>
            <Slide name={t('look.nameSize')} low={t('look.small')} high={t('look.big')} min={NAME_SIZE.min} max={NAME_SIZE.max} value={look.nameSize ?? 30} onChange={(v) => onLook({ nameSize: v })} />
          </Part>
          {layoutOn === 'classic' && coverImage && (
            <Part title={t('look.panel')}>
              <Swipe label={t('look.panel')}>
                {PANELS.map((p) => (
                  <Word key={p} on={look.panel === p} onPick={() => onLook({ panel: p })} testId={`panel-${p}`}>
                    {t(`look.panels.${p}`)}
                  </Word>
                ))}
              </Swipe>
            </Part>
          )}
          <Part title={t('look.photoShape')}>
            <Swipe label={t('look.photoShape')}>
              {PHOTO_SHAPES.map((p) => (
                <Word key={p} on={(look.photoShape ?? (layoutOn === 'centered' ? 'circle' : 'rounded')) === p} onPick={() => onLook({ photoShape: p })} testId={`shape-${p}`}>
                  {t(`look.shapes.${p}`)}
                </Word>
              ))}
            </Swipe>
          </Part>
        </>
      ),
      apps: () => (
        <>
          <Part title={t('look.linksShape')}>
            <Swipe label={t('look.linksShape')}>
              {LINK_STYLES.map((s) => (
                <Word key={s} on={look.links === s} onPick={() => onLook({ links: s, linksPicked: true })} testId={`links-${s}`}>
                  {t(`look.links.${s}`)}
                </Word>
              ))}
            </Swipe>
          </Part>
          <Switch on={look.mono} onChange={() => onLook({ mono: !look.mono })} title={t('look.mono')} hint={t('look.monoHint')} testId="look-mono" />
          {actions.length > 1 && (
            <Part title={t('look.order')} hint={t('look.orderHint')}>
              <SortableApps testId="apps-on-card" items={actions} onReorder={props.onReorder}>
                {(a) => <AppTile kind={kindOf(a)} label={shortName(kindOf(a), locale)} state={a.isActive ? undefined : 'hidden'} onClick={() => {}} />}
              </SortableApps>
            </Part>
          )}
        </>
      ),
      sections: () => (
          <>
            {sections.length > 1 && (
              <Part title={t('look.sectionOrder')}>
                <ul data-testid="section-order">
                  {sections.map((s, i) => {
                    const kind = isWorkKind(s.type) ? s.type : 'SOCIAL';
                    const name = textOf(s.content.title) || workName(kind, look.trade, uiLang);
                    return (
                      <li key={s.id} className="flex min-h-[58px] items-center gap-3 border-b border-line last:border-b-0">
                        <Icon name={WORK_ICONS[kind]} size={19} className="shrink-0 text-muted" />
                        <span className="min-w-0 flex-1 truncate text-md text-ink">{name}</span>
                        {([-1, 1] as const).map((dir) => (
                          <button
                            key={dir}
                            type="button"
                            disabled={dir < 0 ? i === 0 : i === sections.length - 1}
                            onClick={() => props.onMoveSection(i, dir)}
                            aria-label={t(dir < 0 ? 'look.moveUp' : 'look.moveDown', { name })}
                            className="flex h-11 w-11 items-center justify-center rounded-[13px] bg-elevated text-ink hover:bg-line disabled:opacity-35"
                          >
                            <Icon name="chevron-down" size={17} className={dir < 0 ? 'rotate-180' : undefined} />
                          </button>
                        ))}
                      </li>
                    );
                  })}
                </ul>
              </Part>
            )}
            {sections.some((s) => s.type === 'PORTFOLIO') && (
              <Part title={t('look.gallery')}>
                <Swipe label={t('look.gallery')}>
                  {GALLERY_STYLES.map((g) => (
                    <Word key={g} on={look.gallery === g} onPick={() => onLook({ gallery: g })} testId={`gallery-${g}`}>
                      {t(`look.galleries.${g}`)}
                    </Word>
                  ))}
                </Swipe>
              </Part>
            )}
            {sections.some((s) => s.type === 'MENU') && (
              <Part title={t('look.menuShape', { name: workName('MENU', look.trade, uiLang) })}>
                <Swipe label={t('look.menuShape', { name: workName('MENU', look.trade, uiLang) })}>
                  {MENU_STYLES.map((m) => (
                    <Word key={m} on={look.menu === m} onPick={() => onLook({ menu: m })} testId={`menu-${m}`}>
                      {t(`look.menus.${m}`)}
                    </Word>
                  ))}
                </Swipe>
              </Part>
            )}
            <Switch on={look.frame === 'boxed'} onChange={() => onLook({ frame: look.frame === 'boxed' ? 'plain' : 'boxed' })} title={t('look.boxed')} hint={t('look.boxedHint')} testId="look-boxed" />
          </>
      ),
      buttons: () => (
        <>
          <Part title={t('look.mainTitle')} hint={t('look.mainHint')}>
            <Swipe label={t('look.mainTitle')}>
              {(Object.keys(mainReady) as MainAction[])
                .filter((m) => mainReady[m])
                .map((m) => (
                  <Word key={m} on={main === m} onPick={() => onLook({ cta: m })} testId={`main-${m}`}>
                    {mainName(m)}
                  </Word>
                ))}
            </Swipe>
          </Part>
          <Part title={t('look.buttonShape')}>
            <Swipe label={t('look.buttonShape')}>
              {BUTTON_STYLES.map((b) => (
                <Word key={b} on={look.buttons === b} onPick={() => onLook({ buttons: b })} testId={`buttons-${b}`}>
                  {t(`look.buttons.${b}`)}
                </Word>
              ))}
            </Swipe>
          </Part>
          <Part title={t('look.corners')}>
            <Slide name={t('look.corners')} low={t('look.sharp')} high={t('look.round')} min={0} max={1.2} step={0.1} value={look.radius} onChange={(v) => onLook({ radius: v })} />
          </Part>
        </>
      ),
      language: () => (
        <>
          <Part title={t('design.cardLanguage')}>
            <Swipe label={t('design.cardLanguage')}>
              {(['ar', 'en'] as const).map((l) => (
                <Word key={l} on={props.lang === l} onPick={() => props.onLang(l)}>
                  {l === 'ar' ? 'العربية' : 'English'}
                </Word>
              ))}
            </Swipe>
          </Part>
          {props.brand !== null && !props.locked.includes('logo') && <Switch on={props.brand} onChange={props.onBrand} title={t('design.brand.title')} hint={t('design.brand.hint')} />}
        </>
      ),
  };
  return <div className="space-y-7">{parts[what]()}</div>;
}

/** The owner's picture over the card, or one of ours. */
function CoverPhotos({ coverImage, ownCover, onCover, none = false }: LookPaneProps & { /** With none at all as a choice too. */ none?: boolean }) {
  const { t } = useTranslation('cardEditor');
  const mine = [coverImage, ownCover].find((url) => url && !readyCoverOf(url)) ?? '';
  const tile = 'h-[72px] w-[72px] rounded-[16px] bg-elevated bg-cover bg-center transition-shadow';
  return (
    <Part title={t(none ? 'profile.coverLabel' : 'look.coverPhoto')}>
      <Swipe label={t('look.coverPhoto')}>
        <ImageUpload
          label={t('profile.coverLabel')}
          shape="wide"
          crop
          value={coverImage}
          onChange={(url) => onCover(url, true)}
          trigger={({ open, busy }) => (
            <button type="button" onClick={open} aria-label={t('coverPart.upload')} data-testid="cover-upload" className={`${tile} flex items-center justify-center text-ink hover:bg-line`}>
              <Icon name={busy ? 'loader' : 'camera'} size={22} className={busy ? 'animate-spin' : undefined} />
            </button>
          )}
        />
        {none && (
          <button type="button" onClick={() => onCover('')} aria-pressed={!coverImage} data-testid="cover-none" className={`${tile} text-sm text-ink ${coverImage ? 'hover:bg-line' : RING}`}>
            {t('steps.none')}
          </button>
        )}
        {mine && <button type="button" onClick={() => onCover(mine, true)} aria-pressed={coverImage === mine} aria-label={t('coverPart.mine')} className={`${tile} ${coverImage === mine ? RING : ''}`} style={{ backgroundImage: `url(${JSON.stringify(mine)})` }} />}
        {READY_COVERS.map((k) => (
          <button key={k} type="button" onClick={() => onCover(readyCoverUrl(k))} aria-pressed={readyCoverOf(coverImage) === k} aria-label={t(`coverPart.ready.${k}`)} data-testid={`cover-${k}`} className={`${tile} ${readyCoverOf(coverImage) === k ? RING : ''}`} style={{ backgroundImage: `url(${readyCoverThumb(k)})` }} />
        ))}
      </Swipe>
    </Part>
  );
}

function CoverPart(props: LookPaneProps) {
  const { t } = useTranslation('cardEditor');
  const { look, coverImage, onLook, onCover, locked, profile } = props;
  const patterns = COVER_STYLES.filter((c) => c !== 'logo' || profile.brand?.mark);
  // Patterns are shown as the cover would draw them: the card itself, cut to its cover.
  const plain = useMemo(() => ({ ...look, layout: 'centered' as const, coverH: 340, logoTag: false }), [look]);
  if (locked.includes('cover')) return <Locked />;
  return (
    <>
      <CoverPhotos {...props} />
      <Part title={t('look.orColour')}>
        <Grid>
          {patterns.map((c) => (
            <LookChoice
              key={c}
              testId={`pattern-${c}`}
              name={t(`design.covers.${c}`)}
              on={!coverImage && look.cover === c}
              profile={profile}
              look={{ ...plain, cover: c }}
              coverImage=""
              height={78}
              onPick={() => {
                onLook({ cover: c });
                if (coverImage) onCover('');
              }}
            />
          ))}
        </Grid>
      </Part>
      {look.layout !== 'minimal' && (
        <Part title={t('look.coverHeight')}>
          <Slide name={t('look.coverHeight')} low={t('look.short')} high={t('look.tall')} min={COVER_H.min} max={COVER_H.max} step={10} value={look.coverH ?? OWN_HEIGHT[look.layout]} onChange={(v) => onLook({ coverH: v })} />
        </Part>
      )}
      {coverImage && (
        <>
          <Part title={t('look.coverDim')}>
            <Slide name={t('look.coverDim')} low={t('look.lightest')} high={t('look.darkest')} min={0} max={70} step={5} value={look.coverDim} onChange={(v) => onLook({ coverDim: v })} />
          </Part>
          <Part title={t('look.coverPos')}>
            <Slide name={t('look.coverPos')} low={t('look.top')} high={t('look.foot')} min={0} max={100} step={5} value={look.coverPos} onChange={(v) => onLook({ coverPos: v })} />
          </Part>
        </>
      )}
    </>
  );
}
