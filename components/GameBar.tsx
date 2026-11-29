'use client';
import { useRef } from 'react';
import { ShareButton } from './ShareButton';

/** Bottom bar for a game: How to play (one tap), a live status line, Share. Styled by `.gamebar` in globals.css. */
export function GameBar({ title, howTo, status }: { title: string; howTo: string; status?: string }) {
  const help = useRef<HTMLDialogElement>(null);
  return (
    <div className="gamebar">
      <button type="button" onClick={() => help.current?.showModal()}>
        How to play
      </button>
      <p aria-live="polite">{status}</p>
      <ShareButton title={title} />
      <dialog ref={help}>
        <h2>How to play</h2>
        <p>{howTo}</p>
        <form method="dialog">
          <button>Oya, I get am</button>
        </form>
      </dialog>
    </div>
  );
}
