'use client';
import { useEffect, useRef, useState } from 'react';
import { ShareButton } from '@/components/ShareButton';
import { drawPen } from './draw';
import type { Game } from './engine';
import { HOW_TO, INITIAL_UI, STREAK_KEY, STREAK_RULE, SURFACES, TYPES, WIN_LABEL, WIN_RULE, parseStreak, spec, statBars, streakBrag } from './logic';
import type { Choice, PenTypeId, SurfaceId, Ui } from './logic';
import s from './biro.module.css';

const inkVar = (i: number) => (i === 0 ? '--blue' : '--red');

function PenPreview({ type, cap, player }: { type: PenTypeId; cap: boolean; player: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const r = cv.getBoundingClientRect();
    const d = Math.min(window.devicePixelRatio || 1, 2.5);
    cv.width = r.width * d;
    cv.height = r.height * d;
    const x = cv.getContext('2d')!;
    const sc = (r.width - 10) / 160;
    x.setTransform(d * sc, 0, 0, d * sc, (d * r.width) / 2, (d * r.height) / 2);
    drawPen(x, 0, 0, -0.15, getComputedStyle(cv).getPropertyValue(inkVar(player)).trim(), 1, 1, 0, TYPES[type], cap);
  }, [type, cap, player]);
  return <canvas ref={ref} aria-hidden="true" />;
}

function Picker({ picking, choice, set }: { picking: number; choice: Choice; set: (c: Partial<Choice>) => void }) {
  return (
    <>
      <div className={s.opts}>
        {(Object.keys(TYPES) as PenTypeId[]).map((k) => (
          <button key={k} type="button" className={s.opt} aria-pressed={choice.type === k} onClick={() => set({ type: k })}>
            <PenPreview type={k} cap={choice.cap} player={picking} />
            <span>{TYPES[k].label}</span>
          </button>
        ))}
      </div>
      <p className={s.desc}>
        {TYPES[choice.type].desc} {choice.cap ? 'Cover on: more grip and weight.' : 'Cover off: slides further.'}
      </p>
      <div className={s.caps}>
        <button type="button" aria-pressed={choice.cap} onClick={() => set({ cap: true })}>
          Cover on
        </button>
        <button type="button" aria-pressed={!choice.cap} onClick={() => set({ cap: false })}>
          Cover off
        </button>
      </div>
      <div className={s.stats}>
        {statBars(spec(choice)).map(([label, v]) => (
          <div key={label} style={{ display: 'contents' }}>
            <span>{label}</span>
            <div className={s.bar}>
              <i style={{ width: `${Math.round(v * 100)}%`, background: `var(${inkVar(picking)})` }} />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function DeskPicker({ surface, set }: { surface: SurfaceId; set: (id: SurfaceId) => void }) {
  return (
    <>
      <div className={s.desks}>
        {(Object.keys(SURFACES) as SurfaceId[]).map((k) => (
          <button key={k} type="button" className={s.opt} aria-pressed={surface === k} onClick={() => set(k)}>
            <i style={{ background: `linear-gradient(135deg, ${SURFACES[k].from}, ${SURFACES[k].to})` }} />
            <span>{SURFACES[k].label}</span>
          </button>
        ))}
      </div>
      <p className={s.desc}>{SURFACES[surface].desc}</p>
    </>
  );
}

function shareText() {
  try {
    return streakBrag(parseStreak(localStorage.getItem(STREAK_KEY)));
  } catch (err) {
    console.warn('biro-fight: streak not read', err);
  }
}

export default function BiroFight({ fontClass }: { fontClass: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game | null>(null);
  const goRef = useRef<HTMLButtonElement>(null);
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
  const ovKey = ov ? ov.kind + ov.title : '';
  useEffect(() => {
    if (ovKey) goRef.current?.focus({ preventScroll: true });
  }, [ovKey]);

  return (
    <div className={`${s.game} ${fontClass}`} data-game>
      <div className={s.head}>
        <div className={s.row}>
          <h1>Biro Fight</h1>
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
        <canvas ref={canvasRef} className={s.canvas} role="img" aria-label="Desk with two pens" />
        {ov && (
          <div className={s.overlay}>
            <div className={s.card}>
              <h2>{ov.title}</h2>
              {ov.kind === 'card' && <p>{ov.text}</p>}
              {ov.kind === 'desk' && <DeskPicker surface={ov.surface} set={(id) => game.current?.setSurface(id)} />}
              {ov.kind === 'pick' && <Picker picking={ov.picking} choice={ov.choice} set={(c) => game.current?.setChoice(c)} />}
              <button ref={goRef} type="button" className={s.go} disabled={!ready} onClick={() => game.current?.press()}>
                {ov.button}
              </button>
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
        <ShareButton title="Biro Fight" text={shareText} className={s.link} />
      </div>

      <dialog ref={help} className={s.help}>
        <h2>How to play</h2>
        <p>
          {HOW_TO} {WIN_RULE} {STREAK_RULE}
        </p>
        <form method="dialog">
          <button className={s.go}>Got it</button>
        </form>
      </dialog>
    </div>
  );
}
