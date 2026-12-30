import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Linking, Platform } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ChipStage, ChipSteps } from '@/components/ChipStage';
import { Button } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { asOwner, cardUrl } from '@/lib/cards';
import { linkChip, resolveTag, sameUrl, tapUrl, type LinkResult, type Resolution } from '@/lib/chips';
import { buzz } from '@/lib/haptic';
import { cancelNfc, ChipError, nfcOn, nfcSupported, openNfcSettings, withChip } from '@/lib/nfc';

type State =
  | { at: 'rest' }
  | { at: 'hold'; again?: boolean }
  | { at: 'work'; step: 0 | 1 | 2 }
  | { at: 'other'; uid: string; result: LinkResult }
  | { at: 'done'; result: LinkResult }
  | { at: 'opens'; result: Resolution | null; url: string | null }
  | { at: 'failed'; title: string; body: string };

/**
 * Links a physical card to a digital one, saying every step out loud, or
 * reads which card a chip opens. Linked before it is written: a chip that is
 * refused keeps whatever it carries.
 */
export function ChipFlow({ card, children }: { /** The card to link; none to read which card a chip opens. */ card?: string; /** Stands over it while nothing is going on. */ children?: ReactNode }) {
  const cardId = card ?? '';
  const { t } = useTranslation();
  const [supported, setSupported] = useState<boolean | null>(null);
  const [on, setOn] = useState(true);
  const [state, setState] = useState<State>({ at: 'rest' });
  const [publishing, setPublishing] = useState(false);
  const linking = !!card;
  // An answer that comes after the screen moved on is dropped.
  const run = useRef(0);

  useEffect(() => {
    void nfcSupported().then(setSupported);
    void nfcOn().then(setOn);
    return () => {
      run.current += 1;
      void cancelNfc();
    };
  }, []);

  const fail = (e: unknown, mine: number) => {
    if (mine !== run.current) return;
    if (e instanceof ChipError && e.problem === 'cancelled') return setState({ at: 'rest' });
    buzz('bad');
    if (e instanceof ChipError) return setState({ at: 'failed', title: t(`chip.problems.${e.problem}.title`), body: t(`chip.problems.${e.problem}.body`) });
    setState({ at: 'failed', title: t('chip.refused'), body: e instanceof ApiError ? e.message : t('chip.problems.read.body') });
  };

  async function link(replace = false) {
    const mine = ++run.current;
    setOn(await nfcOn());
    if (!(await nfcOn())) return;
    setState({ at: 'hold', again: replace });
    try {
      const result = await withChip(t(Platform.OS === 'ios' ? 'chip.holdIphone' : 'chip.holdAndroid'), async (chip, write, say) => {
        buzz('read');
        setState({ at: 'work', step: 0 });
        say(t('chip.steps.link'));
        setState({ at: 'work', step: 1 });
        const linked = await linkChip(chip.uid, cardId, replace);
        if (linked.state === 'other') return { uid: chip.uid, linked };
        setState({ at: 'work', step: 2 });
        say(t('chip.steps.write'));
        // One that already holds its address (or is locked with it) is not written again.
        if (!sameUrl(chip.url, tapUrl(chip.uid))) await write(tapUrl(chip.uid));
        return { uid: chip.uid, linked };
      }, t('chip.doneTitle'));
      if (mine !== run.current) return;
      buzz(result.linked.state === 'other' ? 'bad' : 'done');
      setState(result.linked.state === 'other' ? { at: 'other', uid: result.uid, result: result.linked } : { at: 'done', result: result.linked });
    } catch (e) {
      fail(e, mine);
    }
  }

  async function read() {
    const mine = ++run.current;
    setOn(await nfcOn());
    if (!(await nfcOn())) return;
    setState({ at: 'hold' });
    try {
      const found = await withChip(t(Platform.OS === 'ios' ? 'chip.holdIphone' : 'chip.holdAndroid'), async (chip) => {
        buzz('read');
        return { url: chip.url, result: await resolveTag(chip.uid).catch(() => null) };
      });
      if (mine !== run.current) return;
      buzz('done');
      setState({ at: 'opens', ...found });
    } catch (e) {
      fail(e, mine);
    }
  }

  async function publish(result: LinkResult) {
    setPublishing(true);
    try {
      await api(`/cards/${result.card.id}`, { method: 'PATCH', json: { isPublished: true } });
      setState({ at: 'done', result: { ...result, card: { ...result.card, isPublished: true } } });
    } catch (e) {
      setState({ at: 'failed', title: t('chip.refused'), body: (e as Error).message });
    } finally {
      setPublishing(false);
    }
  }

  const stop = () => {
    run.current += 1;
    void cancelNfc();
    setState({ at: 'rest' });
  };
  const start = () => void (linking ? link() : read());
  const nameOf = (x: { name: string; slug: string }) => x.name || `/c/${x.slug}`;

  if (supported === null) return null;

  function stage() {
    if (!supported) return <ChipStage mood="bad" title={t('chip.unsupported')} body={t('chip.unsupportedBody')} />;
    if (!on)
      return (
        <ChipStage mood="bad" title={t('chip.offTitle')} body={t('chip.offBody')}>
          <Button label={t('chip.openSettings')} kind="white" onPress={() => void openNfcSettings()} />
          <Button label={t('chip.retry')} kind="glass" onPress={start} />
        </ChipStage>
      );
    switch (state.at) {
      case 'hold':
        return (
          <ChipStage mood="wait" title={t(Platform.OS === 'ios' ? 'chip.holdIphone' : 'chip.holdAndroid')} body={t(state.again ? 'chip.holdAgain' : Platform.OS === 'ios' ? 'chip.whereIphone' : 'chip.whereAndroid')}>
            <Button label={t('chip.stop')} kind="glass" onPress={stop} />
          </ChipStage>
        );
      case 'work':
        return (
          <ChipStage mood="busy" title={t(state.step === 0 ? 'chip.readDone' : state.step === 1 ? 'chip.linkingNow' : 'chip.writingNow')} body={t('chip.keep')}>
            <ChipSteps steps={[t('chip.steps.read'), t('chip.steps.link'), t('chip.steps.write')]} at={state.step} />
          </ChipStage>
        );
      case 'other':
        return (
          <ChipStage mood="rest" title={t('chip.otherTitle', { name: nameOf(state.result.other!) })} body={t('chip.otherBody', { name: nameOf(state.result.card) })}>
            <Button label={t('chip.change')} kind="white" onPress={() => void link(true)} testID="chip-change" />
            <Button label={t('chip.keepIt')} kind="glass" onPress={() => setState({ at: 'rest' })} />
          </ChipStage>
        );
      case 'done': {
        const { card, state: how } = state.result;
        if (!card.isPublished)
          return (
            <ChipStage mood="bad" title={t('chip.draftTitle')} body={t('chip.draftBody')}>
              <Button label={t('chip.publish')} kind="white" onPress={() => void publish(state.result)} busy={publishing} />
            </ChipStage>
          );
        return (
          <ChipStage mood="good" title={t(how === 'already' ? 'chip.alreadyTitle' : 'chip.doneTitle')} body={t('chip.doneBody', { name: nameOf(card) })}>
            <Button label={t('chip.finish')} kind="white" onPress={() => router.back()} testID="chip-finish" />
            <Button label={t('chip.see')} kind="glass" icon="external-link" onPress={() => void Linking.openURL(asOwner(cardUrl(card.slug)))} />
            <Button label={t('chip.another')} kind="glass" onPress={() => void link()} />
          </ChipStage>
        );
      }
      case 'opens': {
        const slug = state.result?.cardSlug;
        return (
          <ChipStage mood={slug ? 'good' : 'rest'} title={slug ? t('chip.opens', { card: `/c/${slug}` }) : t(state.result?.state === 'new' || state.result?.state === 'unassigned' ? 'chip.free' : state.url ? 'chip.foreignTitle' : 'chip.blank')} body={!slug && !state.result && state.url ? t('chip.foreign', { url: state.url }) : undefined}>
            {slug ? <Button label={t('chip.openIt')} kind="white" icon="external-link" onPress={() => void Linking.openURL(asOwner(state.result!.redirectUrl))} /> : null}
            <Button label={t('chip.readNow')} kind="glass" onPress={() => void read()} />
          </ChipStage>
        );
      }
      case 'failed':
        return (
          <ChipStage mood="bad" title={state.title} body={state.body}>
            <Button label={t('chip.retry')} kind="white" onPress={start} testID="chip-retry" />
          </ChipStage>
        );
      default:
        return (
          <ChipStage mood="rest" title={t(linking ? 'chip.programTitle' : 'chip.readTitle')} body={t(linking ? 'chip.programBody' : 'chip.readBody')}>
            <Button label={t('chip.start')} kind="white" onPress={start} testID="chip-go" />
          </ChipStage>
        );
    }
  }

  return (
    <>
      {state.at === 'rest' || state.at === 'failed' ? children : null}
      {stage()}
    </>
  );
}
