import { describe, expect, it } from 'vitest';
import { lookOf } from './look';
import { embedOf } from './profile';
import { fitWithin } from './shrink';
import { amountOf, daysOf, isOver, itemsOf, openAt, parseMenu, safeHref, sayTime, shownItems, TRADES, TRADE_WORK, WORK_KINDS, withItems, workName, workOrder } from './work';

describe('a menu pasted at once', () => {
  it('reads a name and a price from each line, and headings from the rest', () => {
    const text = 'مشروبات:\nشاي ٢٥\n• كابتشينو - 75 ج\n7 أب 30 جنيه\nكولا 1 لتر\t35\nبرجر لحم ........ 185 EGP\n\nحلو\n1. براوني 120.5\n120 ج كنافة\nLatte: 80 LE';
    expect(parseMenu(text).map((x) => [x.group, x.name, x.price])).toEqual([
      ['مشروبات', 'شاي', '25'],
      ['مشروبات', 'كابتشينو', '75'],
      ['مشروبات', '7 أب', '30'],
      ['مشروبات', 'كولا 1 لتر', '35'],
      ['مشروبات', 'برجر لحم', '185'],
      ['حلو', 'براوني', '120.5'],
      ['حلو', 'كنافة', '120'],
      ['حلو', 'Latte', '80'],
    ]);
  });
  it('makes nothing of nothing, and keeps a small number for what it counts', () => {
    expect(parseMenu(' \n\n')).toEqual([]);
    expect(parseMenu('3 pieces of chicken\nTea 25')).toEqual([{ name: 'Tea', price: '25', group: '3 pieces of chicken' }]);
  });
  it('answers a long paste at once', () => {
    const start = Date.now();
    parseMenu(`${'a .-'.repeat(4000)}\n${'9 '.repeat(6000)}\n${'x '.repeat(6000)}`);
    expect(Date.now() - start).toBeLessThan(500);
  });
});

describe('opening hours', () => {
  const week = (from: string, to: string, off: number[] = []) => daysOf({ days: [0, 1, 2, 3, 4, 5, 6].map((i) => ({ on: !off.includes(i), from, to })) });
  // 2026-12-26 is a Saturday, the week's first day here; Cairo is two hours ahead of UTC.
  const cairo = (time: string) => new Date(`2026-12-26T${time}:00+02:00`);
  it('are the place’s own, wherever the visitor is', () => {
    expect(openAt(week('10:00', '22:00'), cairo('21:30'), 'Africa/Cairo')).toEqual({ open: true, until: '22:00' });
    expect(openAt(week('10:00', '22:00'), cairo('22:00'), 'Africa/Cairo')).toEqual({ open: false });
    expect(openAt(week('10:00', '22:00'), cairo('08:15'), 'Africa/Cairo')).toEqual({ open: false, opens: '10:00' });
  });
  it('run past midnight, from the evening before', () => {
    expect(openAt(week('18:00', '02:00'), cairo('01:30'), 'Africa/Cairo')).toEqual({ open: true, until: '02:00' });
    expect(openAt(week('18:00', '02:00'), cairo('23:00'), 'Africa/Cairo')).toEqual({ open: true, until: '02:00' });
    // Friday, the seventh, is off: nothing runs into Saturday.
    expect(openAt(week('18:00', '02:00', [6]), cairo('01:30'), 'Africa/Cairo')).toEqual({ open: false, opens: '18:00' });
    expect(openAt(week('10:00', '22:00', [0]), cairo('12:00'), 'Africa/Cairo')).toEqual({ open: false });
  });
  it('do not break on what is stored wrong', () => {
    expect(daysOf({ days: [{ on: 'yes', from: '99:00' }] })[0]).toEqual({ on: false, from: '10:00', to: '22:00' });
    expect(openAt(week('00:00', '00:00'), cairo('12:00'), 'Nowhere/Land').open).toBe(true);
    expect([sayTime('00:00', 'en'), sayTime('12:30', 'ar'), sayTime('22:00', 'ar')]).toEqual(['12 AM', '12:30 م', '10 م']);
  });
});

