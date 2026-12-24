import { Icon } from '@/components/Icon';

export type Tint = 'blue' | 'violet' | 'teal' | 'amber' | 'red' | 'green' | 'grey';

/** The same thing wears the same colour everywhere, here and in the phone app (Setting.tsx). */
const WEARS: Record<string, Tint> = {
  check: 'teal', send: 'green', nfc: 'blue', people: 'violet', users: 'violet', settings: 'grey', wallet: 'green', layers: 'amber', 'bars-up': 'blue', calendar: 'red', building: 'grey', 'file-text': 'amber', upload: 'teal',
  bell: 'amber', lock: 'grey', globe: 'blue', qr: 'violet', help: 'teal', shield: 'green', download: 'blue', mail: 'red', briefcase: 'amber', 'chart-bar': 'teal', 'user-plus': 'green', scan: 'amber', plus: 'blue', monitor: 'grey', 'id-card': 'blue', grid: 'grey', camera: 'violet', clock: 'amber', tag: 'teal', bolt: 'amber', eye: 'blue', user: 'blue', link: 'violet', image: 'violet', palette: 'violet', keyboard: 'grey', message: 'green', whatsapp: 'green', phone: 'blue',
};

/** The mark at the start of a row, a panel or an empty page. */
export function Mark({ icon, tint, size = 40, className = '' }: { icon: string; tint?: Tint; size?: number; className?: string }) {
  return (
    <span aria-hidden className={`v-mark v-mark-${tint ?? WEARS[icon] ?? 'blue'} ${className}`} style={{ width: size, height: size, borderRadius: Math.round(size * 0.34) }}>
      <Icon name={icon} size={Math.round(size * 0.52)} />
    </span>
  );
}
