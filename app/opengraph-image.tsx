import { ogImage, ogSize } from '@/lib/og';
import { SITE_NAME, SITE_TAGLINE } from '@/lib/site';

export const size = ogSize;
export const contentType = 'image/png';
export const alt = SITE_NAME;

export default function Image() {
  return ogImage(SITE_NAME, SITE_TAGLINE, '#0a7d45', '#f4f1e8');
}
