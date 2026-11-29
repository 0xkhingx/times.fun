import { ALPHABET, hasLetter } from '@/lib/gaps';

/** A–Z buttons. Used letters stay visible, marked right or wrong. Styled by `.keys` in globals.css. */
export function LetterKeys({ word, guessed, disabled, onPick }: { word: string; guessed: string[]; disabled?: boolean; onPick: (l: string) => void }) {
  return (
    <div className="keys" role="group" aria-label="Letters">
      {ALPHABET.map((l) => {
        const used = guessed.includes(l);
        return (
          <button
            key={l}
            type="button"
            disabled={disabled || used}
            data-used={used ? (hasLetter(word, l) ? 'hit' : 'miss') : undefined}
            aria-label={used ? `${l}, ${hasLetter(word, l) ? 'in the word' : 'not in the word'}` : l}
            onClick={() => onPick(l)}
          >
            {l}
          </button>
        );
      })}
    </div>
  );
}
