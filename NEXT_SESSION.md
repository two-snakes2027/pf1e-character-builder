# NEXT SESSION — Pathfinder 1E Character Builder

**Updated 2026-12-23, end of the second session.** Read this top section first. Where anything
below disagrees with it (build stamp, git head, test counts), this section is right.

> **2027-01-01, newest: class features name the sorcerer's bloodline powers (`c25f763`), live build
> `92233193ae90`. Not yet confirmed by the owner.**

> **2027-01-01, earlier: the Arduin button did nothing on saved characters; fixed (`36a8f6f`), live build
> `ef50483ae847`. Not yet confirmed by the owner.**

> **2027-01-01, earlier: "Roll Arduin" in the Builder is committed (`65a8fdc`) and deployed. Live build
> `7642657aa8b8`** (top entry of `CHANGES.md`). No restart. Charts come from the game's `/api/arduin_charts`.
> **Not tried:** a signed-in roll on the live site.

> **2027-01-01, earlier: human favored class bonuses are committed (`af452b6`) and deployed. Live build
> `4919bfc4a0f3`** (top entry of `CHANGES.md`). No restart. **Not tried:** signed-in use, a real PDF, and most
> classes on screen. Server backups: `/opt/pf1cb/backups/pre-humanfcb_20270101.tar.gz` and
> `pf1cb_data_pre-humanfcb_20270101.json`. The blocks below are older.

> **2027-01-01, after the block below: the Rogue Minor/Major Magic picker fix (`42d1377`) is deployed. Live
> build is now `fd480902de62`.** No restart. Server backups: `/opt/pf1cb/backups/pre-roguemagic_20270101.tar.gz`
> and `pf1cb_data_pre-roguemagic_20270101.json`.

> **HANDOFF 2027-01-01 (newest): subdomains, elemental/focused schools and the eidolon are committed
> (`daf50f4`), pushed and deployed. Live build `9ebdf5f1fd80`.** No restart. Server files matched the repo. Seen
> on the live page signed out only. **Not tried:** signed-in use, and the page breaks of the new sections in a
> real PDF. Server backups: `/opt/pf1cb/backups/pre-eidolon_20270101.tar.gz` and
> `pf1cb_data_pre-eidolon_20270101.json`. Details and judgment calls: top entry of `CHANGES.md`.
> `js/data/choices.js` is generated: rebuild with `python3 -I tools/import_psrd_choices.py backups/psrd_20270101`.
> When uploading from this Mac, set `COPYFILE_DISABLE=1` (earlier uploads left `._*` files on the server).

> **HANDOFF 2027-01-01 (earlier): the class list is finished, committed and deployed. Live build `110894c6e679`.**
> No restart; all 24 served files matched the repo. Opened on the live page signed out only. Server backups:
> `/opt/pf1cb/backups/pre-classlist_20270101.tar.gz` and `pf1cb_data_pre-classlist_20270101.json`. What is left
> is in `STILL_TO_DO.md`. The block below is older where it says work is half done or uncommitted.

> **HANDOFF 2027-01-01: build for the Riddle of Steel party. Start here.**
> - **The list:** `STILL_TO_DO.md`. The party: Bill barbarian (Laaar), Jeff fighter (Testikles), Stef
>   alchemist (Brock Brewerman), Scott bard, Roger sorcerer, Irwin and Jason druids, Roy monk or bard, James
>   barbarian or ranger. **No class is deferred** (owner, 2027-01-01): any level-up may add a new class.
> - **Not committed, not deployed:** armor check penalty now applies to Acrobatics and Fly through Dance (top
>   entry of `CHANGES.md`).
> - **All-class work is half done and uncommitted** (top entry of `CHANGES.md`). What is left and the rules
>   already checked: `~/Library/Application Support/Claude/side-session-notes/local_17cd5d55-4ed4-4b64-912e-ae4bf3a66981/builder_all_classes_handoff.md`.
> - **Next:** the "gaps by class" table is finished. The owner picks what follows from `STILL_TO_DO.md`, and
>   says when to commit and deploy. Items 1, 2 and 3 and the two bloodline bonuses are done, committed and
>   deployed.
> - **All the "gaps by class" rows are done, and Bardic Knowledge now counts** (top five entries of
>   `CHANGES.md`): committed, pushed and **deployed 2027-01-01** (no restart). All 26 served files matched the
>   repo. Seen on the live page signed out only. Server backups: `/opt/pf1cb/backups/pre-classrows_20270101.tar.gz`
>   and `pf1cb_data_pre-classrows_20270101.json`.
> - **Not covered:** natural attacks from Animal Fury, Beast Totem, bloodline claws and Tentacle; Feral
>   Mutagen claws in wild shape. The Sorcerer rules text under Class Choices still names the banned spells.
> - **State:** live build `f1045accf1e4`. Nothing new that day has been tried signed in.
> - **Local check:** the preview server cannot read `~/Documents`; copy `character_builder.html`, `js`,
>   `css` to the scratchpad and serve that (a `python3 -I -c` server
>   that does `os.chdir` to the copy first; `http.server --directory` fails from `~/Documents`).
> - **Deploy:** not the `rsync` written below; see "Deploying" further down (back up, then tar over ssh,
>   restart `pf1cb` only if `server.js` changed). Auto mode blocked this upload until the owner added an
>   `autoMode` entry for the server to `~/.claude/settings.json` on 2027-01-01.
> - **Ruled 2027-01-01:** a banned bloodline bonus spell gets a substitute (Identify: Comprehend Languages,
>   Invisibility: Blur, Fly: Haste; Sorcerer picks made by the session, the owner may change them).
> - **Ruled 2027-01-01:** the three substitute spells are fine. **Not tried signed in:** the new power text and
>   the DM override.
> - Ask before downloading the PSRD-Data rules databases again.

