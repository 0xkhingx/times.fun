import type { Metadata } from 'next';
import { Caveat_Brush } from 'next/font/google';
import { notFound } from 'next/navigation';
import { game } from '@/lib/site';
import BottleCapFootball from './BottleCapFootball';

const g = game('bottle-cap-football');

const chalk = Caveat_Brush({ subsets: ['latin'], weight: '400', display: 'swap', variable: '--font-chalk' });

export const metadata: Metadata = {
  title: g.title,
  description: 'The desk football game played with three bottle caps. Flick one between the other two and into the goal.',
};

export default function Page() {
  if (!g.ready) notFound(); // switched off in lib/site.ts
  return (
    <main>
      <BottleCapFootball fontClass={chalk.variable} />
    </main>
  );
}
