import Link from 'next/link';
import Image from 'next/image';
import { PureWater } from '@/components/PureWater';
import { GAMES, SITE_NAME, isNew, type GameCard } from '@/lib/site';

// one corner sticker per card, most useful first
// shortcut: "New" is worked out at build time, so it only expires on the next deploy
const sticker = (g: GameCard) => (!g.ready ? 'Soon' : isNew(g.added) ? 'New' : g.multiplayer ? 'With friends' : null);

export default function Home() {
  return (
    <main className="home">
      <PureWater />
      <h1>{SITE_NAME}</h1>
      <p className="tagline">games from Nigerian school days</p>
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
        <p>Free to play, no sign-up, light on data. More games dey come.</p>
        <Link href="/about">About</Link>
      </footer>
    </main>
  );
}