> **Live build is `8fd2e1895611`, 2027-01-01:** class powers and bloodlines read in full (top entry of
> `CHANGES.md`). Deployed (no restart) and committed. Checked on the live page signed out only; signed-in use
> was not tried. This replaces the build stamps below.

> **Live build is `184a398194f7`, 2027-01-01:** illegal picks are blocked and the DM may override (top entry
> of `CHANGES.md`). Deployed (no restart), committed and pushed. Seen on the live page signed out only; a
> real DM sign-in was not tried. This replaces the build stamps below.

> **Live build is `1181f07a4192`, 2027-01-01:** traits are limited to two (more from Additional Traits or
> Arduin; the DM may go over), and "PDF sheet" prints a laid-out character sheet (top two entries of
> `CHANGES.md`). Deployed (no restart), committed and pushed. Both seen on the live page signed out only; the
> DM override and the live print dialog were not tried. This replaces the build stamps below.

> **Live build is `930649bce877`, 2027-01-01:** extra languages are counted and limited (INT, Linguistics,
> Cosmopolitan, Guileful Polyglot; the DM may go over), and a trained-only skill with no ranks greys only its
> name and total (top two entries of `CHANGES.md`). Deployed (no restart), committed and pushed. Not tried
> signed in or in print. This replaces the build stamps below.

> **Live build is `5ec6f12896c4`, 2027-01-01:** Acheronian, Atlantean and Lemurian can be learned, marked "no
> longer spoken" and not offered as native; Howard is the authority on spelling (top entry of `CHANGES.md`).
> Deployed (no restart) and committed. Not tried signed in or in print. This replaces the build stamps below.

> **Live build is `6c75e07c7640`, 2026-12-28:** the feats "qualify" filter hides more unmet feats (top entry
> of `CHANGES.md`). Deployed (no restart), committed and pushed. Not tried on the live page or signed in.
> This replaces the build stamps below.

> **Live build is `1c9d0df350a9`, 2026-12-28:** feats have a "qualify" filter, prerequisite chains and full
> descriptions (top entry of `CHANGES.md`). Deployed (no restart), committed and pushed. Not tried signed in
> or in print. This replaces the build stamps below.

> **Live build is `c28e34ad1506`, 2026-12-28:** a Luck box, filled from the pregame roll or typed in (top
> entry of `CHANGES.md`). Deployed (no restart) and committed. Not tried signed in on the live site. This
> replaces the build stamps below.

> **Live build is `a517bbea616a`, 2026-12-27:** the homeland's language and Nemedian come free to everyone (top
> entry of `CHANGES.md`). Deployed (no restart). Seen working on the live page, not tried signed in. This
> replaces the build stamps below.

> **Live build is `290a7d992640`, 2026-12-26:** APG class archetypes (top entry of `CHANGES.md`). Deployed
> (no restart), committed and pushed. Not tried signed in on the live site or in print. This replaces the
> build stamps below.

> **Live build is `92eaacc0a9f7`, 2026-12-26:** class skills from domains, traits, Survivalist and the Arcane
> bloodline (top entry of `CHANGES.md`). Deployed (no restart), committed and pushed. Not tried signed in on
> the live site. This replaces the build stamps below.

