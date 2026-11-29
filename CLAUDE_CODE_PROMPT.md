# Build "Oya Play": a neal.fun-style site of Nigerian games

You are building a small website of free, playful browser games rooted in Nigerian everyday life and childhood games. Think neal.fun: a homepage grid of game cards, each opening a self-contained, polished, instantly playable experience. No sign-up to play single-player games. "Oya Play" is a working name; keep it in one config value so it is easy to change.

Work in the phases below. Finish and verify each phase before starting the next, and stop to show me the result at the end of each phase.

## Reference files

The folder `reference/` holds three working prototypes. Treat them as the source of truth for rules, feel and copy, then rebuild them properly in the stack below (do not just iframe them):

- `reference/biro-fight.html`: pen-flicking physics game
- `reference/name-place-animal-thing.html`: multiplayer word game
- `reference/name-of.html`: multiplayer "Name of…" elimination chant game

The two multiplayer prototypes use a claude.ai-only `window.claude` database API. That does not exist outside claude.ai, so port their data model to Firebase (details below).

## Audience and constraints

- Most players are in Nigeria, on mid-range Android phones, on mobile data that costs money. Design mobile-first, keep pages light, and make every game playable with one thumb.
- Budget: homepage under 150 KB of JS (gzipped), each game route under 200 KB of its own JS, excluding a physics library where needed. Lazy-load per game. Self-host fonts with `font-display: swap` and at most two families per game.
- Must work on Chrome for Android and Safari on iOS. Test at 360×640.
- Support light and dark mode on every page.
- Copy should feel Nigerian and playful, with light Pidgin where it fits ("Oya!", "E don fall!", "Shake body"), but every instruction must still be clear to someone who doesn't speak Pidgin. Use typographic apostrophes and quotes in all visible text.
- Accessibility: visible focus states, buttons not divs, `aria-live` for game status, respect `prefers-reduced-motion`, sufficient contrast.
- No real brand names, logos or product designs (for example, no real pen brands). Invent original names and looks.

## Stack

- Next.js (App Router) with TypeScript, deployed to Vercel. Static-render everything that can be static.
- Plain CSS modules or Tailwind, your choice, but keep one shared set of design tokens.
- Matter.js for Biro Fight physics.
- Firebase for multiplayer: Firestore for realtime game state and anonymous Auth for player identity. Put config in environment variables and include a `.env.example`.
- Vitest for unit tests of all game logic (scoring, elimination, normalization).

## Site structure

- `/` Homepage: a short intro line and a grid of game cards. Each card has an emoji or small original illustration, a title and a one-line hook. Mark multiplayer games with a "Play with friends" badge. Add a "New" badge for games added in the last 30 days.
- `/[game-slug]` One route per game. Each game has its own visual identity (see the prototypes: chalkboard and school desk for Biro Fight, exercise-book paper for Name Place Animal Food Thing, school-bus yellow for Name Of), inside a thin shared header with the site name linking home.
- `/about` One short paragraph about the project and a contact link.
- Each game page sets its own title, description and Open Graph image so links look good when shared on WhatsApp and X.
- Add a "Share" button on each game that uses the Web Share API with a copy-link fallback.

## Phase 1: shell and the three existing games

### 1. Biro Fight (single device: vs computer or 2 players pass-and-play)

Port `reference/biro-fight.html` faithfully. Key rules and tuning:

- Top-down school desk. Each player has a biro. On your turn, touch your biro, drag back like a catapult and release. The grab point along the pen adds spin.
- Knock the other biro off the desk to win the round. A pen falls when its centre leaves the desk. If your own biro also falls, you lose the round, even if theirs fell too. First to 3.
- Before each match each player picks a pen type and whether the cover (cap) is on:
  - Hexy: clear six-sided barrel, all-rounder (length 150, width 12, density 0.002, air friction 0.06, restitution 0.5)
  - Tank: fat rubber-grip pen, heavy and slow (140, 15, 0.0032, 0.068, 0.35)
  - Jara: slim and light, fast but easy to knock off (156, 10, 0.0013, 0.05, 0.6)
  - Cover on: +0.025 air friction (grip) and ×1.2 density.
  - Flick speed scales with √(0.002 / density) so heavy pens shoot slower.
- Use Matter.js with zero gravity, about 4 substeps per frame to stop thin pens tunnelling through each other.
- Computer opponent aims at the player's pen with some randomness.
- Keep the details: wood grain, carved "JSS 2B" desk scribble, sparks and light haptics on collision.

### 2. Name, Place, Animal, Food, Thing (online multiplayer, each player on their own phone)

Port `reference/name-place-animal-thing.html`. Rules:

