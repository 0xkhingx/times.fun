'use client';
import { useEffect, useState } from 'react';
import { GameBar } from '@/components/GameBar';
import { LetterKeys } from '@/components/LetterKeys';
import { hasLetter, mask, solved } from '@/lib/gaps';
import { HAND_PATH, HAND_VIEWBOX, SLOTS } from './hand';
import { HOW_TO, PENALTY_MS, clock, makeBoard, pickTarget, pickWord, type Cell } from './logic';
import s from './where.module.css';

type Round = { board: Cell[]; word: string; hint: string; startAt: number };
type Phase = 'intro' | 'find' | 'guess' | 'won';

const vib = (ms: number) => {
  try {
    navigator.vibrate?.(ms);
  } catch {}
};

export default function FindTheNumber({ fontClass }: { fontClass: string }) {
  const [round, setRound] = useState<Round | null>(null);
  const [phase, setPhase] = useState<Phase>('intro');
  const [found, setFound] = useState<number[]>([]);
  const [target, setTarget] = useState<number | null>(null);
  const [guessed, setGuessed] = useState<string[]>([]);
  const [penalty, setPenalty] = useState(0);
  const [wrong, setWrong] = useState<number | null>(null);
  const [status, setStatus] = useState('');
  const [elapsed, setElapsed] = useState(0);

  const running = phase === 'find' || phase === 'guess';
  useEffect(() => {
    if (!running || !round) return;
    const tick = () => setElapsed(Date.now() - round.startAt + penalty);
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [running, round, penalty]);

  function start() {
    // random picks happen on tap, never during render, so server and client markup match
    setRound({ board: makeBoard(SLOTS), ...pickWord(), startAt: Date.now() });
    setFound([]);
    setGuessed([]);
    setPenalty(0);
    setElapsed(0);
    setTarget(pickTarget([]));
    setStatus('');
    setPhase('find');
  }

  function tapNumber(n: number) {
    if (phase !== 'find' || found.includes(n)) return;
    if (n !== target) {
      setPenalty((p) => p + PENALTY_MS);
      setWrong(n);
      setTimeout(() => setWrong(null), 400);
      setStatus(`That’s ${n}, not ${target}. 3 seconds added.`);
      vib(40);
      return;
    }
    setFound([...found, n]);
    setStatus(`You found ${n}. Pick a letter.`);
    setPhase('guess');
    vib(12);
  }

  function pickLetter(l: string) {
    if (phase !== 'guess' || !round) return;
    const next = [...guessed, l];
    setGuessed(next);
    const hit = hasLetter(round.word, l);
    const nextTarget = pickTarget(found);
    if (solved(round.word, next) || nextTarget === null) {
      setPhase('won');
      setStatus('');
      vib(60);
      return;
    }
    setTarget(nextTarget);
    setStatus(hit ? `Yes, ${l} is in the word. Next number.` : `No ${l}. Find another number.`);
    setPhase('find');
  }

  const slots = round ? mask(round.word, phase === 'won' ? [...round.word] : guessed) : [];

  return (
    <div className={`${s.game} ${fontClass}`} data-game>
      <div className={s.top}>
      <div className={s.head}>
        <h1>Find the Number</h1>
        <span className={s.clock} aria-label="Time">
          {clock(elapsed)}
        </span>
      </div>

      {round && (
        <div className={s.word}>
          <p className={s.call} aria-live="assertive">
            {phase === 'find' && (
              <>
                Find <b>{target}</b>
              </>
            )}
            {phase === 'guess' && 'Pick a letter'}
          </p>
          <span className={s.hint}>{round.hint}</span>
          <span className={s.slots} aria-label={`Word: ${slots.map((c) => c ?? 'blank').join(' ')}`}>
            {slots.map((c, i) => (
              <span key={i} aria-hidden="true">
                {c}
              </span>
            ))}
          </span>
        </div>
      )}

      </div>

      <div className={s.stage}>
        {/* one drawing, shown as a left and a right hand; they are empty until the game starts */}
        <div className={s.hands} data-dim={phase === 'guess' || undefined}>
          {([0, 1] as const).map((h) => (
            <div key={h} className={s.hand}>
              <svg viewBox={HAND_VIEWBOX} aria-hidden="true" data-flip={h === 1 || undefined}>
                <path d={HAND_PATH} />
              </svg>
              {round?.board
                .filter((c) => c.hand === h)
                .map((c) => {
                  const isFound = found.includes(c.n);
                  return (
                    <button
                      key={c.n}
                      type="button"
                      className={s.num}
                      style={{ left: `${c.x}%`, top: `${c.y}%` }}
                      data-found={isFound || undefined}
                      data-wrong={wrong === c.n || undefined}
                      disabled={phase !== 'find' || isFound}
                      onClick={() => tapNumber(c.n)}
                    >
                      <span style={{ transform: `rotate(${c.rot}deg) scale(${c.size})` }}>{c.n}</span>
                    </button>
                  );
                })}
            </div>
          ))}
        </div>

        {phase === 'guess' && round && (
          <div className={s.sheet}>
            <p>Pick one letter</p>
            <LetterKeys word={round.word} guessed={guessed} onPick={pickLetter} />
          </div>
        )}

        {(phase === 'intro' || phase === 'won') && (
          <div className={s.overlay}>
            <div className={s.card}>
              {phase === 'intro' ? (
                <>
                  <h2>Ready?</h2>
                  <p>{HOW_TO}</p>
                </>
              ) : (
                <>
                  <h2>You finished!</h2>
                  <p>
                    The word was <b>{round?.word}</b>. You found {found.length} {found.length === 1 ? 'number' : 'numbers'} in <b>{clock(elapsed)}</b>.
                  </p>
                </>
              )}
              <button type="button" className={s.go} onClick={start} autoFocus>
                {phase === 'intro' ? 'Start' : 'Play again'}
              </button>
            </div>
          </div>
        )}
      </div>

      <GameBar title="Find the Number" howTo={HOW_TO} status={status} />
    </div>
  );
}