> **Live build is `01df048c4520`, 2026-12-26:** kingdom languages, a required native language, no "Common",
> and free Nemedian for imported characters (top entry of `CHANGES.md`). Deployed (no restart), committed and
> pushed. Not tried signed in on the live site. This replaces the build stamps below.

> **Live build is `c4eda3615b69`, 2026-12-24:** no spending more skill ranks than the character has,
> and the DM's list now shows every character saved on the server, labelled with its owner (top two
> entries of `CHANGES.md`). Deployed (no restart), committed and pushed. An import reaches the DM only after the player
> presses Save. Not tried with a real sign-in. This replaces the build stamps below.

> **Live build is `b0297d0e9d71`, 2026-12-23:** a skill takes no more ranks than the character's level
> (top entry of `CHANGES.md`). Deployed (no restart), committed and pushed. The total ranks spent is still
> only warned about. This replaces the build stamps below.

> **Live build is `85bf038a3952`, 2026-12-23:** a magic item's effect opens in a pop-up instead of a
> two-row box (top entry of `CHANGES.md`). Deployed (no restart), committed and pushed. Print not looked
> at. This replaces the build stamps below.

> **Live build is `6aeaeef2cf8a`, 2026-12-23:** the DM can move items off a sheet into "Items with
> undiscovered effects" (was "Mysteries") and tick effects to show them (top entry of `CHANGES.md`).
> Deployed with a `pf1cb` restart, committed and pushed. Not tried with a real sign-in or in print.
> Weapons stay in the weapon table; armor and shields cannot be moved. This replaces the build stamps below.

> **Live build is `266b2556ec8e`, 2026-12-23:** magic scan run on 42 unjudged items (top entry of
> `CHANGES.md`): one new magical item, two uncertain. Deployed (no restart), committed and pushed. Saved
> builds are unchanged; only later imports see it. This replaces the build stamps below.

> **Live build is `5c19fcc074bf`, 2026-12-23:** hidden magic items with clues the DM reveals (top entry of
> `CHANGES.md`). Deployed with a `pf1cb` restart, committed and pushed. Not tried with a real sign-in or in
> print. The three approved items are in `~/Documents/Reunion2027_MainGame/DM_ITEMS.md`, not yet typed into
> the Builder. This replaces the build stamps below.

> **Live build is `4b1b10eb9ade`, 2026-12-23:** six spells are greyed out for players (top entry of
> `CHANGES.md`, which also lists what the owner chose to leave allowed). Deployed, committed and pushed. Not
> tried with a real sign-in. This replaces the build stamps below.

> **Live build is `e897996ae361`, 2026-12-23:** a Druid, Cleric, Paladin or Ranger's "+ Add spell" pick now
> fills a slot (top entry of `CHANGES.md`). Deployed, committed and pushed. Not tried signed in on the live
> site. This replaces the build stamp in the block below.

> **Live build is `d1de8b1ae06c`, 2026-12-23: the spell picker and per-level spell counts are DEPLOYED, committed
> and pushed** (top two entries of `CHANGES.md`). Served files match local. Not tried signed in on the live site.

> Earlier build `7409dc7af421`, 2026-12-23. Sword, score flag, Arduin double count and the two story
> corrections are done. If anyone else is chosen, read their story and add to `js/data/lost_items.js`.

**Trait picker deployed** (top entry of `CHANGES.md`). Open idea: a Roll button for Arduin (the dialog cannot roll).

**Story check done for the three chosen (Stef = Brock, Bill = Laaar, Jeff = Testikles), 2026-12-23.** All three stories read in full. No magic item lost at capture beyond Laaar's two, already in `lost_items.js`; the "Open" line above is closed for these three (still applies if anyone else is chosen). Brock's stale shrine stones and Testikles' doubled token are now left out of the import (`IMPORT_GONE`). **Live build is `c63cea5f68fc`.**

> **Ready for the players, 2026-12-23. Live build is `dc88e45f58e1`.** All 24 captured characters
> import. Pregame weapons that arrived as gear are fixed (top entry of `CHANGES.md`). The owner is
> messaging the group to start importing, so assume players have saved builds from here on.
> Nobody has checked a signed-in import on the live site.

> **Leftover and Monk faults, 2026-12-23: committed (`092a259`) and DEPLOYED. Live build is
> `59841a0d41d7`.** This includes items 7, 14 (forms), 17 and 18, the ten Monk faults and two minor
> ones (top entry of `CHANGES.md`, with undo and the choices made while building).
> Tests: 143 engine, 428 import, 86 server, 130 class table, 19 drafts, 323 level-up, plus mutation
> runs. Browser-checked locally with made-up characters; print view, light theme and the signed-in
> live site not looked at.

