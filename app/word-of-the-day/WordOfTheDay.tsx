'use client';
import { useEffect, useState } from 'react';
import { GameBar } from '@/components/GameBar';
import { LetterKeys } from '@/components/LetterKeys';
import { ShareButton } from '@/components/ShareButton';
import { mask, misses, solved } from '@/lib/gaps';
import { HOW_TO, MAX_MISSES, dayNumber, msToNextWord, shareText, wordFor } from './logic';
import s from './word.module.css';

const store = (day: number) => `wotd:${day}`;

function load(day: number): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(store(day)) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export default function WordOfTheDay() {
  // The day depends on the clock, so it is read after mount; the server renders the empty page.
  const [day, setDay] = useState<number | null>(null);
  const [guessed, setGuessed] = useState<string[]>([]);

  useEffect(() => {
    const d = dayNumber();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of clock + localStorage
    setDay(d);
    setGuessed(load(d));
  }, []);

  if (day === null) return <div className={s.game} data-game />;

  const entry = wordFor(day);
  const missed = misses(entry.word, guessed);
  const won = solved(entry.word, guessed);
  const lost = !won && missed >= MAX_MISSES;
  const over = won || lost;
  const slots = mask(entry.word, over ? [...entry.word] : guessed);
  const hours = Math.ceil(msToNextWord() / 3_600_000);

  function pick(l: string) {
    if (over || guessed.includes(l)) return;
    const next = [...guessed, l];
    setGuessed(next);
    try {
      localStorage.setItem(store(day!), JSON.stringify(next));
    } catch {}
  }

  const status = won
    ? 'You sabi! That’s today’s word.'
    : lost
      ? 'E pass you today. Try again tomorrow.'
      : `${MAX_MISSES - missed} ${MAX_MISSES - missed === 1 ? 'miss' : 'misses'} left`;

  return (
    <div className={s.game} data-game>
      <div className={s.leaf}>
        <div className={s.top}>
          <h1>Word of the Day</h1>
          <span>{new Intl.DateTimeFormat('en-NG', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Africa/Lagos' }).format(new Date())}</span>
        </div>

        <div className={s.body}>
          <p className={s.label}>It means</p>
          <p className={s.meaning}>{entry.meaning}</p>

          <div className={s.slots} data-long={entry.word.length > 7 || undefined} aria-label={`Word: ${slots.map((c) => c ?? 'blank').join(' ')}`}>
            {slots.map((c, i) => (
              <span key={i} aria-hidden="true" data-lost={(lost && !guessed.includes(c!)) || undefined}>
                {c}
              </span>
            ))}
          </div>

          <div className={s.lives} role="img" aria-label={`${missed} of ${MAX_MISSES} misses used`}>
            {Array.from({ length: MAX_MISSES }, (_, i) => (
              <i key={i} data-used={i < missed || undefined} />
            ))}
          </div>

          {over && (
            <div className={s.done}>
              <p className={s.example}>“{entry.example}”</p>
              <p className={s.next}>
                New word in about {hours} {hours === 1 ? 'hour' : 'hours'}.
              </p>
              <ShareButton title="Word of the Day" text={shareText(day, won, missed)} label="Share my result" className={s.go} />
            </div>
          )}
        </div>
      </div>

      {!over && <LetterKeys word={entry.word} guessed={guessed} onPick={pick} />}

      <GameBar title="Word of the Day" howTo={HOW_TO} status={status} />
    </div>
  );
}
