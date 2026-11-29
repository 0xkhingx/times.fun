import type { Metadata } from 'next';
import { CONTACT_URL, GAMES, SITE_NAME } from '@/lib/site';

export const metadata: Metadata = { title: 'About' };

export default function About() {
  return (
    <main className="page">
      <h1>About</h1>
      <p className="lede" style={{ maxWidth: '52ch' }}>
        {SITE_NAME} is a small pile of free games from Nigerian classrooms, compounds and bus stops:
        the ones we played with biros, exercise books and loud voices. Everything is built to load
        fast on mobile data and to play with one thumb. Got a game we should add, or found something
        broken? <a href={CONTACT_URL}>Send us a message</a>.
      </p>
      <h2 style={{ margin: '36px 0 0', fontSize: '1rem' }}>Photo credits</h2>
      <ul className="credits">
        {GAMES.filter((g) => g.ready).map((g) => (
          <li key={g.slug}>
            {g.title}: <a href={g.photo.href}>photo by {g.photo.by}</a>, {g.photo.license}, cropped.
          </li>
        ))}
        <li>
          Find the Number hand outline: <a href="https://commons.wikimedia.org/wiki/File:Hand_left.svg">drawing by Cy21</a>, CC BY-SA 3.0, cropped and mirrored.
        </li>
      </ul>
    </main>
  );
}