> Noticed, not fixed: a light weapon in two hands gets x1.5 STR; bomb-changing discoveries and
> Craft (alchemy)'s class-level bonus are not applied; Deadly Aim is text only; the Swift Foot rage power
> adds no speed; a typed override of Max HP or AC ignores the switches; a non-Monk with Improved
> Unarmed Strike still shows 1d3 nonlethal.

> **Laaar (Barbarian) run, 2026-12-23: twelve faults fixed, committed and DEPLOYED. Live build is
> `ba54565280d7`.** Pushed. Details and what was left alone (class weapon proficiency by name is
> the next one worth fixing): the top entry of `CHANGES.md`.

> **Brock (Alchemist) and Testikles (Fighter) runs, 2026-12-23: fixed and DEPLOYED. Live build is
> `680d58a92da6`.** Seven Brock faults and eight Testikles faults, the top two entries of
> `CHANGES.md`. All suites pass: 143 engine, 417 import, 86 server, 130 class table, 19 drafts,
> 126 level-up, plus mutation runs. Not tried signed in on the live site.
> Seen and left alone: armor training's check penalty cut also applies to a shield or load penalty;
> Skill Focus still needs the skill name typed exactly; no bonus/general split in the feat count;
> an imported hunting bow is gear, not a weapon; bombs have no uses/attack/damage line; mutagen and
> poison resistance are text only; alchemist formula tags at level 4 not checked.

> The Hakim run below is also finished (nine faults, deployed as `a01927ea126f`). The task section,
> build stamps and test counts further down are older than this block.

## NEXT TASK: import Hakim and level them up (owner's request)

Run Michael's character **Hakim** through import and leveling on a local test copy, then report what
works and what breaks. The same run with Dude found nine problems, all fixed and deployed. Do not
fix, deploy or commit anything without the owner's OK.

**State:** live build `e4dc3d139058`, code commit `050e8ee`, pushed. Tests passed: 143 engine,
400 import, 86 server, 130 class table, 19 drafts, 38 level-up, plus mutation runs.

**Hakim, as read from live data on 2026-12-23:** Druid, Hyrkania, captured (archived under
`ts_hist:michael:hakim`), 15 encounters. STR 11, DEX 8, CON 13, INT 13, WIS 16, CHA 15, luck 11.
27 inventory items, 3 pregame spells, no Arduin ability. "wooden-hafted sickle" should import as a
Sickle.

**Worth watching for a Druid (none of this has been checked):**
- Nature bond: does choosing a domain ask which domain? The bloodlines had this gap.
- Prepared spells and orisons (Dude only exercised spells known).
- Wild shape at 4th level, the alignment warning, and the feat count.
- Actually picking feats, spells and skill ranks. Dude's run never did.
- Multiclassing. Also never tried.

**Set up the test copy** (nothing on the live server is written):
1. In a scratch folder, pull only Michael's records, read-only:
   `ssh root@172.234.254.210 'node -' < pull.js > michael.json`, where `pull.js` reads
   `/home/deploy/two-snakes/two_snakes_data.json` and prints only `ts_char:michael` and
   `ts_hist:michael:*`. Never print the whole file: it holds the API key and PINs.
2. Copy `devproxy.js` there and change the `melicious` session user to `michael`.
3. Run the builder: `PF1CB_PORT=8750 PF1CB_DATA=<scratch>/test_builds.json
   PF1CB_TS_ORIGIN=http://127.0.0.1:8741 node server.js`
4. Run the stand-in: `PF1CB_PORT=8750 PF1CB_SNAPSHOT=<scratch>/michael.json node <copy>`
5. Open `http://localhost:8740/stub-login`, then `/builder/`. Clear the `pf1cb:*` character keys in
   localStorage first: drafts from earlier test runs stay in the browser.
6. When done, stop both servers and delete `michael.json`.

**Things that cost time last time:**
- The local `two_snakes_data.json` is from August and the newest backup is empty. Use the live pull.
- `/api/build` never matches between Mac and server (the hash includes full paths). Compare file
  md5s instead.
- "Undo the last level" opens a second confirm box ("Undo it").
- Opening a character must not count as an edit: `render()` draws, `recompute()` is for edits.

**Deployed this session, for reference:** the "saved" status surviving reload, the Sorcerer feat
count, whole-word weapon matching, a spells-known warning, themed input boxes, the import message,
no preselected ability at 4th, and element and dragon type choices (details in `CHANGES.md`).
Still not tried signed in on the live site.

