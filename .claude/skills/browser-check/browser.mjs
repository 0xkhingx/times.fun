// Headless Chrome at phone size, driven over the DevTools protocol. No dependencies: needs Node 22+ and Chrome.
// See SKILL.md in this folder for when and how to use it.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// shortcut: Windows default path only; set CHROME_PATH on another machine.
/** Where a failed check leaves a picture of the screen it failed on (.factory is ignored by git). */
export const FAILED = '.factory/checks/failed.png';

const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';

/**
 * Start Chrome and return helpers bound to one 360x640 tab. Always call close() when done.
 * The whole script is stopped after `limitMs`, so a check that hangs fails instead of running forever.
 */
export async function open(limitMs = 240000) {
  rmSync(FAILED, { force: true }); // a picture from an earlier run must not be read as this one's
  let keep = async () => {}; // replaced below, once there is a tab to take a picture of
  setTimeout(async () => {
    console.log(`TIMEOUT: the check ran past ${limitMs / 1000}s and was stopped
NOT ALL PASSED`);
    await keep();
    process.exit(1);
  }, limitMs).unref();
  const profile = mkdtempSync(path.join(tmpdir(), 'browser-check-'));
  // port 0: Chrome picks a free port and writes it to a file, so two checks never share a browser
  const chrome = spawn(CHROME, ['--headless=new', ...(process.env.CI ? ['--no-sandbox'] : []), '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank']); // hosted CI runners block Chrome's sandbox
  // keep what Chrome says and whether it died, so a failed start explains itself
  let said = '', died = null;
  chrome.stderr.on('data', (d) => (said = (said + d).slice(-600)));
  chrome.on('error', (e) => (died = e.message));
  chrome.on('exit', (code, signal) => (died ??= `exited with ${code === null ? `signal ${signal}` : `code ${code}`}`));
  let target, port;
  for (let i = 0; i < 120 && !target && !died; i++) {
    await sleep(250);
    try {
      port = readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split(/\s/)[0];
    } catch {
      continue; // Chrome has not written it yet
    }
    target = await fetch(`http://127.0.0.1:${port}/json`)
      .then((r) => r.json())
      .then((t) => t.find((x) => x.type === 'page'))
      .catch(() => undefined);
  }
  if (!target) {
    chrome.kill();
    throw new Error(`Chrome did not give a debugging port. Path: ${CHROME} (set CHROME_PATH to change it). ${died ?? 'Still running after 30s.'} Chrome said: ${said.trim() || 'nothing'}`);
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const waiting = new Map();
  const warnings = []; // every console.warn and console.error the page makes
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) waiting.get(d.id)?.(d);
    if (d.method === 'Runtime.consoleAPICalled' && ['warning', 'error'].includes(d.params.type)) warnings.push(d.params.args.map((a) => a.value ?? a.description).join(' '));
  };
  const send = (method, params = {}) =>
    new Promise((res) => {
      waiting.set(++id, res);
      ws.send(JSON.stringify({ id, method, params }));
    });
  /** Run JavaScript in the page and return its value. */
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.result.exceptionDetails) throw new Error(`${expression} -> ${r.result.exceptionDetails.exception?.description ?? 'threw'}`);
    return r.result.result.value;
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 2, mobile: true });

  // A check that fails keeps its evidence here, once, so no check script has to remember to (it was forgotten three times).
  keep = async () => {
    try {
      mkdirSync(path.dirname(FAILED), { recursive: true });
      let timer; // a hung Chrome must not stop the check from ending, and a quick answer must not wait for the timer
      const r = await Promise.race([send('Page.captureScreenshot', { format: 'png' }), new Promise((res) => (timer = setTimeout(res, 5000)))]);
      clearTimeout(timer);
      if (!r) return console.log('No picture of the failing screen: Chrome did not answer.');
      writeFileSync(FAILED, Buffer.from(r.result.data, 'base64'));
      console.log(`Failing screen saved to ${FAILED}`);
    } catch (e) {
      console.log(`No picture of the failing screen: ${e.message}`);
    }
  };
  // A check script that throws without catching still fails loudly and still keeps its picture.
  process.once('uncaughtException', async (e) => {
    console.log(`ERROR ${e?.stack ?? e}
NOT ALL PASSED`);
    await keep();
    process.exit(1);
  });

  return {
    send,
    ev,
    warnings,
    /** Go to a URL and wait until `ready` (a JS expression) is true. */
    async goto(url, ready = 'document.readyState === "complete"') {
      await send('Page.navigate', { url });
      for (let i = 0; i < 80; i++) {
        await sleep(250);
        if (await ev(`!!(${ready})`).catch(() => false)) return sleep(400);
      }
      throw new Error(`${url} never became ready: ${ready}`);
    },
    /** A real mouse drag in page coordinates, which the page sees as pointer events. */
    async drag(from, to) {
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...from, button: 'left', buttons: 1, clickCount: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...to, button: 'left', buttons: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...to, button: 'left', clickCount: 1 });
      await sleep(300);
    },
    /** Open the same site in a second tab. Returns a function that closes it. */
    async secondTab(url) {
      const t = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' }).then((r) => r.json());
      await sleep(5000);
      return () => fetch(`http://127.0.0.1:${port}/json/close/${t.id}`);
    },
    /** Run a script before the page's own code on every later load, for example to make storage throw. */
    beforeLoad: (source) => send('Page.addScriptToEvaluateOnNewDocument', { source }),
    async screenshot(file) {
      writeFileSync(file, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
    },
    /** Call after done(): a check that did not pass leaves a picture of its last screen at FAILED before the browser goes. */
    async close() {
      if (process.exitCode) await keep();
      ws.close();
      chrome.kill();
    },
  };
}

