# Lemetz Quest: The Great Choco Night — למץ קווסט: ליל השוקו הגדול

Classic LucasArts-style point-and-click adventure. Curse of Monkey Island painted look,
verb-coin interface, Hebrew dialog, family audience. Base game: 3 rooms, one puzzle chain,
~10–15 minutes of play.

## Premise

It's the sacred weekly Choco & Movie Night at Yonatan's house, but the chocolate-spread jar
has vanished from the kitchen — leaving tiny purple chocolate-smeared footprints, one tuft of
purple fur, and a Panda covered in suspicious crumbs who swears his innocence a little too
loudly. The trail leads through the kitchen to the service balcony, where the washing machine
is rumbling, glowing purple, and definitely not on a normal wash cycle. The culprit: the
**Lemetz** — the legendary household creature who steals exactly one sock from every pair, and
has apparently upgraded to chocolate ("chocolate smells like a hug"). He's not a villain —
he's lonely.

## Cast

- **Yonatan (יונתן)** — cheerful ~5-year-old, short brown hair, orange t-shirt, blue shorts. The player.
- **Panda (פנדה)** — talking, lazy, food-loving panda. Comic sidekick, hint system, and Suspect #1.
  Stationed per room (beanbag → hugging the fridge → laundry basket). Escalating 3-tier hints per puzzle step.
- **Savta Mira (סבתא מירה)** — voice-only on the kitchen wall phone. Delivers the Lemetz lore and the
  matching-pair rule. "A Savta always has backup."
- **The Lemetz (הלמץ)** — small, round, plum-purple, huge apologetic eyes, sock over one ear.
- **The Washing Machine** — semi-NPC portal. Hand-scrawled sign: "הכניסו זוג גרביים תואם. בלי לרמות. — ההנהלה".

## Rooms

1. **bedroom — החדר של יונתן.** Warm evening kid's bedroom: bunk bed leaning cartoonishly, blanket
   fort with fairy lights, CRT TV + beanbag with Panda, toy box avalanche, drawing table with a pinned
   crayon drawing of a happy matching pair of red socks (the telegraphed clue), ominous darkness under
   the bed, window to Israeli dusk with solar heaters and a faint purple glow from the balcony side.
2. **kitchen — המטבח.** Israeli family kitchen at night: fridge with alphabet magnets, the clean circle
   in the crumbs where the jar stood (museum-heist lighting), purple footprints climbing the counter
   toward the balcony door leaking purple glow, ringing yellow wall phone, too-high cookie jar.
3. **balcony — מרפסת השירות.** The masterpiece: moonlit laundry room, laundry lines with lonely single
   socks, and the old washing machine rumbling and leaking swirling purple light from its porthole.
   When opened: a fairy-lit nest of stolen single socks with the chocolate jar enthroned.

## Items

| id | Hebrew | Notes |
|---|---|---|
| flashlight | פנס | Dead, in toy box. + batteries → working flashlight |
| batteries | בטריות מהשלט | Popped from the TV remote over Panda's protest ("BORROWING ONLY!") |
| red_sock | גרב הכבוד המסריח | Under the bed (needs light). Half the "pair"; the Lemetz's trade prize |
| fur_tuft | פקעת פרווה סגולה | Under the bed; clears Panda, confirms the Lemetz |
| red_crayon | עפרון צבע אדום | Drawing table, under the pinned matching-pair drawing |
| white_sock | גרב לבן בודד | Laundry basket mountain |
| sock_pair | זוג תואם (אם מצמצמים) | white sock + crayon → "more-or-less red sock", + red sock → the pair |
| choco_jar | צנצנת השוקולד | The treasure; one mysterious bite already missing |

## Puzzle chain (canonical walkthrough)

1. Intro cutscene (bedroom): jar missing, Panda's crumbs, Lemetz legend. Kitchen unlocked.
2. Look under bed → too dark, something "smells loudly".
3. Toy box → dead flashlight.
4. Use remote → batteries (Panda protest gag). Combine → working flashlight.
5. Use flashlight under bed → red sock + purple fur tuft (clears Panda).
6. Drawing table → red crayon; the pinned drawing telegraphs the solution.
7. Kitchen: look at footprints (unlocks balcony door), phone rings → Savta Mira lore.
8. Balcony: machine sign demands a matching pair; laundry basket → white sock.
9. Use socks on machine slot → "NOT A PAIR. NICE TRY." (fair failure teaching the rule).
10. Crayon on white sock → "more-or-less red sock"; combine with red sock → the pair.
11. Pair on slot → machine sneezes the drum open (and the pair back out). Angelic choir ("that's me, I do the choir" — Panda).
12. Talk to Lemetz → trade: the pair (with the Sock of Glory) for the jar.
13. Win: movie night with the Lemetz adopted; Panda confesses the bite ("quality control"); batteries back in remote; Savta calls — she's bringing a spare jar.

## Hint system

Panda, 3 escalating tiers per active puzzle step, tiers keyed to game flags. Tier 3 is
near-explicit with a theatrical sigh ("גם דוב היה מבין את זה. ואני, תזכורת, דוב").

## Interface

- MI3 verb coin: hold-click (~300ms) on a hotspot opens the coin (✋ use/take, 👁 look, 💬 talk/taste);
  drag to icon, release to act; release elsewhere cancels. Sticky mode for kids: coin stays open on release.
- Quick click on hotspot = default verb. Right-click = look. Click floor = walk.
- Inventory: chest button → bar; click item to attach to cursor; click target to use; item-on-item combines.
- Hotspot name (Hebrew) follows the cursor.

## Signature lines (tone reference)

- פנדה: יונתן, יש לנו מצב חירום. מצב חירום מסוג שוקולד.
- פנדה: אני נשבע שלא אכלתי אותה. טוב, ליקקתי. טוב, ביס אחד. ביס של בדיקת איכות. זה מקצוע!
- מכונת הכביסה: זוג. גרביים. לא. תואם. נחמד שניסיתם... אפצ'יייי!!
- הלמץ: לקחתי את השוקולד כי הוא מריח כמו חיבוק.
- פנדה: חוק הבית — מי שמחזיק שוקולד ביד הוא אוטומטית משפחה. זאת לא רגשנות, זאת מדיניות.

## Asset credits

- Music: "Island Meet and Greet", "Monkeys Spinning Monkeys" — Kevin MacLeod (incompetech.com),
  CC-BY 4.0. Attribution required (kept in README).
- SFX: Kenney Interface Sounds / UI Audio packs (kenney.nl), CC0.
- Font: Fredoka (Google Fonts, OFL 1.1) — full Hebrew coverage; fallback Varela Round.
- Backgrounds/sprites: AI-generated (Z-Image-Turbo via HuggingFace) — prompts + seeds in tools/art_manifest.json.