---

## Session of 2026-12-23

**Deployed, later the same day:** five fixes (top entry of `CHANGES.md`), build `5536d2678d5f`. This
replaces the build stamp below. Served files match local; engine, drafts and class table suites pass
against the downloaded bytes. Committed and pushed. Not tried signed in on the live site.

**Then deployed:** import message, level 4 ability, dragon type. **Live build is now `ae9e0099c46f`**,
committed and pushed.

**Then deployed:** the Elemental bloodline's element choice. **Live build is now `e4dc3d139058`**,
committed and pushed. It supersedes the build stamps above.

**Live:** build `ec2a6074521f` · code at `d9cde4f`, pushed · 1 stored character (the owner deleted
their own other imports; nothing to restore).

Shipped (details in `CHANGES.md`, top two entries):
- **Level up** button with undo (`E.levelUp`/`E.undoLevel`); hit point rolls now live per level in
  `ch.track`. `ch.levels` stays one row per class.
- **Riddle character** pick, one per player (`DATA.picks`, `/api/picks`).
- **Class choices** pick-lists (`ch.choices`, `E.choiceSlots`), tab 2.
- Feats 362, spells 584. **Generated files, never hand-edit:** `js/data/choices.js`,
  `feats_extra.js`, `spells_extra.js` (scripts in `tools/`).
- Builds are matched on player + character name, not the Two Snakes key (a slot key deleted builds).
- Import lists **captured characters only** (owner). Cavalier class-skill fix.

**Not verified:** the owner has not reported trying Level up, class choices or the Riddle pick signed
in. Claude only drove them against `devproxy.js`. The pick-list rules text is unproofread; long
entries are cut short and the Draconic dragon table reads as one line.

**Manual by design:** bonus spells and feats from bloodlines, domains, mysteries and patrons are text
only; companions, familiars and eidolons are free text.

**Tests:** `./test.sh` — 136 engine, 394 import, 86 server, 130 class table, 12 drafts, 32 level-up,
plus mutation runs; all passed.

**Regenerating choices** needs `book-cr.db` and `book-apg.db` from github.com/devonjones/PSRD-Data
(branch `release`). The copies used were in a temporary folder; ask the owner before downloading again.

**Deploying:** `rsync` as written below stalls or ships `node_modules/`. What worked: back up on the
box, then `tar --no-xattrs -czf - <changed files> | ssh root@172.234.254.210 'cd /opt/pf1cb && tar
xzf - && chown -R deploy:deploy /opt/pf1cb'`. Restart `pf1cb` only if `server.js` changed.

---

## Session of 2026-09-10 — what changed, in one screen

Five deploys. Everything below was checked at the end of the session, not recalled.

| | | |
|---|---|---|
| (k) | 29 wrong class-table cells across 7 classes, corrected | shipped with (l) |
| (l) | **point buy retired** — imported scores are the scores; the only change is the +1 at 4th | `6f694c524094` |
| (m) | **magic items leave the gear pile** — a curated table, not a pattern match | `199098f5da62` |
| (n) | the scan became `scan_magic.mjs`, incremental and checked in | no deploy needed |
| (o) | **every field editable**, including typed overrides of computed totals | `f48a2fb38b48` |
| (p) | **no unnamed characters**; local drafts scoped to their owner | `f4da6f28194a` |

**Four things to know before touching any of it.**

1. **`js/data/magic_import.js` is GENERATED.** Correct a verdict in `magic_scan.json` and run
   `node scan_magic.mjs --table-only`; editing the generated file is silently reverted. A test
   pins the two together in both directions.
2. **`scan_magic.mjs` cannot spend money without `--run`.** A bare run is a dry run that reports
   what it would send and what it would cost. Default scope is **captured and dead characters
   only** — their loadouts are final — skipping anything already in the ledger.
3. **Overrides are applied LAST in `E.derive`, and that is load-bearing.** Anything earlier feeds
   back into the math and one typed number would rewrite half the sheet. Three tests assert the
   non-leak; `--mutate=nooverride` proves they bite.
4. **`storage.js` husk-sweeping is scoped to the signed-in user and runs after identity is
   known.** Never move that call earlier — an unscoped sweep reaches into whoever used the
   browser last.

**Before you believe a green result in this repo, read trap 10 below.** Five harness
artifacts — results produced by the measuring apparatus rather than the code — happened in a
single day here, and two of them were about to be reported as confirmations.

