'use client';
import { useEffect, useState } from 'react';

// A small toy in the corner of the homepage: tap the sachet, drink a pure water. Counts per day, per phone.
const key = () => `water:${new Date().toDateString()}`;

export function PureWater() {
  const [n, setN] = useState(0);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of localStorage after mount
    setN(Number(localStorage.getItem(key())) || 0);
  }, []);
  function drink() {
    setN(n + 1);
    try {
      localStorage.setItem(key(), String(n + 1));
    } catch {}
  }
  return (
    <button type="button" className="water" onClick={drink}>
      <svg viewBox="0 0 24 30" width="22" height="28" aria-hidden="true">
        <path d="M5 4h14l2 4-1 18a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3L3 8z" fill="#dff1ff" stroke="#2a6fb0" strokeWidth="1.5" />
        <path d="M5 4h14l-1-3H6z" fill="#2a6fb0" />
        <path d="M7 14h10M8 18h8" stroke="#2a6fb0" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <span aria-live="polite">{n === 0 ? 'Pure water?' : `${n} pure water today`}</span>
    </button>
  );
}
