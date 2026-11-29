import type { Metadata } from 'next';
import { Caveat_Brush } from 'next/font/google';
import { game } from '@/lib/site';
import BiroFight from './BiroFight';

const g = game('biro-fight');
const chalk = Caveat_Brush({ subsets: ['latin'], weight: '400', display: 'swap', variable: '--font-chalk' });

export const metadata: Metadata = {
  title: g.title,
  description: 'The classroom pen-flicking game. Drag back, let go, and knock the other biro off the desk. First to 3.',
};

export default function Page() {
  return (
    <main>
      <BiroFight fontClass={chalk.variable} />
    </main>
  );
}