**Open here:** non-ability Arduin mods are inert (item 6 below) · the write-back of magic verdicts
into Two Snakes is not started, and a new field on an inventory item will NOT survive that game's
`##IDESC##` applier · re-run the scan whenever somebody is captured or killed.

---

## Where it stands

| | |
|---|---|
| **Live** | https://reunion2027-twosnakes.com/builder/ |
| **Build stamp** | `f4da6f28194a` (`GET /api/build`) — moved five times on 2026-09-10: (k)+(l), (m), (o), (p) |
| **Git** | clean and **fully pushed** as of 2026-09-10 (`12acd4e..3fd2c0a`). Read `git rev-parse --short HEAD origin/main` rather than trusting this row. |
| **Remote** | `git@github.com:two-snakes2027/pf1e-character-builder.git` (private) |
| **Tests** | **742** assertions, **24** mutations all proven to fail |
| **Stored characters** | **3** as of 2026-09-10 (was 1) — people are using it; a deploy now interrupts real work |
| **Services** | `two-snakes`, `pf1cb`, `caddy` — all active |

Source of truth is this Mac + GitHub. `/opt/pf1cb` on the VPS is a **deployed copy, not a repo** —
never edit there.

---

## Architecture in one screen

```
reunion2027-twosnakes.com
  /            -> two-snakes  :3000   the game (separate repo, separate deploy)
  /builder/*   -> pf1cb       :8732   this app, prefix stripped by Caddy handle_path
```

**Identity is delegated. This app has no passwords.** `whoAmI()` forwards the caller's cookie to
the game's `/me` and trusts the answer. One login for both; signing out of the game locks the
builder in the same instant. If the game is down the builder fails **closed** (503), never open.

**Import reads the game's `/data/get`**, so the game's own `canRead()` decides what is visible —
a player sees their own `ts_char:` + `ts_hist:` records, the DM sees all, and `ts_apikey` and
every `ts_user:` PIN record are refused. Nothing on this side can widen that.

**Same origin is the whole trick.** It is what lets the `ts_sess` cookie reach both apps.
Consequence: **the builder's own API calls must stay RELATIVE** (`api/me`, not `/api/me`) or they
leave the builder and land next to the game's `/api/chat`.

`js/engine.js` never touches the DOM; `js/ui.js` never computes a rule. That split is what makes
the test suites possible — keep it.

---

## Scope, and why it is where it is

`RIDDLE_OF_STEEL.md` §2 is marked RESOLVED and decides most of it: build a legal 1st, level to
3rd, free multiclassing, **+2 STR / +2 CON** to everyone, ladder **3 → 7**.

- **Levels 1–7 only.** Nothing past 7 exists in the class tables.
- **Spells 0–4 only.** A 7th-level character cannot cast above 4th. This is deliberate, not a gap.
- **Humans only** (owner, locked). The other six Core races are absent, not hidden.
- **Warn, never block.** Illegal choices are reported and permitted. The DM decides.

---

## Open items

1. ~~Four APG class tables are unverified.~~ **CLOSED 2026-09-09 — and it was worse than the
   flag said.** All 12 casting classes were checked cell-for-cell against d20pfsrd *and*
   Archives of Nethys (agreeing everywhere). **29 cells were wrong across seven classes** — three
   of the four flagged ones, plus Cleric, Druid, Bard, Paladin and Ranger, none of which was
   flagged. Witch's tables were correct. See CHANGES (k). `class_table_tests.js` now pins every
   value, so this cannot silently drift again. **DEPLOYED 2026-09-10 22:21 UTC** — the suite
   passes 124/124 when run against the bytes downloaded from production, so the corrected cells
   are live, not merely committed.

   **Verified:** spells/day, spells known, per-level BAB and saves, hit die, skill ranks,
   proficiencies and class skills, for all 12 casting classes, levels 1-7.
   **Not verified:** the `features[]` prose (names and level placement were read, wording was
   not line-checked against the book), and the five non-casting classes — Barbarian, Fighter,
   Monk, Rogue, Cavalier — whose pages were never scraped. Their BAB/save/skill entries have
   never been checked against a source.
2. **Level-1 overwrite gap.** A re-import overwrites the build on file unless that build is a
   *higher level*. A level-1 build carrying feats, skill ranks or armour is overwritten without a
   prompt, because the rule is level-based as specified. Extend to "any real work" if it bites.
3. **Feats and spells are a large working subset** of Core + APG, not the complete lists. Custom
   entries and free text cover the rest.