- Host creates a room and gets a 4-letter code (no I or O). Friends join with the code and a nickname. Host sets time per letter: 30, 45, 60 or 90 seconds.
- Players take turns being the caller. The caller picks an unused letter A–Z, or taps "Pick one for me."
- Everyone fills in Name, Place, Animal, Food and Thing starting with that letter. Answers are private until the round ends, then locked in when the player taps "I’m done" or time runs out. The round ends when everyone is done or time is up.
- Scoring per answer: 10 points if valid and unique, 5 points each if two or more players wrote the same thing, 0 if blank, if it doesn't start with the letter, or if the host struck it out. Matching ignores case, accents, spaces and punctuation.
- On the results screen the host can tap any answer to strike it out as fake, or tap again to restore it. Scores update live for everyone.
- Running totals across rounds. Host can go to the next letter or end the game. Final leaderboard, then "Play again with this group."

### 3. Name Of… (online multiplayer)

Port `reference/name-of.html`. Rules:

- Room with a 4-letter code, at least 2 players. Host sets seconds per turn: 5, 8 or 12.
- A caller picks a category ("Name of… Fruits!") by typing one or tapping a suggestion. If they take more than 25 seconds, the game picks one for them.
- Players take turns in order, each typing one answer before their timer runs out. Show the list of answers so far.
- You’re out if you run out of time, repeat an answer already said this round (normalize case, accents, punctuation and a simple plural "s"), or get voted fake.
- Any player still in can challenge the latest answer. Everyone except the answerer votes "It counts" or "Fake!" within 10 seconds. More fake than real votes means the answerer is out. A tie means it counts. The challenger automatically votes fake.
- After each elimination, the next player calls a new category. Last player standing wins.
- Keep the clapping-beat animation next to "Name of…".

### Multiplayer architecture (shared by both online games)

- Firestore layout per game type, for example `rooms/{code}` for game state and `rooms/{code}/players/{uid}` for each player's nickname and answers. Keep each player's answers in their own document so players never overwrite each other.
- Use server timestamps for deadlines and correct for clock offset on the client, so timers agree across phones.
- The host's client advances the game (ending rounds, timing out turns, resolving votes). If the host disappears, other clients step in after a short grace period, and any player can tap "Take over as host." Make every state transition idempotent so two clients doing it at once is harmless.
- Firestore security rules: only signed-in (anonymous) users can read or write; players can only write their own player document; game-state writes are validated for shape. Add a TTL policy so rooms are deleted 24 hours after they were last updated.
- Rejoining: store the room code and nickname locally, and put the code in the URL (`/name-of?room=ABCD`) so a shared link drops friends straight into the join screen with the code filled in.
- Handle offline and reconnecting states with a clear banner.

## Phase 2: new games

Build these next, in this order. Each should be shippable on its own.

1. **Whot!** The classic Nigerian card game, multiplayer and vs computer. Use original card art. Include the common house rules (Pick Two, Pick Three, Hold On, Suspension, General Market, and the Whot card to request a shape) with a settings toggle for each, because rules vary between groups.
2. **Ten-Ten.** The schoolyard clapping and leg-thrust game. Vs computer or 2 players: both players choose a leg position on the beat; the "caller" wins a point if the legs match their call (same side or opposite). Make the rhythm and clapping feel physical with sound and haptics.
3. **Ayo Olopon.** The Yoruba mancala game against the computer, with an easy and a hard opponent, plus 2-player pass-and-play.
4. **Danfo Conductor.** Collect fares and give correct change fast while the bus moves and passengers argue. Uses real-feeling naira notes and coins with original designs. Tests mental maths under pressure.
5. **NEPA Took Light.** Keep the generator running through the night: manage fuel, noise complaints from neighbours and surprise "Up NEPA!" moments. Score is hours of light.

## Phase 3: idea backlog (do not build yet, just add to a `BACKLOG.md`)

- Jollof Wars: one-tap “Let’s Settle This” votes on Naija debates (Nigerian vs Ghanaian jollof, Amala vs Pounded Yam, Lagos vs Abuja), showing live percentages.
- Third Mainland Escape: endless runner dodging okadas, potholes and go-slow.
- The Naira Password Game: password rules get sillier, like “must include a Nigerian state” and “must include a Pidgin word.”
- Mama’s Slipper: reflex game dodging flying slippers.
- Suwe: hopscotch timing game.
- Owambe Spray: tap rhythmically to spray money at the celebrant without running out.
- How Much Is Garri Now?: guess prices of everyday items across the years, with sources cited.
- Guess the State: identify Nigerian states from their outlines.

## Definition of done for every game

- Playable start to finish on a 360-pixel-wide phone, in light and dark mode.
- Game logic lives in pure, tested functions separate from the UI.
- No console errors, passes `tsc` and lint, Lighthouse mobile performance 90 or higher.
- A "How to play" panel reachable in one tap, written in two or three short sentences.
- Multiplayer games tested with at least three browser sessions at once, including one that disconnects mid-round.

Start with Phase 1: set up the project, the homepage and shared layout, then port Biro Fight first since it needs no backend. Show me the result before moving on.
