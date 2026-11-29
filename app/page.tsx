import Link from 'next/link';
import Image from 'next/image';
import { GAMES, SITE_NAME, type GameCard } from '@/lib/site';

// a corner sticker only where it tells you something before you tap
const sticker = (g: GameCard) => (!g.ready ? 'Soon' : g.multiplayer ? 'With friends' : null);

export default function Home() {
  return (
    <main className="home">
      <h1>{SITE_NAME}</h1>
      <ul className="grid">
        {GAMES.map((g, i) => {
          const label = `${g.title}. ${g.hook}${g.multiplayer ? ' Play with friends.' : ''}${g.ready ? '' : ' Coming soon.'}`;
          const inner = (
            <>
              {/* already cropped and compressed to 640x240 WebP, so skip the image optimiser */}
              <Image src={`/cards/${g.slug}.webp`} alt="" width={640} height={240} unoptimized priority={i < 3} />
              <span className="name">{g.title}</span>
              {sticker(g) && <span className="sticker">{sticker(g)}</span>}
            </>
          );
          return (
            <li key={g.slug}>
              {g.ready ? (
                <Link href={`/${g.slug}`} className="card" aria-label={label} title={g.hook}>
                  {inner}
                </Link>
              ) : (
                <div className="card" role="img" aria-label={label} title={g.hook}>
                  {inner}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <footer>
        <Link href="/about">About</Link>
      </footer>
    </main>
  );
}
