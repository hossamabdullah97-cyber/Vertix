import type { FollowUpPlanInput } from '@vertex/shared';

/** What a workspace says until it writes its own: a thank-you, a nudge, and an easy way out. */
export const DEFAULT_PLAN: Record<'en' | 'ar', FollowUpPlanInput> = {
  ar: {
    autoEmail: false,
    steps: [
      { days: 1, body: 'أهلًا {{first_name}}، معك {{my_name}}. سعدت بالتعرف عليك، وهذه بطاقتي:\n{{card_link}}\nإن كان لديك أي سؤال فأنا موجود.' },
      { days: 3, body: 'أهلًا {{first_name}}، أتابع معك بخصوص حديثنا. هل يناسبك اتصال سريع هذا الأسبوع؟' },
      { days: 7, body: 'أهلًا {{first_name}}، لا أريد أن أثقل عليك. إن لم يكن الوقت مناسبًا الآن فلا بأس، ويسعدني أن تتواصل معي متى احتجت.' },
    ],
  },
  en: {
    autoEmail: false,
    steps: [
      { days: 1, body: 'Hi {{first_name}}, this is {{my_name}}. It was good to meet you. Here is my card:\n{{card_link}}\nIf you have any questions, I am here.' },
      { days: 3, body: 'Hi {{first_name}}, following up on our conversation. Would a quick call this week suit you?' },
      { days: 7, body: 'Hi {{first_name}}, I do not want to crowd you. If now is not the right time, no problem at all; I am here whenever you need me.' },
    ],
  },
};

export const SUBJECT = { ar: 'متابعة من {{my_name}}', en: 'Following up, from {{my_name}}' } as const;
