import { QR_BLACK, qrArt, qrSvg as drawn, type QrDots } from '@/web/qr-art';

/** A code as an SVG drawing for the widget, whole, in its card's colour and shape. */
export const qrSvg = (text: string, { color = QR_BLACK, dots = 'square' }: { color?: string; dots?: QrDots } = {}): string => drawn(qrArt(text, dots, false), { color, side: 400, edge: 0 });
