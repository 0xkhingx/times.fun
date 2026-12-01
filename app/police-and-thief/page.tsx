import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PoliceAndThief from './PoliceAndThief';

export const metadata: Metadata = {
  title: 'Police and Thief',
  description: 'The folded-paper party game for four on one phone. Everyone draws a secret role, and the Police gets one guess at who the Thief is.',
};

export default function Page() {
  // Switched off on the live site. It is not in lib/site.ts yet: it joins the list of games when it has a real
  // photo for its homepage card (AGENTS.md rule 2) and the owner says so. Until then it can be played by
  // running the site yourself.
  if (process.env.NODE_ENV === 'production') notFound();
  return (
    <main>
      <PoliceAndThief />
    </main>
  );
}