4. **Weapon matching under-matches on purpose.** A pregame "broad sword" lands in gear with its
   description rather than being assigned a stat block it may not deserve.
5. `pf1cb_access.json` is still in `.gitignore` though the access-code system is gone. Harmless.
8. ~~The magic-item table is a snapshot and the scan is not in the repo.~~ **CLOSED
   2026-09-10 — (n).** `scan_magic.mjs` + `magic_scan.json` are checked in, and the scan is
   incremental: it considers **captured and dead characters only** (their loadouts are final)
   and skips every item already in the ledger. `node scan_magic.mjs` is a **dry run that reports
   the cost and spends nothing**; `--run` spends. Re-judge a bad call with
   `--rescan "<text>" --run`. Run it after a character is captured or killed — the incremental
   cost is cents, not dollars.
9. **Writing the verdicts back into Two Snakes is NOT done.** A new field on an inventory item
   would not survive: the `##IDESC##` applier rebuilds the row as
   `inv[idx]={name,desc,qty,mods}` and drops any fifth key the next time the narrator describes
   that object. Options are the item's `desc` prose, a new global key in `GLOBAL_KEYS`, or
   repairing that applier.
6. **Non-ability Arduin mods are inert.** `E.abilityScores` reads only the six ability keys, so
   Boomer's `maxHp: -2` ("Congenital Analgesia") is imported, listed on the Arduin card, and
   never reaches HP. One live case today. Not fixed — the owner has not asked.
7. **12 of the 38 live Two Snakes characters have no Arduin stored at all** (Hakim, Ziggerdoo,
   Huck Finis, Rango, Brona, Dude, Miscy, Houndog, Mel the Swell, Gorgar, Bitumen, Will Wist).
   The importer carries one whenever it exists — verified on all 26 that have one — so this is a
   gap on the Two Snakes side, not here.

---

## Operations

```bash
./run.sh            # local, port 8732
./test.sh           # all suites + the mutation runs that prove they can fail
node devproxy.js    # local stand-in for Caddy + the game; see below
```

**Deploy** (the exact command used all session):

```bash
rsync -a --exclude 'backups/' --exclude 'pf1cb_data.json*' --exclude 'devproxy.js' \
  --exclude '.git' --exclude '.claude' --exclude '.DS_Store' \
  ./ root@172.234.254.210:/opt/pf1cb/
ssh root@172.234.254.210 'chown -R deploy:deploy /opt/pf1cb && systemctl restart pf1cb'
```

Back up `/opt/pf1cb/pf1cb_data.json` into `/opt/pf1cb/backups/` first when players have work in
it. A restart costs nobody anything — the browser holds the working copy.

**`devproxy.js` is the only honest way to test a change before deploying.** It reproduces the
three things that exist only in production: the `/builder/` prefix being stripped, one shared
origin for the cookie, and `/me` + `/data/get` belonging to the game. Point it at real data with
`PF1CB_SNAPSHOT=/path/to/blob.json`. **Dev only — excluded from every deploy.**

`journalctl -u pf1cb` · `systemctl status pf1cb` · Caddy route in `/etc/caddy/Caddyfile`
(backups: `/etc/caddy/Caddyfile.pre-builder.*`).

---

## Traps this project has already paid for

**Read these before editing. Each one cost real time in the session that wrote this file.**

1. **A tab open across a deploy runs old code.** It imported a character three times with
   all-10 scores and no spells, and saved it twice *hours* after the fix was live. The served
   files were correct throughout. `GET /api/build` + `js/staleguard.js` now catch it, and the
   stamp hashes **every served file** — an HTML-only stamp would have missed it, because the
   stale assets were `ui.js` and `import_twosnakes.js`.

2. **`node --check` is not a completeness check.** A line-numbered edit removed `wireTab2`,
   `renderSkills` and everything between. The file stayed syntactically valid, so the check
   passed while tab 2 was dead. **Assert the functions still exist**, not just that it parses.

3. **A 4-space search string matches inside a 6-space line.** `'    </div>'` occurs inside
   `'      </div>'`. That truncated a card, left a stray `</div>`, closed `<section>` early, and
   dropped four cards *out* of tab 2 while the page still looked plausible. **Move markup by
   matching `<div>` depth, and check every panel's balance afterwards** — and then check the
   *served* page, not just the local file.

4. **Duplicate prevention in the browser only stops one device.** `findByTwoSnakesKey` scans
   localStorage; a laptop and a phone each find nothing and each write a record. The rule is now
   also in the server's PUT handler, which is the one place every device shares.

