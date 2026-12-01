'use client';
import { useEffect, useRef, useState } from 'react';
import { ShareButton } from '@/components/ShareButton';
import type { Game } from './engine';
import { HOW_TO, INITIAL_UI, LEVELS, MORE_RULES, WIN_LABEL, WIN_RULE } from './logic';
import type { Level, Ui } from './logic';
// shortcut: this borrows Biro Fight's stylesheet so the two flick games look alike. Move it to a shared file when a third game needs it.
import s from '../biro-fight/biro.module.css';

export default function BottleCapFootball({ fontClass }: { fontClass: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game | null>(null);
  const goRef = useRef<HTMLButtonElement>(null);
  const levelsRef = useRef<HTMLDivElement>(null);
  const help = useRef<HTMLDialogElement>(null);
  const [ui, setUi] = useState<Ui>(INITIAL_UI);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let dead = false;
    import('./engine').then((m) => {
      if (dead) return;
      game.current = m.createGame(canvasRef.current!, setUi);
      setReady(true);
    });
    return () => {
      dead = true;
      game.current?.destroy();
      game.current = null;
    };
  }, []);

  const ov = ui.overlay;
  const ovKey = ov ? ov.title : '';
  useEffect(() => {
    // focus the card's button; on the level card that is the middle one, Normal
    if (ovKey) (goRef.current ?? levelsRef.current?.querySelectorAll('button')[1])?.focus({ preventScroll: true });
  }, [ovKey]);

  return (
    <div className={`${s.game} ${fontClass}`} data-game>
      <div className={s.head}>
        <div className={s.row}>
          <h1>Bottle Cap Football</h1>
          <div className={s.modes} role="group" aria-label="Game mode">
            <button type="button" aria-pressed={ui.mode === 'cpu'} onClick={() => game.current?.setMode('cpu')}>
              vs Computer
            </button>
            <button type="button" aria-pressed={ui.mode === '2p'} onClick={() => game.current?.setMode('2p')}>
              2 Players
            </button>
          </div>
        </div>
        <div className={`${s.row} ${s.score}`}>
          <div className={`${s.side} ${ui.active === 0 ? s.on : ''}`}>
            <span className={s.dot} style={{ background: 'var(--blue)' }} />
            <span className={s.nm}>{ui.names[0]}</span>
            <b>{ui.scores[0]}</b>
          </div>
          <span className={s.to}>{WIN_LABEL}</span>
          <div className={`${s.side} ${ui.active === 1 ? s.on : ''}`}>
            <b>{ui.scores[1]}</b>
            <span className={s.nm}>{ui.names[1]}</span>
            <span className={s.dot} style={{ background: 'var(--red)' }} />
          </div>
        </div>
      </div>

      <div className={s.stage}>
        <canvas ref={canvasRef} className={s.canvas} role="img" aria-label="Desk with three bottle caps and a goal at each end" />
        {ov && (
          <div className={s.overlay}>
            <div className={s.card}>
              <h2>{ov.title}</h2>
              {ov.text && <p>{ov.text}</p>}
              {ov.levels ? (
                <div ref={levelsRef}>
                  {(Object.keys(LEVELS) as Level[]).map((l, i) => (
                    <div key={l} style={{ marginTop: i ? 14 : 0 }}>
                      <button type="button" className={s.go} disabled={!ready} onClick={() => game.current?.pickLevel(l)}>
                        {LEVELS[l].label}
                      </button>
                      <p className={s.desc}>{LEVELS[l].desc}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <button ref={goRef} type="button" className={s.go} disabled={!ready} onClick={() => game.current?.press()}>
                  {ov.button}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div className={s.foot}>
        <button type="button" className={s.link} onClick={() => help.current?.showModal()}>
          How to play
        </button>
        <p className={s.status} aria-live="polite">
          {ui.status}
        </p>
        <ShareButton title="Bottle Cap Football" className={s.link} />
      </div>

      <dialog ref={help} className={s.help}>
        <h2>How to play</h2>
        <p>
          {HOW_TO} {MORE_RULES} {WIN_RULE}
        </p>
        <form method="dialog">
          <button className={s.go}>Got it</button>
        </form>
      </dialog>
    </div>
  );
}
