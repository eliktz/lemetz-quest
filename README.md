# למץ קווסט: ליל השוקו הגדול — Lemetz Quest: The Great Choco Night

A classic LucasArts-style point-and-click adventure starring **Yonatan (יונתן)** and his best
friend **Panda (פנדה)** — in Hebrew, with a Curse-of-Monkey-Island painted look and a
verb-coin interface.

It's the sacred weekly Choco & Movie Night, but the chocolate jar has vanished. The trail of
tiny purple footprints leads to the service balcony, where the washing machine is glowing
purple and definitely not on a normal wash cycle...

![Title](design/screenshots/title.png)
![Verb coin](design/screenshots/verbcoin.png)

## Play

```bash
npm install
npm run dev
```

Open http://localhost:5199 — best in Chrome/Safari, fullscreen. ~10–15 minutes of play.

## Controls

| Action | How |
|---|---|
| Walk | Click the floor |
| Interact | Quick click on a hotspot (smart default verb) |
| Verb coin | **Click & hold** on a hotspot → ✋ use · 👁 look · 💬 talk |
| Look shortcut | Right-click a hotspot |
| Inventory | 🎒 button (bottom-right) or `I` — click an item, then click a target; item-on-item combines |
| Skip line | Click anywhere / `Esc` |
| Hints | Talk to Panda. Keep asking — he escalates until it's basically spoilers |
| Mute | 🔊 button (top-left) |

Progress saves automatically (localStorage) — "המשך מאיפה שהפסקנו" on the title screen.

## Stuck? (spoiler-free nudges)

1. Movie night needs light where it's darkest.
2. Panda guards the remote for a reason.
3. Savta Mira knows everything about Lemetzim. Answer the phone.
4. The washing machine has a strict door policy. Read the sign, check the laundry.
5. Your own drawing in the bedroom is the answer. Crayons are magic.

## Development

```bash
npm run dev        # dev server on :5199
npm run typecheck  # strict TS check
npm run build      # production build (tsc + vite)
npm run preview    # serve the built game (or host dist/ anywhere static)
```

See `CLAUDE.md` for architecture and `design/GAME_DESIGN.md` for the full design doc
(story, rooms, puzzle chain, cast). Art is AI-generated — prompts and seeds live in
`tools/art_manifest.json`; regenerate any asset by deleting its file under
`public/assets/img/` and running `python3 tools/generate_art.py`.

## Credits

- Music: "Island Meet and Greet", "Monkeys Spinning Monkeys" — Kevin MacLeod
  (incompetech.com), licensed under [CC-BY 4.0](http://creativecommons.org/licenses/by/4.0/).
- Sound effects: [Kenney](https://kenney.nl) Interface Sounds / UI Audio packs (CC0).
- Font: [Fredoka](https://fonts.google.com/specimen/Fredoka) + Varela Round (SIL OFL 1.1).
- Backgrounds & sprites: generated with Z-Image-Turbo (HuggingFace) and FLUX (pollinations.ai).
- Engine: [Phaser 3](https://phaser.io) + TypeScript + Vite. Custom adventure layer written for this game.
- Inspired by the LucasArts classics — The Curse of Monkey Island and Day of the Tentacle.

Personal, non-commercial family project.
