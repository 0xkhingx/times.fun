import type { Metadata } from 'next';
import { game } from '@/lib/site';
import WordOfTheDay from './WordOfTheDay';

const g = game('word-of-the-day');

export const metadata: Metadata = {
  title: g.title,
  description: 'One Nigerian word every day: Pidgin, food, street and party words. Read the meaning and guess the word before your six misses run out.',
};

export default function Page() {
  return (
    <main>
      <WordOfTheDay />
    </main>
  );
}
