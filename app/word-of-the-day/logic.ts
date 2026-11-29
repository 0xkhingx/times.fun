// Word of the Day: one Nigerian word per day, guessed letter by letter from its meaning.

export const MAX_MISSES = 6;

export const HOW_TO =
  'Read the meaning, then guess the word one letter at a time. You can miss 6 letters before the word is revealed. Everybody gets the same word, and a new one comes at midnight, Lagos time.';

export type Entry = { word: string; meaning: string; example: string };

// shortcut: a fixed list that repeats after WORDS.length days; add entries (at the end) to stretch it.
export const WORDS: Entry[] = [
  { word: 'WAHALA', meaning: 'Trouble or stress.', example: 'No wahala, I’ll sort it out.' },
  { word: 'JOLLOF', meaning: 'Rice cooked in a peppery tomato sauce. Every party needs it.', example: 'Abeg, add more jollof for me.' },
  { word: 'DANFO', meaning: 'The yellow minibus that carries most of Lagos.', example: 'I entered danfo from Yaba to CMS.' },
  { word: 'JAPA', meaning: 'To leave the country for a better life abroad. From a Yoruba word for running away.', example: 'Half of my class don japa.' },
  { word: 'OWAMBE', meaning: 'A big, loud party with matching outfits and plenty of food.', example: 'Saturday is for owambe.' },
  { word: 'OKADA', meaning: 'A motorcycle taxi.', example: 'Traffic was bad, so I took okada.' },
  { word: 'SUYA', meaning: 'Spicy grilled meat on a stick, sold by the roadside at night.', example: 'Buy suya on your way home.' },
  { word: 'AGBADA', meaning: 'A wide, flowing robe men wear on big occasions.', example: 'He wore a white agbada to the wedding.' },
  { word: 'GELE', meaning: 'A woman’s head tie, wrapped tall for special occasions.', example: 'Her gele was the tallest in the hall.' },
  { word: 'ANKARA', meaning: 'Bright wax-print cotton cloth, sewn into every kind of outfit.', example: 'I’m sewing ankara for Friday.' },
  { word: 'OGA', meaning: 'Boss, or a respectful way to address the man in charge.', example: 'Oga, your change.' },
  { word: 'ABEG', meaning: 'Please. Pidgin, from “I beg.”', example: 'Abeg, shift small.' },
  { word: 'SABI', meaning: 'To know, or to know how to do something.', example: 'She sabi cook well well.' },
  { word: 'CHOP', meaning: 'To eat.', example: 'Come chop before the food gets cold.' },
  { word: 'GIST', meaning: 'Gossip, news or a good long chat.', example: 'Sit down, I get gist for you.' },
  { word: 'BUKA', meaning: 'A small roadside restaurant that sells local food, cheap.', example: 'The best amala is at that buka.' },
  { word: 'DODO', meaning: 'Fried ripe plantain.', example: 'Rice without dodo is not complete.' },
  { word: 'GARRI', meaning: 'Dry grains made from cassava. Soak it in cold water, or turn it into eba.', example: 'I drank garri with groundnut.' },
  { word: 'EGUSI', meaning: 'Ground melon seeds, and the thick soup cooked with them.', example: 'Pounded yam and egusi, please.' },
  { word: 'KEKE', meaning: 'A three-wheeled taxi.', example: 'Keke to the junction is two hundred naira.' },
  { word: 'AKARA', meaning: 'Fried bean cakes, a favourite breakfast with bread or pap.', example: 'Saturday morning means akara.' },
  { word: 'ZOBO', meaning: 'A deep red drink made from dried hibiscus.', example: 'She sells cold zobo after school.' },
  { word: 'TOKUNBO', meaning: 'Second-hand and imported from abroad. Mostly said of cars.', example: 'It’s tokunbo, not brand new.' },
  { word: 'SHAKARA', meaning: 'Showing off, or playing hard to get.', example: 'Leave shakara and answer me.' },
  { word: 'PIKIN', meaning: 'A child.', example: 'The pikin resembles the father.' },
  { word: 'WETIN', meaning: 'What.', example: 'Wetin dey happen?' },
  { word: 'JARA', meaning: 'The little extra a seller adds for free.', example: 'Madam, put jara now.' },
  { word: 'OYINBO', meaning: 'A white person, or any foreigner.', example: 'The oyinbo ate pepper soup and cried.' },
  { word: 'PALAVA', meaning: 'Trouble, or a long argument.', example: 'I don’t want any palava.' },
  { word: 'SAPA', meaning: 'Being broke. Slang.', example: 'Sapa hold me this month.' },
  { word: 'NAIRA', meaning: 'Nigeria’s money.', example: 'How many naira for one?' },
  { word: 'KOBO', meaning: 'One hundredth of a naira. Also the smallest amount of money you can think of.', example: 'I no get kobo.' },
  { word: 'AMALA', meaning: 'A soft, dark swallow made from yam flour.', example: 'Amala with ewedu and gbegiri.' },
  { word: 'BOLI', meaning: 'Plantain roasted over coals, often eaten with groundnuts.', example: 'Boli and groundnut for lunch.' },
  { word: 'KPOMO', meaning: 'Cow skin, cooked soft and added to soups and stews.', example: 'Add kpomo to the stew.' },
  { word: 'GBEDU', meaning: 'Music with a heavy beat that makes you dance.', example: 'This gbedu dey enter body.' },
  { word: 'MOLUE', meaning: 'The big old buses that once ruled Lagos roads.', example: 'We used to hang on molue to school.' },
  { word: 'YANGA', meaning: 'Pride, or showing off.', example: 'Stop your yanga.' },
  { word: 'DASH', meaning: 'To give something as a gift.', example: 'He dash me the phone.' },
  { word: 'KUNU', meaning: 'A milky drink made from grains, popular in the north.', example: 'Cold kunu in the afternoon heat.' },
  { word: 'CHINCHIN', meaning: 'Crunchy fried dough, cut small. A party and Christmas snack.', example: 'She fried chinchin for the visitors.' },
  { word: 'AJEBUTTER', meaning: 'Someone raised in comfort, soft and sheltered.', example: 'Ajebutter, you have never fetched water?' },
];

const DAY = 86_400_000;
const LAGOS_OFFSET = 3_600_000; // UTC+1 all year

/** Day number in Lagos time, so the word changes at Lagos midnight for everyone. */
export const dayNumber = (now = Date.now()) => Math.floor((now + LAGOS_OFFSET) / DAY);

export const wordFor = (day: number) => WORDS[((day % WORDS.length) + WORDS.length) % WORDS.length];

export const msToNextWord = (now = Date.now()) => DAY - ((now + LAGOS_OFFSET) % DAY);

/** What gets shared: the result without the word, so friends are not spoiled. */
export function shareText(day: number, won: boolean, missed: number) {
  return won ? `Word of the Day #${day}: I got it with ${missed} ${missed === 1 ? 'miss' : 'misses'}.` : `Word of the Day #${day}: I missed it today.`;
}
