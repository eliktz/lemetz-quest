/**
 * Full-playthrough E2E driver for Lemetz Quest.
 *
 * Usage: open http://localhost:5199 (fresh page, on the title screen, ideally after
 * localStorage.clear()), paste this whole file into the browser console (or eval it via
 * browser automation), then poll `window.__e2elog` until it ends with a DONE line.
 * Every line should read "PASS ..."; see docs/TESTING.md for the checkpoint table.
 *
 * Input model (single-tap era): a click on a hotspot/actor OPENS THE VERB COIN;
 * `act(x, y, verb)` clicks the target and then the verb button via state().coinAt.
 * Exits and item-on-target stay single-click.
 *
 * Click coordinates are tied to current room geometry — update them if rooms change.
 */
(() => {
  if (!window.__t) return 'test api not ready';
  const t = window.__t;
  const log = [];
  window.__e2elog = log;
  const L = (m) => log.push(m);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const S = () => t.state();

  // Wait until no script/speech is running and the player stopped moving.
  // Skips dialog lines by clicking a neutral point while a script runs.
  const settled = async (timeoutMs = 40000) => {
    const start = Date.now();
    let lastPos = null;
    let stableSince = Date.now();
    while (Date.now() - start < timeoutMs) {
      const s = S();
      // An open dialog menu is "idle waiting for input", not busy — bail so the
      // caller can pick a choice (otherwise we'd skip-click it for the full timeout).
      if (s.choicesOpen) return true;
      if (s.scriptRunning || s.speaking) {
        t.click(640, 120);
        stableSince = Date.now();
        await sleep(300);
        continue;
      }
      const pos = s.player ? s.player.join(',') : '';
      if (pos !== lastPos) {
        lastPos = pos;
        stableSince = Date.now();
      }
      if (Date.now() - stableSince > 700) return true;
      await sleep(150);
    }
    L('TIMEOUT settle');
    return false;
  };

  const invEnsure = async (open) => {
    for (let i = 0; i < 3; i++) {
      if (S().invOpen === open) return true;
      t.click(1210, 656); // chest button
      await sleep(450);
    }
    L('FAIL invEnsure ' + open);
    return false;
  };

  // Slot math mirrors src/engine/inventory.ts (SLOT=84, right edge 1140).
  const slotXY = (id) => {
    const inv = S().inventory;
    const idx = inv.indexOf(id);
    if (idx < 0) return null;
    const width = Math.max(inv.length, 1) * 84 + 24;
    const x0 = 1140 - width;
    return [x0 + 24 + idx * 84 + 30, 656];
  };

  const selectItem = async (id) => {
    await invEnsure(true);
    const p = slotXY(id);
    if (!p) return L('FAIL no slot for ' + id), false;
    t.click(p[0], p[1]);
    await sleep(450);
    if (S().invSelected !== id) return L('FAIL select ' + id), false;
    return true;
  };

  const combine = async (a, b) => {
    if (!(await selectItem(a))) return;
    const p = slotXY(b);
    if (!p) return L('FAIL no slot for ' + b);
    t.click(p[0], p[1]);
    await settled();
  };

  const useItemOn = async (id, x, y) => {
    if (!(await selectItem(id))) return;
    t.click(x, y);
    await settled(60000);
  };

  // Dialog rows live in a Container -> must locate them via texts().
  const clickChoice = async (substr, waitMs = 15000) => {
    const start = Date.now();
    while (Date.now() - start < waitMs) {
      if (S().choicesOpen) {
        const row = t.texts().find((o) => o.depth >= 1400 && o.text.includes(substr));
        if (row) {
          t.click(row.x - 60, row.y);
          await sleep(500);
          return true;
        }
      }
      await sleep(300);
    }
    L('FAIL choice not found: ' + substr);
    return false;
  };

  const check = (name, cond) => L((cond ? 'PASS ' : 'FAIL ') + name);

  // Tap a hotspot/actor (coin opens), then tap the verb button on the coin.
  // Diamond layout: look top, use left, talk right, walk bottom (see verbcoin.ts).
  const VERB_OFFSET = { look: [0, -104], use: [-116, 0], talk: [116, 0], walk: [0, 104] };
  const act = async (x, y, verb = 'use') => {
    t.click(x, y);
    const start = Date.now();
    while (Date.now() - start < 4000 && !S().coinOpen) await sleep(120);
    if (!S().coinOpen) return L('FAIL coin did not open at ' + x + ',' + y), false;
    const at = S().coinAt;
    const [dx, dy] = VERB_OFFSET[verb];
    t.click(at[0] + dx, at[1] + dy);
    await sleep(250);
    return true;
  };

  window.__e2e = (async () => {
    await sleep(1500);
    t.click(640, 560); // "הרפתקה חדשה" (resets state)
    await sleep(1200);
    check('room started', S().scenes.includes('Room'));
    await settled();
    check('intro done', S().flags.intro_done === true);

    await act(650, 450, 'use'); await settled(); // toybox
    check('flashlight', S().inventory.includes('flashlight'));

    await invEnsure(false);
    await act(1100, 400, 'use'); await settled(); // TV / remote
    check('batteries', S().inventory.includes('batteries'));

    await combine('flashlight', 'batteries');
    check('flashlight_working', S().inventory.includes('flashlight_working'));

    await useItemOn('flashlight_working', 180, 520); // under the bed
    check('red_sock', S().inventory.includes('red_sock'));
    check('fur_tuft', S().inventory.includes('fur_tuft'));

    await invEnsure(false);
    await act(560, 300, 'use'); await settled(); // drawing in the window -> crayon
    check('red_crayon', S().inventory.includes('red_crayon'));

    await invEnsure(false);
    t.click(1255, 550); await sleep(1500); await settled(); // right-edge exit
    check('in kitchen', S().room === 'kitchen');

    await act(700, 640, 'look'); await settled(); // footprints
    check('saw_footprints', S().flags.saw_footprints === true);

    await act(770, 250, 'use'); await settled(60000); // wall phone -> Savta
    check('talked_savta', S().flags.talked_savta === true);

    t.click(1130, 400); await sleep(1500); await settled(); // balcony door
    check('in balcony', S().room === 'balcony');

    await act(490, 450, 'use'); await settled(); // laundry basket
    check('white_sock', S().inventory.includes('white_sock'));

    await combine('red_crayon', 'white_sock');
    check('colored_sock', S().inventory.includes('colored_sock'));

    await combine('red_sock', 'colored_sock');
    check('sock_pair', S().inventory.includes('sock_pair'));

    await useItemOn('sock_pair', 250, 500); // the machine -> sneeze
    await sleep(1500); await settled(60000);
    check('drum open', S().room === 'balcony_open');
    await settled();

    await act(470, 590, 'talk'); // talk to the Lemetz (includes walk time)
    await clickChoice('מה תרצה');
    await settled();
    check('lemetz_want', S().flags.lemetz_want === true);
    await clickChoice('להציע לו');
    await settled(120000);
    await sleep(2000);
    await settled(120000); // finale in the bedroom
    await sleep(2000);

    const fin = S();
    check('traded', fin.flags.traded === true);
    check('win scene', fin.scenes.includes('Win'));
    L('DONE inv=' + JSON.stringify(fin.inventory) + ' room=' + fin.room);
    return log;
  })();
  return 'e2e started — poll window.__e2elog';
})();
