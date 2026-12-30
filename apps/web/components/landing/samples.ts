import { buildProfile, type ProfileData } from '@/lib/profile';
import { readyCoverSample, type ReadyCover } from '@/lib/covers';
import type { Lang, Trade } from '@/lib/work';

/**
 * The cards the home page shows for three kinds of work, in the same shape a
 * real one is stored in, so they are drawn by the public card's own code. The
 * people, places and prices are made up.
 */
const w = (en: string, ar: string) => ({ en, ar });
type Words = ReturnType<typeof w>;

export const SAMPLE_TRADES = ['food', 'property', 'health'] as const satisfies readonly Trade[];
export type SampleTrade = (typeof SAMPLE_TRADES)[number];

const photo = (name: string) => `/samples/${name}.jpg`;

const CARDS: Record<SampleTrade, { cover: ReadyCover; name: Words; title: Words; theme: Record<string, unknown>; apps: string[]; sections: (l: Lang) => { type: string; content: Record<string, unknown> }[] }> = {
  food: {
    cover: 'dining',
    name: w('Lamma', 'لَمّة'),
    title: w('Restaurant and café, Zamalek', 'مطعم ومقهى، الزمالك'),
    theme: { accent: '#A33A17', trade: 'food', cta: 'menu', coverH: 205 },
    apps: ['WHATSAPP', 'CALL', 'INSTAGRAM', 'MAPS'],
    sections: (l) => [
      {
        type: 'MENU',
        content: {
          items: [
            { name: w('Beef burger', 'برجر لحم')[l], price: '185', image: photo('burger') },
            { name: w('Chicken pizza', 'بيتزا دجاج')[l], price: '210', image: photo('pizza') },
            { name: w('Salmon salad', 'سلطة سلمون')[l], price: '240', image: photo('salad') },
            { name: w('Cappuccino', 'كابتشينو')[l], price: '75', image: photo('coffee') },
          ],
        },
      },
    ],
  },
  property: {
    cover: 'home',
    name: w('Karim Mansour', 'كريم منصور'),
    title: w('Property consultant', 'مستشار عقاري'),
    theme: { accent: '#1F3D36', trade: 'property', cta: 'projects', coverH: 205 },
    apps: ['WHATSAPP', 'CALL', 'EMAIL', 'LINKEDIN'],
    sections: (l) => [
      {
        type: 'PROJECTS',
        content: {
          items: [
            { name: w('Villa, 420 m²', 'فيلا مستقلة، 420 م²')[l], text: w('New Cairo, ready to move in', 'التجمع الخامس، تسليم فوري')[l], image: '/samples/villa.webp' },
            { name: w('Three-bedroom flat, 180 m²', 'شقة ثلاث غرف، 180 م²')[l], text: w('Pay over seven years', 'تقسيط على سبع سنوات')[l], image: '/samples/living.webp' },
          ],
        },
      },
    ],
  },
  health: {
    cover: 'clinic',
    name: w('Dr. Hala Shaker', 'د. هالة شاكر'),
    title: w('Dentist, Pearl Clinic', 'طبيبة أسنان، عيادة بيرل'),
    theme: { accent: '#0E7C86', trade: 'health', cta: 'whatsapp', menu: 'text', coverH: 205 },
    apps: ['WHATSAPP', 'CALL', 'MAPS', 'FACEBOOK'],
    sections: (l) => [
      {
        type: 'MENU',
        content: {
          items: [
            { name: w('Check-up', 'كشف')[l], price: '300', text: w('Follow-up within two weeks included', 'يشمل الاستشارة خلال أسبوعين')[l] },
            { name: w('Cleaning and polishing', 'تنظيف وتلميع')[l], price: '700' },
            { name: w('Whitening', 'تبييض')[l], price: '3500', text: w('One session', 'جلسة واحدة')[l] },
          ],
        },
      },
      { type: 'CREDENTIALS', content: { items: [{ name: w('MSc in cosmetic dentistry', 'ماجستير تجميل الأسنان')[l], issuer: w('Cairo University', 'جامعة القاهرة')[l], year: '2016' }] } },
    ],
  },
};

const APPS: Record<string, { type: string; config: Record<string, unknown> }> = {
  WHATSAPP: { type: 'WHATSAPP', config: { phone: '+201000000000' } },
  CALL: { type: 'CALL', config: { phone: '+20 100 000 0000' } },
  EMAIL: { type: 'EMAIL', config: { email: 'hello@example.com' } },
  MAPS: { type: 'MAPS', config: { query: 'Cairo' } },
  LINKEDIN: { type: 'LINKEDIN', config: { url: 'https://linkedin.com/in/your-name' } },
  INSTAGRAM: { type: 'WEBSITE', config: { url: 'https://instagram.com/your.name' } },
  FACEBOOK: { type: 'WEBSITE', config: { url: 'https://facebook.com/your.name' } },
};

export function sampleCard(trade: SampleTrade, lang: Lang): ProfileData {
  const c = CARDS[trade];
  return buildProfile({
    slug: `sample-${trade}`,
    theme: { ...c.theme, lang },
    vcardData: { fullName: c.name[lang], title: c.title[lang], coverImage: readyCoverSample(c.cover) },
    actions: c.apps.map((k, order) => ({ id: k, order, ...APPS[k] })) as ProfileData['actions'],
    sections: c.sections(lang).map((s, order) => ({ id: `${trade}-${order}`, order, isVisible: true, ...s })) as ProfileData['sections'],
    paymentLinks: [],
    verified: true,
  });
}