5. **Diagnose from the user's screen, not from a path you invented.** "Spells are not showing"
   was true — they were on tab 2 while the owner was on tab 1, looking at a card headed
   *Spellcasting* with no spells in it. Two exchanges were spent verifying paths nobody was on.
   **Ask for a screenshot early.**

6. **`ssh host 'cmd'` allocates no TTY** (`nano` → *Error opening terminal*), macOS is **zsh**
   (`read -rsp` is bash and silently yields empty), `sudo -u deploy` **cannot write to /etc**,
   and `printf '%s'` with no newline makes `read` return non-zero, which `set -e` turns into a
   silent exit. All four broke a one-liner handed to the owner. **Test the literal command.**

7. **A flag marks suspicion, not safety — and its absence proves nothing.** Four class tables
   carried `verify: true`; seven were wrong. Cleric and Druid had an invented orison progression
   sitting in plain sight, unflagged, through 564 passing assertions. When you check the flagged
   thing, check its unflagged neighbours by the same method — it costs one more loop iteration.

8. **Verify the instrument, especially when it agrees with you.** Fetching these tables through
   a summarising model returned the Oracle table *shifted three rows down* — i.e. the file's own
   wrong numbers, relabelled onto other levels. Trusting it would have "confirmed" the bug. The
   hand-written replacement parser then had three bugs of its own (dropped literal `0` cells,
   mis-sliced AoN's two-section tables, right-aligned rows with a collapsed trailing cell), each
   producing a plausible wrong answer. **Every one surfaced as a value that made no sense — none
   as an error.** A parser that reports numbers is not a parser that reports *correct* numbers.

9. **Never print a secret.** The DM PIN was leaked into a transcript by `cat`-ing a temp file
   after being careful everywhere else. It has been rotated. Compare secrets by **hash**.

10. **Harness artifacts — the apparatus lying, not the code.** Five in one day (2026-09-10):

    - `curl localhost:8740` returned **200** and I nearly called the page verified. My server and
      devproxy had both died on `EADDRINUSE`; an instance from an earlier session answered.
    - A check that magic items had left the gear list read each row's **first cell, which holds an
      input, not text** — every string was empty, so it returned "not in gear" whether or not the
      item was there.
    - `storage_tests.js` failed 12 of 12 because the fake `localStorage` sat behind a `Proxy` and
      `Object.keys()` came back empty. The code under test never ran.
    - A replication of `buildStamp()` **double-hashed the path** of the missing `favicon.ico`,
      making a correct `/api/build` look like it was serving a stale cached value.
    - `server_tests.js` run against a backup in `backups/` moved `__dirname`, so every static file
      404'd and it read as four regressions.

    **A false red costs an hour; a false green ends the investigation** — nothing prompts anyone
    to look again. Before believing a pass, ask whether it *could* have failed, and ask it of the
    FIXTURE: `keys.includes('ts_char:bob') === false` passes fine when no such key exists
    anywhere. That is what every `--mutate=` flag in `test.sh` is for — a standing, cheap answer
    to "could this have failed?".

---

## Files

```
character_builder.html   the page (served at /builder/)
css/styles.css           light, dark, print
js/data/core.js          abilities, 35 skills, race, sizes, carry, XP, wealth-by-level
js/data/classes.js       17 classes, levels 1-7  <- 4 flagged verify:true
js/data/equipment.js     73 weapons, armor, shields, 56 gear, 31 magic items
js/data/feats.js         233 feats with machine-readable prerequisites
js/data/spells.js        212 spells, levels 0-4
js/engine.js             all derivation + rules checking, no DOM
js/storage.js            local draft + explicit server commit + delegated identity
js/staleguard.js         stale-tab detector
js/import_twosnakes.js   Two Snakes -> PF1E mapping
js/ui.js                 the four tabs
server.js                identity delegation, per-player storage, one-build-per-character
devproxy.js              LOCAL ONLY — stand-in for Caddy + the game
engine_tests.js / import_tests.js / server_tests.js / class_table_tests.js / test.sh
```

**Tab layout:** 1 Combat & Stats (+ Spellcasting **and Spells**) · 2 Skills, Feats & Abilities ·
3 Items & Wealth · 4 Notes & Background.

---

## Saving, in one paragraph

Editing writes a **local draft** only. The **Save** button (or ⌘/Ctrl-S) is the only thing that
writes the server. The badge reads `saved` / `unsaved changes` / `saving…` / `save failed`, and
closing with unsaved work raises the browser's confirm. What another device sees, and what comes
back next sign-in, is the last **committed** version.
