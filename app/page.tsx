import Link from 'next/link';
import Image from 'next/image';
import { GAMES, SITE_NAME } from '@/lib/site';

export default function Home() {
  return (
    <main className="home">
      <h1>{SITE_NAME}</h1>
      <ul className="grid">
        {/* games that are not built yet (ready: false in lib/site.ts) stay off the page */}
        {GAMES.filter((g) => g.ready).map((g, i) => (
          <li key={g.slug}>
            <Link href={`/${g.slug}`} className="card" aria-label={`${g.title}. ${g.hook}${g.multiplayer ? ' Play with friends.' : ''}`} title={g.hook}>
              {/* already cropped and compressed to 640x240 WebP, so skip the image optimiser */}
              <Image src={`/cards/${g.slug}.webp`} alt="" width={640} height={240} unoptimized priority={i < 3} />
              <span className="name">{g.title}</span>
              {g.multiplayer && <span className="sticker">With friends</span>}
            </Link>
          </li>
        ))}
      </ul>
      <footer>
        <Link href="/about">About</Link>
      </footer>
    </main>
  );
}
