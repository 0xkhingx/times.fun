// The site name lives here and nowhere else.
export const SITE_NAME = 'times.fun';
export const SITE_TAGLINE = 'Nigerian playground games on your phone. Free, no sign-up, light on data.';
// On Vercel the production address is known at build time, so share links and preview images point at the live site.
const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? (vercel ? `https://${vercel}` : 'http://localhost:5195');
export const CONTACT_URL = process.env.NEXT_PUBLIC_CONTACT_URL ?? 'mailto:0xkhingx@gmail.com';

export type GameCard = {
  slug: string;
  title: string;
  hook: string;
  bg: string;
  photo: { by: string; license: string; href: string }; // homepage banner at /cards/<slug>.webp, cropped from this source
  fg: string;
  added: string; // ISO date, drives the "New" badge
  multiplayer: boolean;
  ready: boolean; // false hides the card and makes the game's address return "not found"
};

export const GAMES: GameCard[] = [
  {
    slug: 'biro-fight',
    photo: { by: 'Ryan Hodnett', license: 'CC BY-SA 4.0', href: 'https://commons.wikimedia.org/wiki/File:Ballpoint_Pen.jpg' },
    title: 'Biro Fight',
    hook: 'Flick your biro. Knock theirs off the desk.',
    bg: '#2c4636',
    fg: '#f2f0e6',
    added: '2026-11-29',
    multiplayer: false,
    ready: true,
  },
  {
    slug: 'bottle-cap-football',
    photo: { by: 'Steven Lilley', license: 'CC BY-SA 2.0', href: 'https://commons.wikimedia.org/wiki/File:Ten_bottle_caps.jpg' },
    title: 'Bottle Cap Football',
    hook: 'Flick a cap between the other two and into the goal.',
    bg: '#6b4423',
    fg: '#f2f0e6',
    added: '2026-12-01',
    multiplayer: false,
    ready: true,
  },
  {
    slug: 'find-the-number',
    photo: { by: 'qisur', license: 'CC BY 2.0', href: 'https://www.flickr.com/photos/37657853@N07/4351188236' },
    title: 'Find the Number',
    hook: 'Find the number, earn a letter, finish the word.',
    bg: '#eef3e6',
    fg: '#14321f',
    added: '2026-11-29',
    multiplayer: false,
    ready: false,
  },
  {
    slug: 'word-of-the-day',
    photo: { by: 'Segun Famisa', license: 'CC BY-SA 4.0', href: 'https://commons.wikimedia.org/wiki/File:Jollof_rice_with_vegetable.jpg' },
    title: 'Word of the Day',
    hook: 'One Nigerian word a day. Guess it from its meaning.',
    bg: '#c8102e',
    fg: '#fff8ee',
    added: '2026-11-29',
    multiplayer: false,
    ready: false,
  },
  {
    slug: 'name-place-animal-thing',
    photo: { by: 'Freestocks.org', license: 'CC0', href: 'https://stocksnap.io/photo/still-items-Y361PD6AS9' },
    title: 'Name, Place, Animal, Food, Thing',
    hook: 'One letter, five answers, no copying.',
    bg: '#f6f1df',
    fg: '#1d2a4a',
    added: '2026-11-29',
    multiplayer: true,
    ready: false,
  },
  {
    slug: 'name-of',
    photo: { by: 'Omoeko Media', license: 'CC BY-SA 4.0', href: 'https://commons.wikimedia.org/wiki/File:Yellow_danfo_buses_at_Ijora_badia,_Lagos.jpg' },
    title: 'Name Of…',
    hook: 'Say one before the beat catches you.',
    bg: '#f5c518',
    fg: '#1d1a10',
    added: '2026-11-29',
    multiplayer: true,
    ready: false,
  },
];

export const game = (slug: string) => GAMES.find((g) => g.slug === slug)!;