describe('what a section shows', () => {
  it('only addresses safe to open', () => {
    expect(safeHref('nile.com/book')).toBe('https://nile.com/book');
    expect(safeHref('tel:+20100')).toBe('tel:+20100');
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'a b.com', 'word', '', null, 5]) expect(safeHref(bad)).toBeNull();
  });
  it('one with nothing in it counts for nothing', () => {
    for (const kind of WORK_KINDS) expect(amountOf(kind, {}), kind).toBe(0);
    expect(amountOf('MENU', { items: [{ name: ' ' }, { name: 'Tea' }] })).toBe(1);
    expect(amountOf('BEFORE_AFTER', { items: [{ before: 'a' }] })).toBe(0);
    expect(amountOf('FILE', { items: [{ url: 'javascript:x', name: 'n' }] })).toBe(0);
    expect(amountOf('HOURS', { days: [{ on: true }] })).toBe(1);
  });
  it('a card made before keeps its video and its booking', () => {
    expect(shownItems('VIDEO', { videoUrl: 'https://youtu.be/dQw4w9WgXcQ' })).toHaveLength(1);
    expect(shownItems('BOOKING', { bookingUrl: 'cal.com/me', buttonLabel: 'Meet' })).toEqual([{ url: 'cal.com/me', label: 'Meet' }]);
    // And what is saved now is still there for whoever reads the old places.
    expect(withItems('VIDEO', { title: 'T' }, [{ url: 'u' }, { url: 'v' }])).toEqual({ title: 'T', videos: [{ url: 'u' }, { url: 'v' }], videoUrl: 'u' });
    expect(itemsOf('BOOKING', withItems('BOOKING', {}, []))).toEqual([]);
  });
  it('an offer to the end of its last day', () => {
    expect(isOver('2026-12-23', new Date('2026-12-23T20:00:00'))).toBe(false);
    expect(isOver('2026-12-23', new Date('2026-12-24T00:30:00'))).toBe(true);
    expect(isOver('', new Date())).toBe(false);
  });
  it('videos from the sites people use, tall ones tall', () => {
    expect(embedOf('https://www.tiktok.com/@nile.homes/video/7301234567890123456?lang=ar')).toEqual({ src: 'https://www.tiktok.com/player/v1/7301234567890123456', tall: true });
    expect(embedOf('https://www.instagram.com/reels/C1aB_2-dEf/')).toEqual({ src: 'https://www.instagram.com/reel/C1aB_2-dEf/embed', tall: true });
    expect(embedOf('https://youtube.com/shorts/dQw4w9WgXcQ')?.tall).toBe(true);
    expect(embedOf('https://youtu.be/dQw4w9WgXcQ')?.tall).toBe(false);
    expect(embedOf('https://vm.tiktok.com/ZM8/')).toBeNull();
  });
});

describe('trades', () => {
  it('put their own sections first and leave none out', () => {
    for (const trade of [null, ...TRADES]) expect([...workOrder(trade)].sort()).toEqual([...WORK_KINDS].sort());
    expect(workOrder('food')[0]).toBe('MENU');
    expect(workName('MENU', 'food', 'en')).toBe('Menu');
    expect(workName('MENU', null, 'ar')).toBe('الخدمات والأسعار');
    for (const trade of TRADES) if (TRADE_WORK[trade].main === 'menu') expect(TRADE_WORK[trade].kinds, trade).toContain('MENU');
  });
  it('are read from the card, where a design does not touch them', () => {
    expect(lookOf({ trade: 'food', gallery: 'strip', menu: 'cards', frame: 'boxed' })).toMatchObject({ trade: 'food', gallery: 'strip', menu: 'cards', frame: 'boxed', cta: null });
    expect(lookOf({ trade: 'pirate', gallery: 'x' })).toMatchObject({ trade: null, gallery: 'grid', menu: 'photos', frame: 'plain' });
  });
});

it('a large photo is brought to fit, a small one is left', () => {
  expect(fitWithin(4000, 3000)).toEqual([1600, 1200]);
  expect(fitWithin(800, 600)).toEqual([800, 600]);
});
