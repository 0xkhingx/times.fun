import type { Metadata } from 'next';
import { Caveat_Brush } from 'next/font/google';
import { game } from '@/lib/site';
import BiroFight from './BiroFight';
import { DESCRIPTION } from './logic';

const g = game('biro-fight');
const chalk = Caveat_Brush({ subsets: ['latin'], weight: '400', display: 'swap', variable: '--font-chalk' });

export const metadata: Metadata = {
  title: g.title,
  description: DESCRIPTION,
};

export default function Page() {
  return (
    <main>
      <BiroFight fontClass={chalk.variable} />
    </main>
  );
}
