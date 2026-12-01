import { ogImage, ogSize } from '@/lib/og';
import { game } from '@/lib/site';

const g = game('bottle-cap-football');
export const size = ogSize;
export const contentType = 'image/png';
export const alt = g.title;

export default function Image() {
  return ogImage(g.title, g.hook, g.bg, g.fg);
}
