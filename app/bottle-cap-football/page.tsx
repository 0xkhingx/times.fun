import type { Metadata } from 'next';
import { Caveat_Brush } from 'next/font/google';
import { notFound } from 'next/navigation';
import BottleCapFootball from './BottleCapFootball';

const chalk = Caveat_Brush({ subsets: ['latin'], weight: '400', display: 'swap', variable: '--font-chalk' });

export const metadata: Metadata = {
  title: 'Bottle Cap Football',
  description: 'The desk football game played with three bottle caps. Flick one between the other two and into the goal.',
};

export default function Page() {
  // Switched off on the live site. It is not in lib/site.ts yet: it joins the list of games when it has a real
  // photo for its homepage card (AGENTS.md rule 2) and the owner says so. Until then it can be played by
  // running the site yourself.
  if (process.env.NODE_ENV === 'production') notFound();
  return (
    <main>
      <BottleCapFootball fontClass={chalk.variable} />
    </main>
  );
}