/** Collects one PASS or FAIL line per acceptance criterion, each with the value that was observed. */
export function checklist() {
  const results = [];
  const api = {
    check(name, got, want) {
      const ok = JSON.stringify(got) === JSON.stringify(want);
      results.push(ok);
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      observed ${JSON.stringify(got)}${ok ? '' : `, expected ${JSON.stringify(want)}`}`);
    },
    /**
     * Like check, but for a value that settles a moment after an action (a reload, a second tab closing):
     * calls `read` until it gives `want` or `seconds` run out, then records what it last saw.
     */
    async eventually(name, read, want, seconds = 5) {
      // a read can throw while the page is still reloading: that is "not yet", not a failure
      const tryRead = () => read().catch((e) => `read failed: ${e.message}`);
      let got = await tryRead();
      for (let i = 0; i < seconds * 4 && JSON.stringify(got) !== JSON.stringify(want); i++) {
        await sleep(250);
        got = await tryRead();
      }
      api.check(name, got, want);
    },
    /** Print the verdict and set the exit code. A check that threw counts as a failure. */
    done(error) {
      if (error) console.log(`ERROR ${error.message}`);
      const ok = !error && results.length > 0 && results.every(Boolean);
      console.log(ok ? `ALL ${results.length} PASS` : 'NOT ALL PASSED');
      process.exitCode = ok ? 0 : 1;
    },
  };
  return api;
}

/** Helpers for Biro Fight. */
export function biro(b, base) {
  const GO = `document.querySelector('[data-game] [class*="overlay"] button[class*="go"]')`;
  const button = (label) => `[...document.querySelectorAll('[data-game] button')].find((x) => x.textContent.trim() === ${JSON.stringify(label)})`;
  const status = () => b.ev(`document.querySelector('[data-game] [aria-live]').textContent`);
  const card = async (seconds) => {
    for (let i = 0; i < seconds * 4; i++) {
      if (await b.ev(`!!(${GO}) && !(${GO}).disabled`)) return;
      await sleep(250);
    }
    throw new Error(`no card with a button appeared within ${seconds}s`);
  };
  // drag from the blue biro's starting point; the biro flies the opposite way to the pull
  const pull = async (dx) => {
    const r = await b.ev(`(() => { const r = document.querySelector('[data-game] canvas').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
    const k = Math.min(r.w / 680, r.h / 400);
    const at = (wx, wy) => ({ x: r.x + (r.w - 680 * k) / 2 + wx * k, y: r.y + (r.h - 400 * k) / 2 + wy * k });
    // A round starts the biro up to 50px above or below the middle and tilted, so one fixed point can miss it.
    // The game answers a miss with "Touch your own biro first": try the next point until a press lands.
    for (const y of [200, 165, 235, 135, 265]) {
      const before = await status();
      await b.drag(at(178, y), at(178 + dx, y));
      const after = await status();
      if (/^Touch /.test(after)) continue;
      if (after !== before) return;
    }
    throw new Error(`no flick registered; the status is "${await status()}". Is it the blue biro's turn?`);
  };
  return {
    status,
    /** Load the game and wait until its engine is ready. */
    load: () => b.goto(`${base}/biro-fight`, `(${GO}) && !(${GO}).disabled`),
    /** Tap a button on the page by its exact label, such as "2 Players" or "Share". */
    async tap(label) {
      await b.ev(`(${button(label)}).click()`);
      await sleep(300);
    },
    /** Tap the big card button `times` times. vs Computer needs 3 to reach play, 2 Players needs 4. */
    async press(times) {
      for (let i = 0; i < times; i++) {
        await card(10);
        await b.ev(`(${GO}).click()`);
        await sleep(400);
      }
      if (await b.ev(`!!(${GO})`)) throw new Error(`a card is still showing after ${times} presses`);
    },
    /** One gentle flick of the blue biro, on a 680x400 desk drawn to fit the canvas. Throws if the game refused the touch or did not react. */
    flick: () => pull(-40),
    /**
     * Lose a whole match on purpose: flick the blue biro off its own side of the desk three times.
     * Call after press() has reached play. Returns the text of the end card.
     * There is no helper for winning: a win depends on the physics and cannot be scripted reliably.
     */
    async loseMatch() {
      for (let round = 1; round <= 3; round++) {
        await pull(130);
        await card(30);
        if (round < 3) await this.press(1);
      }
      return b.ev(`document.querySelector('[data-game] [class*="overlay"]').innerText`);
    },
    saved: (key) => b.ev(`JSON.parse(localStorage.getItem(${JSON.stringify(key)}))`),
    save: (key, value) => b.ev(`localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(JSON.stringify(value))})`),
  };
}
