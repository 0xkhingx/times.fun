'use client';
import { useEffect, useReducer, useRef, useState } from 'react';
import { GameBar } from '@/components/GameBar';
import { CRIMES, HOW_TO, INITIAL, PLAYERS, QUESTIONS, ROLES, ROUNDS, deal, standings, step, suspects, verdict, winnerLine } from './logic';
import s from './police.module.css';

export default function PoliceAndThief() {
  const [state, send] = useReducer(step, INITIAL);
  const form = useRef<HTMLFormElement>(null);
  const main = useRef<HTMLButtonElement>(null);

  // Each new screen puts the keyboard and screen readers on its main button. `turn` is in the key because two
  // pass screens in a row are different screens to the people playing.
  const key = `${state.screen}-${'round' in state ? state.round : 0}-${'turn' in state ? state.turn : 0}`;
  // The main button is in the same place on every screen, so a double tap would act on the next screen too: show
  // the next player's role to the wrong person, hide a role before it was read, or accuse someone before the
  // Police had chosen. Every button on a new screen only works after a short pause.
  const [armedFor, setArmedFor] = useState('');
  const armed = armedFor === key;
  useEffect(() => {
    const t = setTimeout(() => setArmedFor(key), 700);
    return () => clearTimeout(t);
  }, [key]);
  useEffect(() => {
    if (state.screen !== 'names' && armed) main.current?.focus({ preventScroll: true });
  }, [armed, state.screen]);

  const status = state.screen === 'names' ? '' : state.screen === 'final' ? 'Game over' : `Round ${state.round} of ${ROUNDS}`;

  function start(e: React.FormEvent) {
    e.preventDefault();
    const names = [...new FormData(form.current!).getAll('name')].map(String);
    send({ type: 'start', names, deal: deal(Math.random) });
  }

  return (
    <div className={s.game} data-game data-screen={state.screen}>
      <div className={s.sheet}>
        <h1>Police and Thief</h1>

        {state.screen === 'names' && (
          // method="dialog": if Start is tapped before the page's script has loaded, the browser does nothing,
          // where a plain form would reload the page with the players' names in the address
          <form ref={form} method="dialog" onSubmit={start} className={s.block}>
            <p className={s.lead}>Four players, one phone. Who is playing?</p>
            {Array.from({ length: PLAYERS }, (_, i) => (
              <label key={i} className={s.field}>
                <span>Player {i + 1}</span>
                <input name="name" defaultValue={state.names[i]} maxLength={12} placeholder={`Player ${i + 1}`} autoComplete="off" autoCapitalize="words" enterKeyHint={i < PLAYERS - 1 ? 'next' : 'go'} />
              </label>
            ))}
            <button type="submit" className={s.go}>
              Start
            </button>
          </form>
        )}

        {state.screen === 'pass' && (
          <div className={s.block}>
            <p className={s.lead}>Pass the phone to</p>
            <p className={s.big}>{state.names[state.turn]}</p>
            <p className={s.note}>{state.names[state.turn]}, tap when only you can see the screen.</p>
            <button ref={main} type="button" className={s.go} disabled={!armed} onClick={() => send({ type: 'show' })}>
              Show my role
            </button>
          </div>
        )}

        {state.screen === 'role' && (
          <div className={s.block}>
            <p className={s.lead}>{state.names[state.turn]}, you are the</p>
            <p className={s.big} data-role={state.roles[state.turn]}>
              {ROLES[state.roles[state.turn]].label}
            </p>
            <p className={s.note}>{ROLES[state.roles[state.turn]].says}</p>
            {/* everyone sees what happened, so the innocent can think of an answer too and the screens look alike */}
            <p className={s.crime}>{CRIMES[state.crime]}</p>
            <button ref={main} type="button" className={s.go} disabled={!armed} onClick={() => send({ type: 'hide' })}>
              {state.turn + 1 < PLAYERS ? `Hide it and pass to ${state.names[state.turn + 1]}` : 'Hide it'}
            </button>
          </div>
        )}

        {state.screen === 'accuse' && (
          <div className={s.block}>
            <p className={s.crime}>{CRIMES[state.crime]}</p>
            <p className={s.lead}>
              The Judge is <b>{state.names[state.roles.indexOf('judge')]}</b>. The Police is <b>{state.names[state.roles.indexOf('police')]}</b>.
            </p>
            <p className={s.note}>
              {state.names[state.roles.indexOf('police')]}, ask both suspects out loud:
              <br />
              <b>{QUESTIONS[state.ask]}</b>
            </p>
            <p className={s.big}>Who did it?</p>
            {suspects(state.roles).map((i, k) => (
              <button key={i} ref={k === 0 ? main : undefined} type="button" className={s.go} disabled={!armed} onClick={() => send({ type: 'accuse', who: i })}>
                {state.names[i]}
              </button>
            ))}
          </div>
        )}

        {state.screen === 'trial' && (
          <div className={s.block}>
            <p className={s.lead}>
              The Police accuses <b>{state.names[state.accused]}</b>.
            </p>
            <p className={s.note}>
              {state.names[state.accused]}, tell the Judge why it was not you.
              <br />
              {state.names[state.roles.indexOf('judge')]}, listen, then decide.
            </p>
            <p className={s.big}>Judge, your verdict?</p>
            <button ref={main} type="button" className={s.go} disabled={!armed} onClick={() => send({ type: 'verdict', convicted: true })}>
              Guilty
            </button>
            <button type="button" className={s.go} disabled={!armed} onClick={() => send({ type: 'verdict', convicted: false })}>
              Let them go
            </button>
          </div>
        )}

        {state.screen === 'reveal' && (
          <div className={s.block}>
            <p className={s.big}>{verdict(state.names, state.roles, state.accused, state.convicted)}</p>
            <table className={s.table}>
              <thead>
                <tr>
                  <th scope="col">Player</th>
                  <th scope="col">Role</th>
                  <th scope="col">Round</th>
                  <th scope="col">Total</th>
                </tr>
              </thead>
              <tbody>
                {state.names.map((n, i) => (
                  <tr key={i}>
                    <th scope="row">{n}</th>
                    <td>{ROLES[state.roles[i]].label}</td>
                    <td>+{state.points[i]}</td>
                    <td>{state.totals[i]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button ref={main} type="button" className={s.go} disabled={!armed} onClick={() => send({ type: 'next', deal: deal(Math.random) })}>
              {state.round < ROUNDS ? 'Next round' : 'See who won'}
            </button>
          </div>
        )}

        {state.screen === 'final' && (
          <div className={s.block}>
            <p className={s.big}>{winnerLine(state.names, state.totals)}</p>
            <ol className={s.ranks}>
              {standings(state.names, state.totals).map((r) => (
                <li key={r.name}>
                  <span>{r.place}.</span>
                  <b>{r.name}</b>
                  <span>{r.total}</span>
                </li>
              ))}
            </ol>
            <button ref={main} type="button" className={s.go} disabled={!armed} onClick={() => send({ type: 'again', deal: deal(Math.random) })}>
              Play again
            </button>
            <button type="button" className={s.quiet} disabled={!armed} onClick={() => send({ type: 'rename' })}>
              Change players
            </button>
          </div>
        )}
      </div>

      <GameBar title="Police and Thief" howTo={HOW_TO} status={status} />
    </div>
  );
}
