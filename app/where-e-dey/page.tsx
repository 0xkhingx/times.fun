import type { Metadata } from 'next';
import { Patrick_Hand } from 'next/font/google';
import { game } from '@/lib/site';
import WhereEDey from './WhereEDey';

const g = game('where-e-dey');
const hand = Patrick_Hand({ subsets: ['latin'], weight: '400', display: 'swap', variable: '--font-hand' });

export const metadata: Metadata = {
  title: g.title,
  description: 'A hundred handwritten numbers on one page. Find the one we call, earn a letter, and fill in the hidden word against the clock.',
};

export default function Page() {
  return (
    <main>
      <WhereEDey fontClass={hand.variable} />
    </main>
  );
}
