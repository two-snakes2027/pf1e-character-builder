# CHANGES — Pathfinder 1E Character Builder

Newest first. Each entry says what changed, why, and how to undo it.

---

## 2027-01-01 — Class features name the sorcerer's bloodline powers. DEPLOYED `92233193ae90` (no restart), committed `c25f763`

**Why.** Owner: Dude's class features said "First bloodline power" and "Second bloodline power", not which.
**What.** New `E.featureShown` (`js/engine.js`). On screen the feature shows the power's name, daily uses and text;
on the PDF sheet it shows the name and points to "Domain and bloodline powers". With no bloodline picked it says
where to pick one. Powers from 9th level up are still not listed one by one.
**Verification.** `sorcerer_tests.js` 60/60 (old engine and sheet: the new check fails); `./test.sh` passes; seen in
a local copy with an Elemental (Fire) Sorcerer 3. The PDF page itself was checked by test only.
**Activation.** Done; reload. Served files match the repo. **Undo.** `backups/*_pre-bloodname_20270101_191844.*`;
server: `/opt/pf1cb/backups/pre-bloodname_20270101.tar.gz`.

## 2027-01-01 — "Roll Arduin" did nothing on a saved character. DEPLOYED `ef50483ae847` (no restart), committed `36a8f6f`

**Why.** Owner: clicking it did nothing. The web log showed the charts arriving (200) and no result.
**Cause.** After sign-in, `afterPull` swapped in the server's copy of the character without redrawing when
nothing differed; the button still held the old object, so the reply was dropped silently. The first local
check missed it because the test character had never been saved (no homeland).
**What.** `js/ui.js`: `afterPull` always redraws; the roll button uses the current character, matched by id.
**Verification.** Reproduced with a saved test character and a slowed character download (button greyed, no
change), then fixed: rolled, saved, survived reload. `./test.sh` passes; no suite covers this screen code.
**Activation.** Done; reload. Served `ui.js` matches the repo. **Undo.** `backups/ui_pre-arduinclick_20270101_183819.js`;
server: `/opt/pf1cb/backups/pre-arduinclick_20270101.tar.gz`.

## 2027-01-01 — Roll Arduin in the Builder. DEPLOYED `7642657aa8b8` (no restart), committed `65a8fdc`

**Why.** Owner: a character with no Arduin (imported before the game had rolls, e.g. Dude) should roll it in
the Builder; fixing it in the game and re-importing would overwrite Builder work.
**What.** The Arduin card shows a chart pick (defaults by class) and "Roll Arduin" when there is none. Charts
are read from the game's `/api/arduin_charts` on the shared sign-in, not copied into the Builder. One roll per
character (`arduinRolled`): Clear offers "Put back my roll". "Set / roll" still types any entry by hand.
Fort, Ref, Will and max HP modifiers from an Arduin now reach the sheet (this also changes imported characters
that have one); the dialog accepts them. A Builder roll counts as build work for the re-import warning.
**Not covered.** The game does not learn of the roll. A granted feat is still added by hand.
**Verification.** New `arduin_tests.js` 17/17 (old engine: 6 checks fail); `./test.sh` passes. Local copy with
the dev proxy: rolled, survived reload, cleared and put back, signed-out message. Not tried on the live box.
**Activation.** Done; reload (`server.js` unchanged). Served `engine.js`, `ui.js`, `import_twosnakes.js` match the
repo; the card shows on the live page signed out. A signed-in roll was not tried. Server backups:
`/opt/pf1cb/backups/pre-arduinroll_20270101.tar.gz` and `pf1cb_data_pre-arduinroll_20270101.json`.
**Undo.** Restore `backups/*_pre-arduinroll_20270101_183225.*`, remove `arduin_tests.js` and its `test.sh` line.

## 2027-01-01 — Human favored class bonuses (APG). DEPLOYED `4919bfc4a0f3` (no restart)

- A human may take the class's alternate bonus instead of the hit point or skill rank, for all 17 classes. Offered
  in the level-up window and under Class Choices (owed bonuses); each one taken is listed there with its picks and
  a "Take it back" button. Undo of a level removes it, and the undo window names it.
- **Added to numbers:** trap sense, banner saves, ki pool, companion and eidolon hit points and skill ranks,
  Superstitious and paladin resistances (beside the totals, as other conditional bonuses are).
- **Shown as notes:** cleric vs outsiders' spell resistance, druid Diplomacy/Intimidate, fighter CMD by maneuver,
  and anything waiting for its class feature.
- **Picks:** spells (bard, sorcerer, oracle, inquisitor, wizard, witch, alchemist), two maneuvers (fighter), energy
  type (paladin), a rogue talent on every sixth (rogue). A picked spell is known free and can be prepared.
- **Saved as** `favoredAlt` on the character: `{cls, opt, at, pick}`. Older characters load with an empty list.
- Also: a prepared caster's free spells are now offered in its slots for every class, not only the witch.
- **Source:** APG, Humans > Favored Class Options (PSRD-Data, `backups/psrd_20270101/`).
- **Judgment calls:** the banner bonus is added to both the fear save and the charge attack; the spell limit is
  judged at the class level the bonus was taken, with current ability scores; wizard and witch are offered a spell
  from class level 3 and alchemists from 4 (nothing qualifies sooner); the fighter picks a pair of maneuvers each
  time; a typed companion or eidolon HP total is left alone.
- **Half-elves and half-orcs:** the builder allows humans only, so nothing was built for them. The APG FAQ is quoted
  on forums as saying they may take the human options; paizo.com refused the fetch, so not read first hand.
- **Tests:** `favored_tests.js` (117), in `test.sh` with four mutation runs. Against the old code most checks fail.
- **Checked** in a local browser copy: bard level-up and spell pick (screen and sheet HTML), fighter maneuvers.
  **Not tried:** the other classes on screen, a real PDF, signed-in use.
- **Deployed** 2027-01-01 (commit `af452b6`): `js/engine.js`, `ui.js`, `sheet.js`, `storage.js`; the served files
  match the repo. On the live page, signed out, the code loads and a bard is offered the spell bonus.
  **Not tried:** signed-in use.
- **Undo:** `git revert af452b6` and upload those four files again, or unpack them from
  `/opt/pf1cb/backups/pre-humanfcb_20270101.tar.gz`. Player data before the deploy:
  `pf1cb_data_pre-humanfcb_20270101.json` in the same folder.

---

## 2027-01-01 — Rogue Minor Magic and Major Magic offer their spells. DEPLOYED `fd480902de62` (no restart)

- The spell picker was empty: it filtered on `lv.sor`, and the spell data uses `lv.W` for sorcerer/wizard.
  One line in `js/engine.js` (`energyDetail`). Minor Magic now offers cantrips, Major Magic 1st-level spells.
- Two checks added to `other_classes_tests.js`; both fail on the old engine.
- **Deployed** 2027-01-01 (commit `42d1377`): `js/engine.js` only; the served file matches the repo. On the live page,
  signed out, a 2nd-level Rogue's Minor Magic picker listed the cantrips. **Not tried:** Major Magic on the page
  (covered by the tests) and signed-in use.
- **Undo:** `git revert 42d1377` and upload `js/engine.js` again, or unpack it from
  `/opt/pf1cb/backups/pre-roguemagic_20270101.tar.gz`.

---

## 2027-01-01 — Subdomains, elemental and focused wizard schools, the summoner's eidolon. DEPLOYED `9ebdf5f1fd80` (no restart)

- **Subdomains** (APG): picked in the same lists as domains, by clerics, inquisitors and (where allowed) druids.
  Replaced powers and spells are swapped; two picks from one domain are refused.
- **Wizard:** the four elemental schools (slot spell from the element's list, one opposed element) and 16 focused schools.
- **Eidolon:** new card and printed-sheet section. Base form, size, evolutions with their point costs and
  limits, attacks, defences, skills, feats, Extra Evolution. Saved as `eidolon` on the character; no server change.
- **Data:** `tools/import_psrd_choices.py` now reads these from PSRD-Data (`backups/psrd_20270101/`).
  Eidolon tables are in `js/data/companions.js`.
- **Tests:** `subschool_tests.js` (55) and `eidolon_tests.js` (38), both in `test.sh` with mutation runs.
  Against the old code they fail 42 and 8 checks.
- **Judgment calls:** elemental spell lists are the core and APG spells only (checked against aonprd). A spell on
  both the wizard's element and the opposed one is marked "ask the DM". The serpentine's free Reach cannot be
  bought again. Eidolon hit points use the d10 average. Its armor bonus is not re-split into armor and natural.
  Only evolutions open by summoner level 7 are listed.
- **Deployed** 2027-01-01 (commit `daf50f4`): six files by tar over ssh; all 27 server files matched the repo and
  the 26 public ones matched byte for byte. On the live page, signed out, the eidolon card, the wizard school list
  and the cleric subdomain list showed. **Not checked:** signed-in use, and the page breaks of the new sections in
  a real PDF.
- **Undo:** `git revert daf50f4` and upload again, or on the server unpack
  `/opt/pf1cb/backups/pre-eidolon_20270101.tar.gz` in `/opt/pf1cb` (character data copy:
  `pf1cb_data_pre-eidolon_20270101.json`; restore it only if the data itself is damaged, it drops later edits).

---

## 2027-01-01 — The rest of the class list: familiar totals, schools, Paladin, Cavalier, Inquisitor, Rogue, Summoner, natural attacks. DEPLOYED `110894c6e679` (no restart)

Finishes the entry below. Any player may take these classes at a level-up.

- **Familiar** bonuses are now in the totals (skills, saves, hit points). Alertness is noted, not added.
- **Wizard:** school powers with their daily uses; Forewarned initiative, Enchanting Smile and Transmutation's
  physical enhancement count in the totals (the last does not add to an item's); bonded object 1/day; a
  necromancer's extra feat.
- **Paladin:** divine grace on all saves; smite and lay on hands counters; channel shown with its dice and DC;
  divine bond choice (weapon or mount; unchosen keeps the mount; Divine Defender is not asked).
- **Cavalier:** the 1st-level teamwork feat slot, challenge and tactician counters, banner.
- **Inquisitor:** stern gaze in Intimidate and Sense Motive, monster lore note, judgement, bane, discern lies.
- **Rogue:** trapfinding in Disable Device; Combat Trick and Weapon Training give a combat feat slot; Finesse
  Rogue and Combat Swipe give their feats; minor and major magic counters.
- **Also:** cleric channel, summon monster and mutagen counters; claws and bites from Beast Totem, Animal Fury
  and the Abyssal and Draconic bloodlines (one pair of claws and one bite, the better of each); a bloodline's
  text now names the substitute for a banned spell.
- **Two class texts were wrong** (checked on aonprd.com): a paladin channels at paladin level, not level - 3;
  tactician lasts 3 rounds + 1 per 2 levels, not 3 + CHA.

`other_classes_tests.js` is new (61 checks, 8 mutations; 41 fail against the engine as it was before this
entry). `barb_alch_tests.js`'s `noferal` mutation now stubs `E.ownAttacks`, which replaced `E.feralAttacks`.
`./test.sh` passes; the two-class sweep (1,734 states) and a sweep of every pick and archetype (1,813) raise no
errors. Looked at in a local browser copy, signed out.

Not covered: eidolon, cleric subdomains and APG wizard schools (their rules data is not on this machine); APG
human favored class bonuses; archetype daily abilities; Feral Mutagen claws in wild shape; feats and spells
over the limit are still only warned. Familiar Alertness is from memory (the aonprd familiar page gave a 404).

Undo: copy the `backups/*_pre-20270101_allclass2.*` files back over the originals and remove
`other_classes_tests.js` (`classes` and `archetypes` go to `js/data/`).

## 2027-01-01 — Multiclass, Ranger, Cleric, Oracle, Witch, familiars. DEPLOYED with the entry above

Multiclass: favored class bonus only for the favored class; a spell on two of a character's lists can be given to
one class; improved uncanny dodge from two classes; monk speed does not stack with speed items; new casting and
armor warnings. Ranger: hunter's bond, the favored enemy +2 pick, Endurance free, Track note, caster level
(ranger and paladin) is level - 3. Cleric: channel energy and cure/inflict. Oracle and Witch: bonus spells known
free. Familiar pick (its bonuses are NOT in the totals yet). `multiclass_tests.js` is new; `./test.sh` passes.
No tests yet for the Ranger, Cleric, Oracle or Witch work, and nothing looked at in a browser.

Undo: copy the `backups/*_pre-20270101_allclass` files back over the originals and remove `multiclass_tests.js`.

## 2027-01-01 — Armor check penalty applies to Acrobatics and Fly through Dance. DEPLOYED with the entries above

Owner's ruling. Versatile performance put the Perform (Dance) total in place of the whole skill bonus, so armor
did not count. The penalty now comes off that figure, and a skill of its own that is then higher is kept. The
feature's text says so.

`bard_druid_tests.js` is now 60 checks; 3 of the new ones fail against the previous code. `./test.sh` passes.
Not looked at in a browser.

Undo: copy the `backups/*_pre-20270101_dance_acp` files back over the originals (`classes` goes to `js/data/`).

## 2027-01-01 — Raging Climber and Swimmer, Feral Mutagen. DEPLOYED `f1045accf1e4` (no restart)

The last two "gaps by class" rows. Feral Mutagen and the natural attack rule were checked on aonprd.com; the
two rage powers are as the builder's CRB text has them (their aonprd page was not found).

- **Raging Climber and Raging Swimmer** add the barbarian level to Climb or Swim while the rage switch is on.
  The skill row says what it adds, on screen and on the sheet.
- **Feral Mutagen:** while a mutagen is switched on, two claws (1d6) and a bite (1d8) join the Weapons card and
  the sheet's Attacks table, with full Strength and the figures for using them beside a weapon (secondary).
  Weapon Focus on claw or bite, Weapon Specialization, Weapon Finesse, Power Attack and the Amulet of Mighty
  Fists count, as for wild shape. With no mutagen on, a line by the mutagen says what it would give.
- **Also from Feral Mutagen:** +2 competence on Intimidate while a mutagen is on (an item's competence bonus
  does not stack with it).
- Not covered: wild shape (the form's own attacks stand), and other natural attacks (Animal Fury, Beast Totem
  claws, bloodline claws, Tentacle). The attacks assume a Medium character, as every race here is.

`barb_alch_tests.js` is now 56 checks with `noclimb` and `noferal` mutations; 8 fail against the previous
code (one group stops at its first error). `./test.sh` passes. Seen in a local browser, signed out, on screen
and with the print styles switched on; signed-in use and the print dialog were not tried.

Undo: copy the `backups/*_pre-20270101_climb_feral` files back over the originals (this keeps the entries below).

## 2027-01-01 — Sorcerer bloodline spells and feat, Eschew Materials, arcane bond. DEPLOYED `f1045accf1e4` (no restart)

The Sorcerer row of "gaps by class". The prerequisite rule for the bloodline feat was checked on aonprd.com.

- **Bonus spells** at sorcerer 3, 5 and 7, read from the bloodline's text. They are known free and do not
  count against spells known, even when also recorded. The casting card and the PDF sheet name them; the
  sheet prints their spell text. The picker will not add one again.
- **Owner ruling:** a bonus spell on the banned list is replaced. Identify becomes Comprehend Languages,
  Invisibility becomes Blur, Fly becomes Haste (`E.BONUS_SUBSTITUTES` in `engine.js`). The bloodline's rules
  text under Class Choices still names the original spells.
- **Elemental:** the starred spells say which energy replaces fire.
- **Eschew Materials** is a free feat from sorcerer 1. A saved pick of it stays, with a note that it is free.
- **Bloodline feat** at 7: one of the feat slots takes that bloodline's list only, and prerequisites still
  apply. The Feats card names the list; the PDF has it in the bloodline's text.
- **Arcane bond** is a new Class Choices pick for the Arcane bloodline (Familiar or Bonded object). With a
  familiar the Arcane Bond power has no once-a-day count.

New `sorcerer_tests.js` (55 checks, mutations `nosubs`, `nospells`, `noslot`, `nobond`, `noeschew`).
Against the previous code it reports 18 failures and 9 passes (some groups stop at their first error).
`./test.sh` passes. Seen in a local
browser, signed out, on screen (desktop and phone width) and with the print styles switched on; signed-in use
and the print dialog were not tried.

Undo: copy the `backups/*_pre-20270101_sorcerer` files back over the originals (`classes.js` goes to
`js/data/`) and remove `sorcerer_tests.js`.

## 2027-01-01 — Barbarian rage powers and Alchemist bombs. DEPLOYED `f1045accf1e4` (no restart)

The Barbarian and Alchemist rows of "gaps by class". Rules checked on aonprd.com.

- **Energy Resistance** now has a second box under the pick for its energy type (kept in
  `ch.choiceDetails`). The resistance (half barbarian level, minimum 1) shows under the saves and on the
  sheet. A type already taken is blocked (the DM may override) and warned about.
- **Swift Foot** adds 5 ft. a time while the rage switch is on. It is an enhancement bonus, so it does not
  add to the Boots of Striding and Springing. The speed box and the sheet say what it adds.
- **Bomb discoveries** (Acid, Concussive, Dispelling, Explosive, Frost, Shock, Smoke, Stink, Precise) get
  their own line under the bomb numbers, on screen and on the sheet. Discoveries that open after level 7 are
  not covered. The Smoke and Stink lines claim no damage, since their text states none.
- **Craft (alchemy):** the alchemist level is shown beside the Craft row as the total "making alchemical
  items", not added to it. The sheet has one Craft row, so its ranks count only when what is typed beside it
  says alchemy.
- Poison resistance and the mutagen, also on the list, were already applied; only a test was added.
- Still text only: Raging Climber and Swimmer, and the Feral Mutagen claws and bite.

New `barb_alch_tests.js` (37 checks, mutations `noswift`, `noresist`, `nobombs`, `nocraft`); 19 fail against
the previous code. `./test.sh` passes. Seen in a local browser, signed out, on screen and in the print
layout; signed-in use and the print dialog were not tried.

Undo: copy the `backups/*_pre-20270101_barb_alch` files back over the originals and remove
`barb_alch_tests.js`.

## 2027-01-01 — Bardic Knowledge counts. DEPLOYED `f1045accf1e4` (no restart)

It was listed as a feature but never added. Now every Knowledge skill gets half the bard level (minimum 1),
shown in the Class column, and can be used with no ranks. Archetypes that replace it do not get it (Archivist
and Savage Skald keep it). `bard_druid_tests.js` is now 56 checks with a `noknow` mutation; 7 fail against
the engine before this change. `./test.sh` passes. Not looked at in a browser.

Undo: copy the `backups/*_pre-20270101_bardknow` files back over the originals (this keeps the entry below).

## 2027-01-01 — Druid summoning, bard versatile performance, more than one Perform. DEPLOYED `f1045accf1e4` (no restart)

The Druid and Bard rows of "gaps by class" in `STILL_TO_DO.md`. Rules checked on aonprd.com.

- **Druid:** "Spontaneous Casting" is now a 1st-level class feature. The Spellcasting card and the PDF sheet
  name the summon nature's ally spells that can be cast that way (I at 1st up to IV at 7th), and the sheet
  prints their spell text. Urban Druid gives the ability up (its `removes` changed in `archetypes.js` and in
  `tools/import_psrd_archetypes.py`, by hand: the importer was not rerun).
- **Perform:** the Skills card has "+ Perform" for another kind, each with its own ranks; ✕ removes an added
  one and frees its ranks. The kind is picked from the nine in the rules. Saved ranks are untouched: the first
  is still stored as `Perform`, the others as `Perform 2`, `Perform 3`. Something typed before (an import may
  hold "lute, singing") stays as its own list entry until the player picks a kind.
- **Versatile performance:** a Class Choices pick at bard 2 and again at 6. The two associated skills show the
  Perform total where it is higher, marked "uses Perform (…)", and a trained-only one becomes usable. It needs
  a Perform skill set to that kind; the rules check says so when none is. Archetypes that replace the feature
  drop the pick.
- The Perform total replaces the skill's whole bonus, so armor check penalty does not apply to Acrobatics or
  Fly through Dance. That is a literal reading of the rule, not a ruling.
- Skill Focus in "Perform (dance)" now goes to the Perform set to Dance, not to every Perform.
- Craft and Profession are still one skill each.

New `bard_druid_tests.js` (46 checks, mutations `urban`, `versatile`, `onlyone`); 29 fail against the previous
code. `./test.sh` passes. Seen in a local browser, signed out, on screen and in the print layout; the print
dialog itself and signed-in use were not tried.

Undo: copy the `backups/*_pre-20270101_bard_druid` files back over the originals and remove
`bard_druid_tests.js`. A saved `Perform 2` is then ignored on screen but still counts against skill ranks.

## 2027-01-01 — Draconic natural armor and Dreamspun initiative count. DEPLOYED `6832c266919e`

Owner: "Add them" (the two bonuses the powers entry below only noted).

- Draconic Dragon Resistances (Sorcerer 3) adds +1 natural armor: AC and flat-footed, not touch or CMD.
  It does not stack with a mutagen's or wild shape form's natural armor; the highest counts. A number
  typed in the Natural armor box still adds on top, so **anyone who typed this +1 by hand has it twice**.
- Dreamspun Combat Precognition adds +1 initiative at Sorcerer 3, +2 at 7.
- The power table in `engine.js` carries the bonus (`adds` from `E.powers`). The AC table hint and the
  Initiative box say "bloodline".

`powers_tests.js` is now 33 checks with a `nototals` mutation; 8 fail against the previous code. All suites
pass. Seen in a local browser, not signed in.

Deployed 2027-01-01: `js/engine.js`, `js/ui.js`, no restart. Served files match the repo; the totals were
worked on the live page, signed out.

Undo: copy the files in `backups/pre-bloodtotals_20270101/` back over the originals; on the server
`/opt/pf1cb/backups/pre-bloodtotals_20270101.tar.gz` (data:
`backups/pf1cb_data_pre-bloodtotals_20270101.json`).

---

## 2027-01-01 — Domain and bloodline powers by level. DEPLOYED `bde1061a365f`

Item 3 of `STILL_TO_DO.md`.

- "In Play" lists the powers the character has now under each domain and bloodline: uses a day, save DC or
  other worked number, and the book text (closed until clicked). The tick boxes sit under their power.
- The PDF sheet has a "Domain and bloodline powers" section. The "Class choices" entry for a domain or
  bloodline now keeps only the intro, class skill, bonus spells and bonus feats, so powers not yet reached
  are not printed. The choice card on screen still shows the whole text, for picking.
- `DOMAIN_POWERS` / `BLOODLINE_POWERS` in `engine.js` now hold every power up to level 7, passive ones and
  bloodline arcana included; `E.powers` reads them. Tick-box keys are unchanged.
- DCs: Minute Meteors and Serpent's Fang from their texts; Lullaby 10 + CHA (spell-like ability, 0-level
  spell) and Protoplasm Reflex 15 (tanglefoot bag), both checked on aonprd.com.
- Listed with a note but **not added to the totals**: Draconic +1 natural armor (3rd) and Dreamspun
  initiative (3rd).
- `text_tests.js`: one check now expects each power as its own printed entry.

New `powers_tests.js` (25 checks, mutations `early`, `dc`, `silent`); it checks every domain and bloodline
at every level against the power texts. 20 of them fail against the old code. All suites pass. Seen in a
local browser, desktop and phone width, not signed in. The print dialog was not opened.

Deployed 2027-01-01: `js/engine.js`, `js/sheet.js`, `js/ui.js`, `css/styles.css`, no restart. Served files
match the repo; `E.powers` was run on the live page, signed out.

Undo: copy the files in `backups/pre-powers_20270101/` back over the originals and delete
`powers_tests.js`; on the server `/opt/pf1cb/backups/pre-powers_20270101.tar.gz` (data:
`backups/pf1cb_data_pre-powers_20270101.json`).

---

## 2027-01-01 — Daily uses can be ticked off and reset. DEPLOYED `829b10668ecb`

Item 2 of `STILL_TO_DO.md`.

- "In Play" has a row of boxes under each of: rage rounds, bardic performance, bombs, wild shape, ki,
  Stunning Fist, and each domain or bloodline power with a daily limit up to level 7. Each row shows how
  many are left and has a Reset.
- A spontaneous caster (Bard, Sorcerer) has a row for each spell level in the Casting card.
- "New day" restores everything, the prepared-spell cast ticks included. It replaces "New day: clear the
  cast ticks".
- Bardic performance now has a total: 4 + CHA modifier, +2 per level after 1st, +6 per Extra Performance.
- The PDF sheet lists performance and the powers, and prints used boxes crossed (☒).
- What is spent is `ch.used` on the character, so the local draft keeps it through a reload. Like any
  edit it reaches the server only on Save.
- The power list is a table in `engine.js` (`DOMAIN_POWERS`, `BLOODLINE_POWERS`), taken from the texts in
  `choices.js`. `uses_tests.js` checks every bloodline and domain with a daily power has one (Sun's comes
  at 8th).
- Rage, performance, wild shape, bomb, ki and Stunning Fist formulas were checked on aonprd.com.

No counter: daily abilities that come from an archetype (ranger tricks and shapeshifting, shaman totem
transformation, drunken ki and the like), and the mutagen. Arcane Bond shows for every Arcane sorcerer,
although a familiar has no such use: the sheet does not yet ask which bond.

New `uses_tests.js` (39 checks, mutations `keep`, `over`, `nopowers`); before the change 34 of them
failed. `./test.sh` passes with every mutation caught. Seen in a browser served as static files: ticking,
reload, New day, the PDF sheet's boxes (as HTML, not the print dialog) and phone width. Not tried signed in,
so Save to the server and a second device are untried.

Deployed 2027-01-01 (commit `096fc60`): `styles.css`, `engine.js`, `sheet.js`, `storage.js`, `ui.js`, no
restart. The server matched the previous commit first, and the served files match the repo after. On the
live page, signed out, a test Bard got its counters from the served code; nothing was ticked there.

Undo: copy `backups/*_pre-20270101_dailyuses` back over the originals (drop the suffix) and delete
`uses_tests.js`, or revert `096fc60`. On the server: `/opt/pf1cb/backups/pre-dailyuses_20270101.tar.gz`.

---

## 2027-01-01 — Barbarian, Fighter and Monk tables checked and pinned. DEPLOYED `e09fe1a0df4c`

Item 1 of `STILL_TO_DO.md`. A 2026-12-23 session had already compared these with aonprd.com (entry of
that date); the comment in `classes.js` still said they never were, and the tests pinned only hit die and
skill ranks. Now checked against aonprd.com and d20pfsrd.com, levels 1-7. No number, class skill or
feature level was wrong.

- Barbarian shields now read "shields (excl. tower)". Display only; proficiency checks are unchanged.
- Fighter Armor Training text now says medium (3rd) and heavy (7th) armor no longer slow. The engine
  already did this.
- Monk now lists an "AC Bonus" feature at 1st. The engine already added it to AC and CMD.
- Sources differ in one place: d20pfsrd adds brass knuckles, cestus and temple sword to monk weapons.
  The Core Rulebook list is kept.
- `class_table_tests.js` pins hit die, ranks, BAB, saves, class skills, proficiencies, features by level
  and the monk tables. New mutations `saves` and `feature`.

154 class table checks and the other suites pass, all mutations caught. Against the old `classes.js`
three checks fail (the three fixes).

Deployed 2027-01-01: `js/data/classes.js` only, no restart. The served file matches the repo; the new
text was read from the live page's data, signed out. Signed-in use was not tried.

Undo: copy the files in `backups/pre-martialpins_20270101/` back over the originals; on the server
`/opt/pf1cb/backups/pre-martialpins_20270101.tar.gz` (data:
`backups/pf1cb_data_pre-martialpins_20270101.json`).

---

## 2027-01-01 — Class powers read in full. DEPLOYED `8fd2e1895611`

Owner: "now fix the cut-off bloodline and power descriptions". Both importers cut text at 90–900
characters and added "…".

- `tools/import_psrd_choices.py` and `tools/import_psrd_archetypes.py` cut nothing, keep one line to a
  paragraph, and print tables a row to a line (dragon types, elements, Quick Disguise times — that last
  table was dropped before).
- Added, having never been read: every bloodline's bonus feats and arcana, each order's edicts, and the
  lists inside five archetype features (hunter's tricks, adaptations, shifter's forms, aspects).
- Necromancy's Grave Touch was missing only because the school text was cut before reaching it.
- Bloodline powers above 7th level are still left out. Only `text` fields changed in `choices.js` and
  `archetypes.js` (compared field by field; nothing got shorter).
- `js/ui.js` and `css/styles.css`: class choices, class features, archetypes and the level-up box show
  paragraphs, with names in bold where there are several; class choice text is larger and darker.
  `js/sheet.js` and `css/sheet.css`: the same on the PDF sheet, and a long entry may break across pages.
- New `text_tests.js` (in `test.sh`, mutations `cut` and `flat`). 121 of its checks fail on the old data.

`./test.sh` passes with every mutation caught. Tried in a local copy on screen and at phone width, and the
sheet printed to PDF with headless Chrome. Not tried signed in. Deployed 2027-01-01 (no restart); server
backup `/opt/pf1cb/backups/served_pre-fulltext_20270101_212236.tgz`.

Undo: copy back `backups/*_pre-20270101_fulltext` (remove the suffix; `tools/`, `js/data/`, `js/`, `css/`,
root) and delete `text_tests.js`.

---

## 2027-01-01 — Illegal picks are blocked, the DM may override. DEPLOYED `184a398194f7`

Owner: "Block, DM overrides" (this ends "warn, never block" for picks; README reworded).

- `E.choiceProblem`, `E.featBlock`, `E.traitBlock`, `E.companionProblem` (`js/engine.js`) say why a pick
  is refused. The class-choice, feat, trait and companion pickers grey it out with the reason; the DM
  can still pick it (`js/ui.js`).
- Refused: a level-gated pick below its level (now judged by the level of the pick's own slot, not the
  class's current level), repeats, a missing earlier pick (added: Major Magic, five discoveries, three
  mercies), Minor/Major Magic without INT 10/11, two kinds of totem, alignment domains, a wizard's own
  school as opposition, Cinder Dance with the lame curse, feats with unmet prerequisites or already
  taken, two traits from one list, a companion off the class list. The totem, alignment-domain,
  mercy, discovery and combat-style rules were written from Claude's knowledge, not checked in a book.
- So that blocking does not refuse legal feats: Ranger combat style feats, and the feats given by six
  revelations, the Cockatrice order and the Weapon Adept and Zen Archer monks, no longer need
  prerequisites.
- Held picks are never removed; Rules Check flags them.
- Still warnings only: spells known over the limit and feats over the number earned (the sheet does
  not yet add bonus spells and gets some bonus feats wrong), alignment against class. The server does
  not check saved records.

`./test.sh` passes with every mutation caught (new mutation `block`). The 18 new tests all fail on the
old engine. Tried in a local copy as a player, and as DM by setting the role in the page; a real DM
sign-in was not tried. Before deploying, compared the 3 characters saved on the server: same warnings
as under the old rules, and no held pick would be refused. Live page checked signed out.
Server backup: `/opt/pf1cb/backups/pre-blocking_20270101_211000.tar.gz` (with a copy of the data file).

Undo: copy `backups/pre-blocking_20270101/engine.js` and `ui.js` to `js/`, its `README.md`,
`levelup_tests.js` and `test.sh` to the root, and remove this entry.

---

## 2027-01-01 — Traits are limited to two DEPLOYED `1181f07a4192`

Owner: traits should be limited to two, unless a feat or Arduin grants additional.

- `E.traitBudget` (`js/engine.js`): 2, +2 for the Additional Traits feat, + whatever Arduin grants.
- "Set / roll" (Arduin) has a new "Extra traits" box. Left empty, a result whose text says a trait is
  gained counts one (the Mage chart's Paranoid); a typed number, 0 included, wins.
- The box shows "Traits: N of M chosen". "+ Trait" and "+ Custom trait" refuse past M; the DM may go
  over. Custom traits count. A character already over keeps them all; the count and Rules Check say
  it is over (`js/ui.js`).

Engine 361, `./test.sh` passes with every mutation caught. The 8 new tests all fail on the old engine.
Tried in a local copy, signed out; the DM's override was not tried. After deploying, checked the 3 saved
characters on the server: none is over the limit.
Server backup: `/opt/pf1cb/backups/pre-traitlimit_20270101_203211.tar.gz` (with a copy of the data file).

Undo: copy the files in `backups/pre-traitlimit_20270101/` back over `js/engine.js`, `js/ui.js` and
`engine_tests.js` (this keeps the PDF sheet work), and remove this entry.

---

## 2027-01-01 — A printable character sheet, saved as a PDF DEPLOYED `94ecb4a4e97d`

Owner: save or export the character as a PDF character sheet.

- "Print" is now "PDF sheet". It opens the print dialog on a laid-out sheet (`js/sheet.js`,
  `css/sheet.css`) instead of the app's own screen; choosing "Save as PDF" there makes the file, named
  "<name> - character sheet". The browser's own Print command gives the same sheet.
- Page 1: numbers, attacks, skills, daily resources, traits, languages. Then feats, class features,
  companion, spells (prepared slots with boxes to tick), coin, items and notes.
- A mystery item prints only its look and discovered effects, never the DM's truth or hidden effects.
- No library added. The old app print rules in `styles.css` are unused now and were left in place.

New suite `sheet_tests.js` (26), in `test.sh` with a mutation that leaks the secrets and must fail.
Deployed without the trait limit above. Server backup:
`/opt/pf1cb/backups/pre-pdfsheet_20270101_203058.tar.gz` (with a copy of the data file).

All suites pass. A made-up Druid 4 / Fighter 1 printed to PDF from headless Chrome: 3 pages, checked by
eye. Not tried: Safari, a phone, the real print dialog, A4 paper, a signed-in character.

Undo: copy the files in `backups/pre-pdfsheet_20270101/` back over the originals, and delete
`js/sheet.js`, `css/sheet.css` and `sheet_tests.js`.

---

## 2027-01-01 — Extra languages are counted and limited DEPLOYED `930649bce877`

Owner: the number of languages a character can select was not tracked or limited.

- `E.languageBudget` (`js/engine.js`): INT modifier (if positive) + Linguistics ranks, +2 for the
  Cosmopolitan feat, +2 for the rogue talent Guileful Polyglot (+4 with a rank in Linguistics). Native,
  Nemedian, homeland and Druidic stay free.
- The box shows "Extra languages: N of M chosen (...)". "+ Language" refuses past M; the DM may go over.
- A character already over keeps them all; the count and Rules Check say it is over (`js/ui.js`).
- One old test sample had a language its INT did not allow; that test now looks only for the
  native-language warning.

Engine 353, the other suites pass, all mutations caught. New tests against the old engine: 7 fail.
Checked in a local browser with a level 3 Fighter, not signed in. Print not tried.

Undo: copy the files in `backups/pre-langlimit_20270101/` back over the originals.

Deployed 2027-01-01 with the entry below: no restart. Served files match the repo. Server backups:
`backups/pre-skills-langlimit_20270101.tar.gz` and `backups/pf1cb_data_pre-skills-langlimit_20270101.json`.

---

## 2027-01-01 — Trained-only skills no longer look locked DEPLOYED `930649bce877`

Owner asked why trained skills were not open for ranks. They were: `.muted-row` faded the whole row of a
trained-only skill with no ranks, rank and misc boxes included, so the boxes looked disabled.

- Now only the name and the total are greyed (`css/styles.css`), and the note under the table says so
  (`character_builder.html`).

All suites pass and every mutation is caught; no suite covers styling. Checked by eye and computed colour
in a local browser, dark theme, not signed in. Light theme and print not looked at.

Undo: copy the files in `backups/pre-mutedskills_20270101/` back over the originals.

Deployed 2027-01-01 with the entry above: no restart. Served files match the repo. Server backups:
`backups/pre-skills-langlimit_20270101.tar.gz` and `backups/pf1cb_data_pre-skills-langlimit_20270101.json`.

---

## 2027-01-01 — Acheronian, Atlantean and Lemurian DEPLOYED `5ec6f12896c4`

Owner: let players select Acheronian, Atlantean, Pictish and Lemurian, all but Pictish no longer spoken.

- Howard is the authority on spelling (owner): "Atlantean" and "Lemurian" are his ("The Hyborian Age").
  "Acheronian" was not seen in the parts of his text checked; "Acheron" is his.
- Pictish was already in the list (and is the Pictish Wilderness homeland's language). Unchanged.
- Added the other three to `D.LANGUAGES`, and `D.DEAD_LANGUAGES` naming them (`js/data/core.js`).
- "+ Language" shows them as "... (no longer spoken)". The Native language box leaves them out, since no
  one grows up speaking them (`js/ui.js`). The saved value is the plain name.

Engine 346, the other suites pass, all mutations caught. New tests against the old files: 4 fail.
Both dropdowns checked in a local browser, not signed in. Print not tried.

Undo: copy the files in `backups/pre-deadlang_20270101/` back over the originals.

Deployed 2027-01-01: `js/data/core.js`, `js/ui.js`, no restart. Served files match the repo, and the live
page (not signed in) has the new list. Server backups: `backups/pre-deadlang_20270101.tar.gz` and
`backups/pf1cb_data_pre-deadlang_20270101.json`.

---

## 2026-12-28 — Feats: the "qualify" filter lets less through DEPLOYED `6c75e07c7640`

Owner: with "only feats I qualify for" checked, a feat whose prerequisites are not met should not show.

Cause: the filter hides only what the sheet can prove unmet, and many prose prerequisites were still
"check by hand", so they stayed visible for everyone.

- Now settled from the sheet (`js/engine.js`): Darkvision 60 ft. (Deepsight), a familiar (Evolved and
  Improved Familiar), arcana (Extra Arcana, summoner only), Craft rank plus item creation feat
  (Cooperative Crafting), Expanded Arcana ("see Special": needs a spells-known class), Drunken ki (Fast
  Drinker), sneak attack +5d6 (Dastardly Finish, rogue 9), Human (Eclectic, Racial Heritage: met).
- Still by hand, shown with a "?": casting "ability", channel energy kind, natural weapons, Improved
  Familiar's alignment, wild shape "see Special" and the like. The checkbox label counts them.
- Archetypes already counted: a removed class feature no longer meets a prerequisite (test added).
- Not a bug: a monk with an open bonus feat slot qualifies for monk bonus feats without prerequisites.

Engine 340, the other suites pass, all mutations caught. New tests against the old engine: 7 fail.
Checked in a local browser with a level 1 Wizard, not signed in. Phone width and print not tried.

Undo: copy the files in `backups/pre-featfilter_20261228/` back over the originals.

Deployed 2026-12-28: `js/engine.js`, `js/ui.js`, no restart. Served files match the repo. Server backups:
`backups/pre-featfilter_20261228.tar.gz` and `backups/pf1cb_data_pre-featfilter_20261228.json`.

## 2026-12-28 — Feats: a "qualify" filter, prerequisite chains, full descriptions DEPLOYED `1c9d0df350a9`

Owner: a checkbox for only the feats I qualify for; click "prereq" to see the feats or feat chains
needed; see a full description of a selected feat.

- The feat picker has "Only feats I qualify for (N)" and a Close button. It hides unmet feats and ones
  already taken that cannot be taken twice. Feats needing a judgement by hand stay, with the reason shown.
- "prereq" opens the chain (`E.featTree`): each required feat, theirs, and the ability, BAB, level and
  other needs, marked met, needed or by hand. "full description" opens the whole rules text. Both are in
  the picker and on taken feats; class-granted feats get the description only.
- Full text is `js/data/feat_text.js`, made by `tools/import_feat_text.py` from the SpoodBooter data.
  358 of 363 feats; none for Deft Shootist, Bewildering Koan, Point-Blank Master, Sharp Shoot and
  Cunning Caster (not in the source under those names).
- The warning badge on an unmet feat reads "unmet" (was "prereq", now the button's name).
- Prose prerequisites the sheet now settles (by-hand phrases 76 to 14 on a Fighter): non-human races
  and Small size are never met; class levels, class features, casting, Fortitude, Ride and Spell Focus
  school are checked. A taken feat that was "check by hand" can now show as unmet.
- Wrong or unlinked required feats fixed: Unseat, Improved Cleaving Finish, Crossbow Mastery (`feats.js`);
  Focused Shot and Parting Shot ("Point Blank Shot", fixed in `tools/import_spoodbooter.py` and rerun).

Engine 330, the other suites pass, all mutations caught. New tests against the old code: 9 fail.
Checked in a local browser, not signed in, desktop and phone width. Print view not tried.

Undo: copy the files in `backups/pre-feats_20261228_172737/` back over the originals and delete `js/data/feat_text.js`,
`tools/import_feat_text.py`.

Deployed 2026-12-28: `character_builder.html`, `css/styles.css`, `js/data/feat_text.js` (new),
`js/data/feats.js`, `js/data/feats_extra.js`, `js/engine.js`, `js/ui.js`, no restart. Served files match the
repo; on the live page (not signed in) the checkbox, prereq buttons and 358 descriptions are there. Server
backups: `backups/pre-feats_20261228.tar.gz` and `backups/pf1cb_data_pre-feats_20261228.json`.

## 2026-12-28 — A Luck box, filled from the pregame or typed in DEPLOYED `c28e34ad1506`

Owner: the group adds a LUCK stat to PF1E, rolled on 3d6; players type in what they roll.

- A seventh box, LUCK, in the Ability Scores card (`luckBox()` in `js/ui.js`), saved as `ch.luck`.
  No modifier, no level-up buttons, nothing adds to it. The grid is 7 across, 4 on a phone.
- Rules Check warns when it is not a whole number from 3 to 18. An empty box is not warned about.
- A Luck that differs from the pregame's counts as build work, so a re-import does not silently replace it.
- Owner, same day: the pregame already rolled Luck (3d6, on its server), so an import fills the box.
  Builds saved before this get it too, when opened (`S.migrate`); an emptied box stays empty. The box
  reads "from pregame" while it holds that roll.
- Live game, read only: 23 of 24 captured characters have a Luck, all 3 to 18. Bitumen the Boldish has
  none, so that box stays empty. All 3 imported builds saved on the server carry one.

Engine 319, import 459, drafts 31, the rest pass, all mutations caught. New tests fail on the old code. Checked in a local browser, not signed in: typed, reloaded, still there; phone width has no
sideways scroll. Print view and the server save were not tried.

Undo: copy the files in `backups/pre-luck_20261228_134323/` back over the originals.

Deployed 2026-12-28: `css/styles.css`, `js/engine.js`, `js/import_twosnakes.js`, `js/storage.js`,
`js/ui.js`, no restart. The served files match the repo, and the live page (not signed in) shows the
box. Server backups: `backups/pre-luck_20261228.tar.gz` and `backups/pf1cb_data_pre-luck_20261228.json`.

## 2026-12-26 — The homeland's language and Nemedian come free DEPLOYED `a517bbea616a` (2026-12-27)

Owner: everyone gets their native language free; born in Cimmeria, they speak Cimmerian.

- `D.HOMELAND_LANGUAGE` (`js/data/core.js`) gives each of the 23 homelands its language.
- With the "Native language" box left alone, it shows the homeland's and follows a change of homeland.
  Worked out, not stored (`E.nativeLanguage`), so it reaches characters already saved.
- A different native language picked in the box stays, and the homeland's is free beside it.
- A language already picked as an extra, now the homeland's, comes off the extras list.
- Save and Rules Check ask only when there is neither a homeland nor a chosen language. This replaces the
  required choice of the entry below.
- Nemedian is now free to every character, not only imported ones (owner: "Nemedian for all").
- No Asgard homeland, so an Aesir still picks that language in the box.

Engine suite 311, the rest unchanged, all mutations caught. New tests on the old code: 6 fail. Checked
in the browser with no server; not tried signed in.

Undo: copy the `backups/*_pre-20261226_homelang` files back over the originals.

Deployed 2026-12-27: `js/data/core.js`, `js/engine.js`, `js/ui.js`, no restart. The served files match the
repo. On the live page, not signed in, a Cimmeria homeland showed Cimmerian and Nemedian free.

Server backups taken before the deploy: `backups/pre-homelang_20261226.tar.gz` and
`backups/pf1cb_data_pre-homelang_20261226.json`.

## 2026-12-26 — Advanced Player's Guide class archetypes DEPLOYED `290a7d992640`

Owner: "Add them". 82 archetypes: Barbarian 10, Bard 9, Druid 15, Fighter 12, Monk 10, Paladin 6,
Ranger 8, Rogue 12. The APG has none for Cleric, Sorcerer or Wizard.

- `tools/import_psrd_archetypes.py` writes `js/data/archetypes.js` from the PSRD APG database.
- Picked per class in the Class Features card; more than one if they change different features.
  Stored in `ch.archetypes`; a weapon the archetype asks for is in `ch.archetypePicks`.
- `E.classDef(ch, cls)` is the class with its archetypes applied. Replaced features stop counting
  (fast movement, trap sense, DR, uncanny dodge, bravery, armor and weapon training, Stunning Fist,
  wild shape level, favored enemy and terrain, mercy, companions, spells), and new feats, class
  skills, proficiencies and always-on bonuses apply.
- Situational bonuses stay as text.
- Not modelled: Magician's extra spells known, Sacred Servant's domain slot, Detective's added spells,
  the extra or replacement domain lists of the Blight and Urban Druid (not in the nature bond dropdown).

No `server.js` change (`js/` is served and build-stamped as a directory). Engine suite 303, the rest
unchanged, all mutations caught including the new `noarchetype`. New tests on the old engine: 66 fail.
Checked in the browser with no server; not tried signed in or in print.

Server backups `backups/pre-archetypes_20261226.tar.gz` and `backups/pf1cb_data_pre-archetypes_20261226.json`;
no restart. Served files match local; unsigned `/builder/api/characters` is 401.

Undo: copy the `backups/*_pre-20261226_archetypes` files back over the originals and delete
`js/data/archetypes.js` and `tools/import_psrd_archetypes.py`.

## 2026-12-26 — Class skills from domains, traits, a talent and the Arcane bloodline DEPLOYED `92eaacc0a9f7`

Owner asked for class skills to give +3 once ranked. That was already built for all 17 classes (lists
checked against CRB/APG), Oracle mysteries, cavalier orders and most bloodlines. These gave nothing:

- Domains Animal, Knowledge, Trickery; the Druid's Animal nature bond; the Survivalist rogue talent.
- 24 APG traits. 12 name a skill; 12 let the player pick one.
- The Arcane bloodline (any one Knowledge).

`E.classSkillGrants` (`js/engine.js`) lists them; the trait and domain tables are in code because the
data files are generated. Picks are stored in `ch.classSkillPicks` and chosen at the top of the Skills
card. Traits' +1 bonuses are still not applied, nor is Wisdom in the Flesh's use of Wisdom.

Suites: engine 223, the rest unchanged, all mutations caught. New tests on the old engine: 6 fail.
`engine_tests.js` now loads `choices.js`. Checked in the browser with no server.

Server backup `backups/pre-classskills_20261226_classskills.tar.gz`; no restart.

Undo: copy the `backups/*_pre-20261226_classskills` files back over the originals.

## 2026-12-26 — Kingdom languages, a required native language, no "Common" DEPLOYED `01df048c4520`

Owner: language choices based on kingdoms, no "Common", and the player must pick a native language.

- `D.LANGUAGES` (`js/data/core.js`): 24 entries, one per homeland in the list plus Aesir.
- New "Native language" box beside Homeland. Never filled in for you, not from Homeland or an import.
- "+ Language" adds a dropdown of the same list, minus the native one and any already picked. A language
  typed on an older save is still shown, with its ×. New ones cannot be typed.
- "Common" is stripped from old saves when they open (`E.cleanLanguages`, `S.migrate`).
- Imported characters speak Nemedian free, so the party shares a language (`E.freeLanguages`). It is
  worked out from `ch.twoSnakes`, not stored, so characters imported earlier get it too. Characters built
  from scratch do not.
- Save is refused for a player with no native language; the DM is let through. Rules Check flags it for
  everyone. This is a check in the page only: `server.js` is unchanged.
- A re-import from Two Snakes keeps the languages already chosen (`adoptImport`). Not tried with a real import.
- The number of extra languages is not limited.

Suites: engine 212, import 455, server 99, class table 130, storage 27, level up 323, all mutations caught.
New language tests on the old code: engine 10 fail, storage 1 fails;
the Nemedian tests without the rule: engine 3 fail, import 1 fails. Checked in the browser with no server: the Save
block, both dropdowns, reload. Not tried signed in.

Server backup `backups/pre-languages_20261226_languages.tar.gz`; no restart.

Undo: copy the `backups/*_pre-20261226_languages` files back over the originals (`*_pre-20261226_nemedian`
undoes only the free Nemedian).

## 2026-12-24 — The DM's list shows players' saved characters. DEPLOYED `c4eda3615b69`

Owner, signed in as DM, could not see what players had imported. The server sent them all; the
picker then hid any stamped by another person's browser (the rule that keeps two players on one
browser apart). The DM's local check had missed it because its test character had no stamp.

- The DM now lists every character saved on the server, labelled "— owner". Unsaved drafts stay
  private: the DM sees an import only after the player presses Save.
- The DM's import never matches, replaces or deletes a player's character.
- The DM's cached copy of a character deleted or replaced on the server is dropped on the next
  load, unless it has unsaved edits.
- Tests: 26 storage (old `storage.js` fails 3; removing the import guard fails 1), 197 engine,
  99 server, 454 import, 323 level-up, 130 class table. Checked on screen locally.

Undo: copy `backups/storage.js_pre-20261224_dmview`, `ui.js_pre-20261224_dmview` and
`storage_tests.js_pre-20261224_dmview` back over `js/storage.js`, `js/ui.js`, `storage_tests.js`.
On the server: `/opt/pf1cb/backups/pre-dmview_20261224_190832.tar.gz` (both 2026-12-24 changes;
no restart needed).

## 2026-12-24 — No spending more skill ranks than the character has. DEPLOYED `c4eda3615b69`

Owner: block overspending the total too, not only one skill past the level.

- A Ranks box takes no more than it already holds plus what is left, and never more than the
  level. Past that it is set to the most allowed, with the reason, for the DM too. `E.rankLimit`,
  `E.cappedRanks(ch, name, value)`.
- A character already over budget (lower level or INT) can keep or lower ranks, not raise them.
- Companion skills unchanged.
- Tests: 197 engine, 99 server, 454 import, 323 level-up, 19 storage, 130 class table; 6 new or
  changed engine checks fail on the old engine. Checked on screen locally.

Undo: copy `backups/ui.js_pre-20261224_totalcap`, `engine.js_pre-20261224_totalcap` and
`engine_tests.js_pre-20261224_totalcap` back over `js/ui.js`, `js/engine.js`, `engine_tests.js`.
On the server: `/opt/pf1cb/backups/pre-dmview_20261224_190832.tar.gz` (both 2026-12-24 changes;
no restart needed).

## 2026-12-23 — A skill takes no more ranks than the character's level. DEPLOYED `b0297d0e9d71`

Owner: at level 3 no more than 3 ranks in any one skill; bonuses come on top.

- Typing a higher number in a skill's Ranks box sets it to the level and says why, for the DM too.
  With no class level the cap is 0. `E.cappedRanks`.
- A rank already over the cap (after lowering a level) is left until edited; the rules check flags it.
- The total number of ranks spent is still only warned about. Companion skills unchanged.
- Tests: 192 engine; checked on screen locally.

Undo: copy `backups/ui.js_pre-20261223_rankcap`, `engine.js_pre-20261223_rankcap` and
`engine_tests.js_pre-20261223_rankcap` back over `js/ui.js`, `js/engine.js`, `engine_tests.js`.
On the server: `/opt/pf1cb/backups/pre-rankcap_20261224_002429.tar.gz` (no restart needed).

## 2026-12-23 — A magic item's effect opens in a pop-up. DEPLOYED `85bf038a3952`

Owner: scrolling a long effect in the tiny table box was ungainly.

- The Effect cell of Magic Items shows the first three lines, no scrollbar. Clicking it opens a
  pop-up with the whole text in a box that grows to fit, still editable (Close, × or Escape).
- A printed sheet now shows the whole effect (the old box was two rows).
- The name column keeps a minimum width so a long effect cannot squeeze it.
- Checked locally on desktop and at phone width; print not looked at.

Undo: copy `backups/ui.js_pre-20261223_effectpopup` to `js/ui.js` and
`backups/styles.css_pre-20261223_effectpopup` to `css/styles.css`.
On the server: `/opt/pf1cb/backups/pre-effectpopup_20261224_001639.tar.gz` (no restart needed).

## 2026-12-23 — "Items with undiscovered effects": move items there, check off effects. DEPLOYED `6aeaeef2cf8a`

Owner: the DM should be able to move an item off a player's sheet into this card and check which
effects the player sees.

- The "Mysteries" card is now "Items with undiscovered effects". Clues are now "Effects".
- DM only: an "Undiscovered" button on each magic item, gear and weapon row. A magic item's note
  becomes unchecked effects (split at "Drawback:"; the importer's "DM to rule" remark goes to the
  DM-only truth). A gear item's note becomes what the player can see.
- A weapon stays in the weapon table, for its attack line, marked "effects undiscovered".
- Each effect has a checkbox. Checking it shows it on the player's sheet. "Put back" returns a moved
  item to its list and deletes the effects listed for it.
- The move changes only what is LISTED: the character record is not rewritten (the entry's `from`
  claims one row, `E.claimedRows`), so weight, bonuses and attacks are unchanged and a player's
  older copy cannot undo it. Armor and shields cannot be moved.
- Server: items keep `from`; an effect may now be 2000 characters (was 600). Needs a `pf1cb` restart.
- Tests: 189 engine, 99 server, 454 import, 323 level-up, 19 drafts, 130 class table; the new ones
  fail on the old code. Checked on screen locally as DM and player; print not looked at.

Undo: copy `backups/*_pre-20261223_undiscovered` back over `js/ui.js`, `js/engine.js`, `server.js`,
`character_builder.html`, `engine_tests.js`, `server_tests.js`.
On the server: `/opt/pf1cb/backups/pre-undiscovered_20261224_000932.tar.gz`; unpack in `/opt/pf1cb` and restart `pf1cb`.

## 2026-12-23 — Magic scan run on 42 unjudged items. DEPLOYED `266b2556ec8e`

Items on 7 captured or dead characters had never been judged, so they imported as ordinary gear. Ran
`node scan_magic.mjs --run` (owner approved, $0.46). New: Quenton Twohands' serpent brooch (magical);
Torvach the White Wolf's warding herb bundle and Torvach's bone token (uncertain). The other 39 are
ordinary. The table is now 17 magical, 28 uncertain. Import tests: 454 pass. Only affects imports made
after deployment.

Undo: copy `backups/magic_scan.pre-scan-2026-12-23.json` to `magic_scan.json` and
`backups/magic_import.pre-scan-2026-12-23.js` to `js/data/magic_import.js`.
On the server: `/opt/pf1cb/backups/pre-magicscan_20261223_235359.tar.gz` holds both old files (no restart needed).

## 2026-12-23 — Hidden magic items with clues the DM reveals. DEPLOYED `5c19fcc074bf`

Owner: no magic can be bought; items are figured out as their effects are discovered; high Perception
rolls give clues.

- A "Mysteries" card on Items & Wealth. Signed in as DM: add an item (name, what they can see, clues
  with Perception numbers, the truth), "Show to player", and "Reveal" each clue. A player sees only
  shown items and revealed clues, never the numbers or the truth. An open sheet picks up a reveal
  within 20 seconds.
- Kept on the server in `DATA.items`, never in the character record. New `GET`/`PUT /api/items/:id`;
  only the DM can write. An imported character's items are keyed by its pregame identity, so they
  survive a re-import; a character built from scratch, by its id.
- Only the DM sees "+ Add magic item" and can set weapon, armor or shield enhancement. These are
  screen controls only: the server does not check what a character record contains.
- Items already on a sheet stay. Item-crafting feats are unchanged.

11 new server tests (9 fail against the old server; the other 2 check that nothing leaks). Full `test.sh` passes:
184 engine, 454 import, 97 server, 130 class table, 19 drafts, 323 level-up, plus mutation runs.
Browser-checked locally as player and DM with a stand-in sign-in, and at phone width. Not tried with a
real sign-in or in print. **`server.js` changed: deploy needs a `pf1cb` restart.** Files: `server.js`,
`server_tests.js`, `js/storage.js`, `js/ui.js`, `character_builder.html`, `css/styles.css`.

Undo: copy the `backups/*_pre-20261223_hidden` files back.

## 2026-12-23 — Six spells greyed out for players. DEPLOYED `4b1b10eb9ade`

Owner does not allow these in this adventure, but wants them kept for NPCs: Detect Magic,
Invisibility, Fly, Identify, Arcane Sight, Rope Trick.

Discussed and left ALLOWED by the owner: Vanish, Zone of Truth, Detect Thoughts, Speak with Dead, Create
Water, Goodberry, Create Food and Water, Endure Elements. Main characters stop at 6th level, so spells
above 3rd level need no restriction. Without Identify, Detect Magic and Arcane Sight, players have no
spell for working out a magic item.

- The list is one line: `E.BANNED_SPELLS` in `js/engine.js`.
- Players see them greyed in "+ Add spell" (cannot be chosen) and disabled in the slot drop-downs.
  Signed in as DM they are still greyed but can be chosen.
- One already on a sheet is kept, greyed and marked "not for players". Nothing is deleted, and it
  still counts toward spells known or slots filled.
- Not covered: Potion of Invisibility and class powers that grant invisibility or flight.

5 new engine tests (4 fail against the old engine; the fifth checks nothing was removed). Full
`test.sh` passes: 184 engine, 454 import, 86 server, 130 class table, 19 drafts, 323 level-up, plus
mutation runs. Browser-checked locally as player, and as DM by setting the role in the page. Not tried
with a real sign-in; the browser check used the first three names only. Files: `js/engine.js`, `js/ui.js`, `css/styles.css`, `engine_tests.js`.

Undo: copy the `backups/*_pre-20261223_bans` files back.

## 2026-12-23 — A Druid's "+ Add spell" pick fills a slot. DEPLOYED `e897996ae361`

Owner saw Hakim (Druid 2) with 6 recorded 1st-level spells and 0 of 3 slots filled. A Cleric, Druid,
Paladin or Ranger prepares from the whole class list, so the recorded list never reached the slots.

- "+ Add spell" now puts such a pick in the first empty slot of the spell's own level (`E.openSlot`).
  With none left it is listed but cannot be chosen ("no open 1st-level slot"). A higher slot is only
  used through the drop-downs under Casting.
- The list shows what is in the slots, one entry per spell, marked "prepared" or "prepared ×2". Older
  recorded picks are kept and marked "not prepared". × takes one copy out of a slot; on an unprepared
  entry it removes the record.
- Wizard, Witch, Alchemist and spontaneous casters are unchanged. So is a spell that a multiclass
  character also has on one of those lists: it is recorded.

9 new engine tests (they fail against the old engine). Full `test.sh` passes: 179 engine, 454 import,
86 server, 130 class table, 19 drafts, 323 level-up, plus mutation runs. Browser-checked locally with a
made-up druid. Not tried signed in, on a phone width or in print view. No `server.js` change, no restart.
Files: `js/engine.js`, `js/ui.js`, `engine_tests.js`.

Undo: copy the `backups/*_pre-20261223_slotpick` files back.

## 2026-12-23 — The Spells section says how many can be chosen and how many are open. DEPLOYED `d1de8b1ae06c`

Owner asked for the number that can be chosen per level, and the open slots, at the top of the Spells section.
One block per casting class (`E.spellBudget` in `js/engine.js`, drawn by `renderSpellBudget` in `js/ui.js`):

- **Spontaneous** (Bard, Sorcerer, Oracle, Inquisitor, Summoner): per level, can choose / chosen / open.
- **Prepared** (Cleric, Druid, Paladin, Ranger, Wizard, Witch, Alchemist): per level, slots today / filled / open.
- **Wizard, Witch** also: free spellbook or familiar entries, 3 + INT mod at 1st level then 2 per level,
  cantrips free. **Alchemist**: 2 + INT mod, then 1 per level. INT is taken without level increases or items.
  Copied spells are extra, so this is a count, not a limit.
- A level the ability score is too low for says "needs CHA 12" in place of the open count. Nothing new is
  blocked.
- The spell list is not tagged by class, so on a multiclass a recorded spell on two of its lists is not
  counted; the block says how many. For Sorcerer/Wizard that is nearly every spell.

Also: the Wizard's Spellbook text said "three 1st-level spells per point of INT bonus" (now "three, plus one
per point"), and the Casting card labelled cantrips "0th".

14 new engine tests (all fail against the old engine). Full `test.sh` passes: 170 engine, 454 import,
86 server, 130 class table, 19 drafts, 323 level-up, plus mutation runs. Browser-checked locally, desktop and
phone width. No `server.js` change, no restart. Files: `js/engine.js`, `js/ui.js`, `js/data/classes.js`,
`css/styles.css`, `character_builder.html`, `engine_tests.js`.

Undo (this change only, keeps the picker change): copy the `backups/*_pre-20261223_budget` files back.
On the server, `/opt/pf1cb/backups/pre-spells_20261223_223808.tar.gz` undoes both spell changes (unpack in `/opt/pf1cb`).

## 2026-12-23 — Spells you cannot cast cannot be chosen; pickers show the whole list. DEPLOYED `d1de8b1ae06c`

Owner asked: the spell selection looked limited, and a spell beyond your ability could be picked with only
a warning.

- `+ Add spell` lists spells you cannot cast **last, greyed, with the reason, and not clickable**. The class
  level must reach the spell level and the casting ability must be at least 10 + the level
  (`E.spellAccess` in `js/engine.js`).
- It looked limited because every picker stopped at 60 rows until you searched. That cap is gone (spells,
  feats, items, gear, weapons). Books are unchanged: Core Rulebook and Advanced Player's Guide.
- The spells-known limit for spontaneous casters is still only a warning: blocking it would stop bloodline
  and mystery bonus spells from being added.
- Spells already on a character that are above its level keep their badge; nothing is removed.

Five new engine tests (they fail against the old engine). Full `test.sh` passes: 156 engine, 454 import,
86 server, 130 class table, 19 drafts, 323 level-up, plus mutation runs. Browser-checked locally with a
made-up Wizard. No `server.js` change, no restart. Files: `js/engine.js`, `js/ui.js`, `css/styles.css`,
`engine_tests.js`.

Undo: copy the `backups/*_pre-20261223_spells` files back.

## 2026-12-23 — Pick traits from a list. DEPLOYED `7409dc7af421`

`+ Trait` now opens a searchable list of 63 traits from the Advanced Player's Guide (combat, faith, magic,
social, human, regional, religion), with the book's text. `+ Custom trait` keeps the old typed box. A
chosen trait shows its text on the sheet. Two from the same list gets a warning, not a block. Left out:
non-human race traits and the three campaign traits written for another adventure. Trait bonuses are
**not** added to the numbers.

New: `js/data/traits.js` (generated by `tools/import_psrd_traits.py`). No `server.js` change, no restart.

Undo: copy the `backups/*_pre-20261223_traits` files back and delete the two new files, or on the server
unpack `/opt/pf1cb/backups/pre-traits_20261223_222148.tar.gz` in `/opt/pf1cb`.

## 2026-12-23 — Two entries the story says they should not have. DEPLOYED `c63cea5f68fc`

Found reading the three chosen characters' stories. `D.IMPORT_GONE` (in `js/data/lost_items.js`) leaves
out Brock's `marked shrine stone` (×4; the stones went back into the shrine circle) and Testikles'
`carved wooden token (sleeping figure)` (one token recorded twice; the plain `carved wooden token`
stays). Matched by character name and exact item name, so nobody else is affected. No restart.

A saved build made earlier keeps what it has: import again, or remove the entry with its × button.
New tests fail against the old code. The quantity test now uses a different magic item as its example.

Undo: copy the `backups/*_pre-20261223_extras` files back, or on the server unpack the
`/opt/pf1cb/backups/pre-extras_*.tar.gz` in `/opt/pf1cb`.

## 2026-12-23 — Arduin stat changes counted once. DEPLOYED `e7d98000845b`

The game adds an Arduin's stat changes into the stored scores (`applyArduinMods`, at creation and on a
DM reroll). The import put those scores in the boxes and the engine added the changes again. The import
now takes them out of the box, so the sheet shows each once; the comparison for "was X on import" uses
`twoSnakes.importedBase`. No restart.

Affected: Baelzar and Quenton Twohands, the only captured characters with stat changes. All 24 now show
the game's scores plus the +2 STR / +2 CON. No saved build held either. Some older tests had asserted
the double count and were corrected. 451 import tests pass; eight fail against the old code.

Undo: copy the `backups/*_pre-20261223_arduin` files back, or on the server unpack
`/opt/pf1cb/backups/pre-arduin_20261223_215412.tar.gz` in `/opt/pf1cb`.

## 2026-12-23 — Laaar's seized sword, and a flag on changed scores. DEPLOYED `0bd6e1adb621`

From the players' chat (Bill). No restart (`server.js` unchanged). Served files match.

- **Seized during the capture scene.** The import reads the final inventory, so anything taken at
  capture was missed. New `js/data/lost_items.js` lists such things by character name; Laaar gets the
  dark sword and the copper disc under Magic Items, marked seized. To be added to as each chosen
  character's story is read (owner). A build imported before this needs importing again.
- **Changed scores.** The box under each score overwrites the imported value. Rules Check now says
  "STR was 17 on import, now 20". It does not block, and does not judge how high a rolled score is.

446 import tests pass; three of the new ones fail against the old code. All suites and mutation runs
pass. Run over all 24 captured characters: only Laaar changed, and no fresh import shows the flag.
Browser-checked locally as Bill.

**Found here, fixed in the entry above:** Arduin stat changes are counted twice. The game adds
them into the stored scores (`applyArduinMods`), and the Builder adds `arduin.mods` again
(`E.abilityScores`). Captured characters affected: Baelzar and Quenton Twohands.

Undo: copy the `backups/*_pre-20261223_sword` files back and delete `js/data/lost_items.js`, or on the
server unpack `/opt/pf1cb/backups/pre-sword_20261223_213909.tar.gz` in `/opt/pf1cb` and delete
`js/data/lost_items.js`.

## 2026-12-23 — Pregame weapons that arrived as gear. DEPLOYED `dc88e45f58e1`

Found while checking that the Builder was ready for the players: all 24 captured characters imported,
but some weapons stayed in the gear list. Only `js/import_twosnakes.js` changed (and `import_tests.js`).
No restart. Served file matches the local one byte for byte.

- **Bugs:** "shortsword" (one word) is now Sword, short; "leather sap" is now a Sap (the table pass
  skips three-letter names).
- **Owner's picks:** broad sword = Longsword, staff = Quarterstaff, cudgel = Club, recurve bow =
  Shortbow, mace = Mace, light. These count only when the first phrase of the item ENDS with the word,
  so "staff contract translation" and "tree sap" stay gear.
- **Left as gear on purpose:** stabbing sword, short blade, blade, straight iron sword, short curved
  blade, stone hammer, woodsman axe.

Run over every item name in every live record before and after: 11 of 428 names changed, all intended.
438 import tests pass; seven of the new ones fail against the old matcher. All suites and mutation
runs pass. A character saved before this keeps the old gear list until imported again, which replaces
the saved build.

Undo: copy `backups/import_twosnakes.js_pre-20261223_weapons` and `backups/import_tests.js_pre-20261223_weapons`
back over the files, or on the server unpack `/opt/pf1cb/backups/pre-weapons_20261223_211721.tar.gz` in
`/opt/pf1cb`.

## 2026-12-23 — Leftover faults from the run notes (parts 1 to 3). DEPLOYED `59841a0d41d7`

Commit `092a259`. Served files match it byte for byte. No restart (`server.js` unchanged). Not tried
signed in on the live site. Undo: revert the commit, or on the server unpack
`/opt/pf1cb/backups/pre-leftover-monk_20261223_210515.tar.gz` in `/opt/pf1cb` and delete
`js/data/companions.js`. The player data as it stood before is beside it
(`pf1cb_data_pre-leftover-monk_20261223_210515.json`). The undo notes further down are for the
working copy before the commit.

1. **Weapon proficiency by name** matches whole names (`E.classNamesWeapon`): "Sword, short" and the
   crossbows count; "club" no longer covers Greatclub, nor "spear" Longspear.
2. **Monk AC bonus** stays when flat-footed, and is now in CMD.
3. **Armor Training** eases the armor's check penalty only, not a shield's or a load's.
4. **Repeatable feats** (`stacks`: the Extra feats, Fleet) no longer warn "Duplicate feat"; Extra Rogue
   Talent, Hex, Revelation and Mercy add a pick.
5. **1st-level favored class bonus** is asked for (Class Choices, the level-up box, a note).
6. **Undo** keeps whatever still fits one level lower; the confirm box lists what goes (`E.undoPreview`).
8. **Seized gear** adds no weight or value; "Got it back" counts it again.
9. **Skill Focus** matches loosely and flags an unknown skill.
10. **Over a heavy load** is warned. The heavy limit is now the table's (130 at STR 12, was 129).
11. **Awesome Blow** is in the list; the Arduin "Awesome Future" opens it at STR 20.
16. **Jotungrip** (Arduin "Big Hands"): a two-handed weapon in one hand, -2; without it, warned.
19. **Druidic** is listed for a Druid.
20. **Fighter bonus feats** are counted apart and take combat feats only.
21. **Craft / Perform / Profession** keep a specialty (half of item 21; formula tags not checked).


Part 2 (rules read on Archives of Nethys):

12. **Bombs** have a line: uses a day (Extra Bombs adds 2), ranged touch attack (Throw Anything, Weapon
    Focus (bomb)), damage, splash, Reflex DC, 20 ft.
13. **Rage** is a switch: +4 STR and CON (Raging Vitality +6 CON), +2 Will, -2 AC and CMD, HP and current
    HP follow, the CHA/DEX/INT skills it forbids are marked. Rounds a day are shown. Increased Damage
    Reduction adds DR 1 while raging.
14. **Wild shape** uses and duration, and **wild empathy** (druid and ranger each on their own level), are
    shown. No animal forms yet (owner question 2).
15. **Mutagen** and **Power Attack** are switches. Poison Resistance and Bravery are written under the saves,
    trap sense under saves and AC, DR beside AC.
21. **Alchemist 4th-level formulae:** eight wizard spells lost the tag (Black Tentacles, Dimension Door,
    Enervation, Ice Storm, Resilient Sphere, Solid Fog, Wall of Fire, Wall of Ice); five gained it
    (Neutralize Poison, Air Walk, Death Ward, Discern Lies, Spell Immunity).

The switches live in `ch.active`. Warnings, prerequisites, uses a day, skill ranks and spell slots are
worked without them; a new `switches` mutation in `test.sh` proves the tests see them.

(Numbers are those of the task list.) All suites and mutation runs pass: 143 engine, 422 import, 86 server,
130 class table, 19 drafts, 249 level-up. The new cases fail on the old code (28 of the first batch, all
the 16 and 19-21 cases, 20 of the part 2 cases). Checked in a browser on a local copy with made-up
characters; the import changes (9's pregame text, 21's specialty on import, weapon matching) were not
driven through a real import there. Print view and light theme not looked at.

Items 7, the forms of 14, 17 and 18 waited on the owner's choice at this point; part 3 has them.

Undo: copy `backups/*_pre-20261223_left21` back over the files; for `test.sh`, `css/styles.css` and part 2
alone, `backups/*_pre-20261223_part2` (engine.js, ui.js, character_builder.html, levelup_tests.js,
styles.css), `spells.js_pre-20261223_left21` and `test.sh_pre-20261223_left21`.

Part 3 (the owner's four answers, and the Monk run):

7. **Vague weapon names** import as weapons: hunting bow = Shortbow; knife, knives, dirk = Dagger; short
   heavy blade = Sword, short, only when no table weapon matches. Sheaths, sharpeners, strings and arrows
   stay gear.
14. **Wild shape forms** (`E.FORMS`, beast shape I and II, elemental body I): a Shape choice and
    natural attack rows in the In Play card; gear melds.
17. **Animal companion**: new `js/data/companions.js` (17 Core animals) and its own card.
18. **Spell preparation**: a dropdown per slot, cast ticks and "New day". A specialist wizard now gets the
    school slot, and clerics show their domain spells.
**Monk, all ten:** unarmed die; Maneuver Training; free Improved Unarmed Strike and Stunning Fist (listed
under Feats, with the Monk's own Stunning Fist wording); bonus slots with no prerequisites; a shield stops
fast movement; feature text; flurry numbers; ki pool and ki strike; Stunning Fist uses and DC; Still Mind
beside the saves.
**Two minor:** the blank sheet is dropped after an import; a title run into the Arduin text is taken off at
import (characters already imported keep it).

All suites and mutation runs pass: 143 engine, 428 import, 86 server, 130 class table, 19 drafts,
323 level-up. Against the old code, 69 of the 74 new level-up cases of 14, 17, 18 and the Monk fail, and 6
import cases (7 and the Arduin title); those that pass there are "stays as before" guards. Checked in a browser on a local copy with
made-up characters: Monk 7 with and without a shield, Druid 6 (forms, natural attacks, companion, typed
fields keep focus), Wizard 3 / Cleric 3 (prepare, cast tick, New day), phone width, an import. Found and
fixed there: the free Stunning Fist showed the feat's general count, and two speed boxes cut off their
hints. Not looked at: print view, light theme, the live site signed in.

Choices made while building, for the owner to overrule:
- Companion: advancement natural armor adds to the starting value; HP is the average d8 rounded down;
  pony and horse hooves are secondary until combat trained. Power Attack, Improved Natural Attack and Skill
  Focus picked as its feats change no numbers.
- Wild shape: melded gear still counts toward load; speed is what the player types (blank = own speed), and
  no class speed bonus is added to it.
- Flurry: Power Attack uses the flurry base attack.
- Rules read on aonprd.com: Druid, Beast Shape I/II, Elemental Body I, polymorph, the companion table and
  Core animals, companion lists, Monk. Spell preparation was not re-read: the wizard school slot and
  preparing a lower spell in a higher slot are from memory of the Core Rulebook.

Undo part 3: copy `backups/*_pre-20261223_part3` over the files; delete `js/data/companions.js` (its script
tag goes with the old character_builder.html). Two files had no backup, one sentence each, the "Animal
companion" text: `js/data/choices.js` and `tools/import_psrd_choices.py`. For the two browser fixes alone,
`backups/*_pre-20261223_part4` (ui.js, classes.js, styles.css).

## 2026-12-23 — Twelve fixes from a level 1-7 run of Laaar (Barbarian). DEPLOYED `ba54565280d7`

Found by importing Laaar (Bill's) from a read-only copy of live data and levelling them.

1. **Uncanny dodge** (Barbarian 2, Rogue 4) now keeps DEX and dodge bonuses in flat-footed AC and
   flat CMD.
2. **Extra Rage Power** adds a rage power pick.
3. **Rage prerequisites** (Extra Rage, Extra Rage Power, Raging Vitality) are checked, not "check by
   hand".
4. **Repeatable rage powers**: Swift Foot and Increased Damage Reduction warn only past three, Energy
   Resistance never.
5. **Chained rage powers** warn without the earlier one (`NEEDS` in engine.js). Spellbreaker (12th)
   and Spirit Totem, Greater (10th) got their levels, in choices.js and its generator.
6. **"hand axe"** and other two-word forms (great axe, short bow, war hammer) import as weapons.
   Characters imported before this keep them as gear: add by hand or import again.
7. **Armor without proficiency** now takes its check penalty off attacks and CMB, as the warning said.
8. **Shield without proficiency** does the same and is warned. A tower shield also takes -2 for anyone.
9. **Thrown weapons** (javelin, dart, shuriken, bolas) add STR to damage.
10. **Bastard sword and dwarven waraxe** held in two hands count as martial.
11. **Fleet** needs no or light armor and a light load.
12. **Intimidating Prowess** adds STR to Intimidate.

Tests: engine 143, import 421, server 86, class table 130, drafts 19, level up 190; mutation runs
pass. Against the old code the new cases fail (26 level up, 2 import). Re-checked in a browser on a
local copy; multiclass and undo were not repeated after the fixes.
Seen and left alone: class weapon proficiency by name misses inverted names (a Rogue, Bard or Monk
shows "not proficient" with "Sword, short"; a Monk with the crossbows); Extra Rage and Extra Rage
Power can be picked only once; rage has no rounds count or toggle; no overload warning.
Undo: revert the commit, or on the server unpack
`/opt/pf1cb/backups/pre-laaar12_20261223_122638.tar.gz` in `/opt/pf1cb`. No restart needed.

## 2026-12-23 — Eight fixes from a level 1-7 run of Testikles (Fighter). DEPLOYED `680d58a92da6`

Found by importing Testikles from a read-only copy of live data and levelling them. Sits on top of
the Brock fixes below; the two deploy together.

1. **Undo** put the old hit point block back, so damage taken since the level vanished. Undo now
   keeps damage, temporary and nonlethal points, and takes back only what the level added. The
   confirm box says so.
2. **Armor Training** now raises the armor's max DEX (+1 at 3rd, +2 at 7th).
3. **Armor Training** speed: medium armor no longer slows from 3rd, heavy from 7th. A load still does.
4. **Weapon Training** adds to attack and damage for the chosen group (`D.WEAPON_GROUPS`).
5. **"Fighter level N"** prerequisites are checked, not "check by hand".
6. **Class proficiency** meets feats that ask for Shield, Tower Shield, armor or simple weapon
   proficiency (`E.classProficiency`).
7. **Weapon typed beside a feat** ignores case, spacing and word order ("short sword"). A blank or
   unknown weapon is now flagged on the feat and in the rules check.
8. **Shield Focus / Greater** added a dodge bonus with or without a shield (and Greater added
   nothing). Now a shield bonus, only with a shield, not against touch.

Three engine tests expected full plate on a 3rd-level Fighter to keep max DEX 1; corrected to 2.
Tests: engine 143, import 417, server 86, class table 130, drafts 19, level up 126; mutation runs
pass. Against the old code the new cases fail (24 level up, 3 engine). Re-run in a browser on a
local copy.
Undo: this and the Brock entry are one commit; revert it, or on the server unpack
`/opt/pf1cb/backups/pre-brock-testikles_20261223_195148.tar.gz`. No restart needed.

## 2026-12-23 — Seven fixes from a level 1-7 run of Brock (Alchemist). DEPLOYED `680d58a92da6`

Found by importing Brock Brewerman from a read-only copy of live data and levelling them.

1. **Pregame quantities** were all imported as 1 (bombs x4, vials x12). Items and weapons keep them,
   a weapon line shows "×2", a magic item carries the count in its name. Characters imported
   before this keep 1: fix by hand or import again.
2. **Mutagen** text said +4 natural armor; the rule is +2.
3. **Brew Potion** is listed, and it and Throw Anything are granted (`grants` on the class): they
   count as held, take no slot, and picking one says so.
4. **Formula list**: 32 wrong alchemist tags removed (all cantrips, 25 others) and 9 added
   (Shield, Detect Undead, Heroism and more), checked against Archives of Nethys, levels 1-3.
   Level 4 tags were not checked.
5. **Extra Discovery** adds a discovery pick.
6. **Prerequisites** bomb, discovery and Craft (alchemy) 5 ranks are checked, not "check by hand".
7. **Current HP** that was typed follows the maximum whatever moves it, not only Level up.
   `hp.currentOf` records the maximum it was measured against.

Tests: level up 90, import 417, the rest unchanged; mutation runs pass. Against the old code the
new cases fail (18 level up, 4 import). Re-run in a browser on a local copy.
Undo: with the entry above (one commit, one server backup).

## 2026-12-23 — Nine fixes from a level 1-7 run of Hakim (Druid). DEPLOYED `a01927ea126f`

Found by importing Hakim from a read-only copy of live data and levelling them.

1. **Current HP** stayed at the pregame number (9 of 65 at 7th). Full health now imports blank, so it
   follows the maximum; an injury imports as the same amount of damage; `levelUp` moves a typed total
   by what the level added.
2. **Import message** said scores were unchanged. It now names the +2 STR / +2 CON.
3. **Nature Sense** +2 is added to Survival and Knowledge (nature), shown in the CLASS column.
4. **Druid domain** gives one extra slot per spell level, and the casting card lists its spells
   (read from the generated choice text).
5. **Spell Focus / Greater** raise the save DC of their school (`E.spellDC`).
6. **Flat-footed AC** keeps a Dexterity penalty.
7. **Import skill ranks**: pregame skills beyond the 1st-level budget are free (owner ruled, today).
   Computed from `twoSnakes.skillHints`, so already-imported characters get it too.
8. **"Profession (Sailor)"** maps to Profession; Craft and Perform specialties likewise.
9. **Prerequisites** "cast spells", "wild shape" and "Spell Focus (conjuration)" are checked, not
   flagged "check by hand". Other prose prerequisites still are.

Tests: import 413, level up 61, the rest unchanged; mutation runs pass. Against the old `engine.js`
and `import_twosnakes.js` the new cases fail (13 import, 16 level up). Re-run in a browser on a local
copy. Characters saved before this keep a stored current HP: clear the box to make it follow again.
Undo: revert the commit; on the server `/opt/pf1cb/backups/pre-hakim9_20261223_192552.tar.gz`. No restart needed.

## 2026-12-23 — Elemental bloodline asks for an element. DEPLOYED `e4dc3d139058`

Same shape as the dragon type: air, earth, fire or water, showing the energy type and the 15th
level movement (CRB, checked against legacy.aonprd.com). Lives in `engine.js`. The level-up suite
covers it and the two new cases that need it fail on the old code.
Undo: revert the commit; on the server `/opt/pf1cb/backups/pre-element_20261223_190205.tar.gz`.

## 2026-12-23 — Import message, level 4 ability, dragon type. DEPLOYED `ae9e0099c46f`

- **Import message** is built from what arrived (`IMP.describeImport`); it no longer claims an
  Arduin ability, hit points or scores that the record does not have.
- **Level 4** preselects no ability. Taking the level without one leaves it listed as still to
  choose, with a button to the scores.
- **Draconic** asks for a dragon type (CRB table, checked against legacy.aonprd.com). The list is in
  `engine.js` because `choices.js` is generated.
- Tests: import and level-up suites extended; the new dragon and message cases fail on the old code.
  The level 4 default has no automated test; checked in a browser.
- Undo: revert the commit; on the server `/opt/pf1cb/backups/pre-threefixes_20261223_190035.tar.gz`.

## 2026-12-23 — Five fixes from a level 1-7 run of an imported character. DEPLOYED `5536d2678d5f`

Found by importing Dude (Sorcerer) from a read-only copy of live data and levelling them.

- **"saved" after a reload.** The unsaved flag lived in page memory. It is now `ch.unsaved` in the
  draft, not sent to the server. Drawing a character no longer counts as an edit (`draw()` /
  `recompute()` in `ui.js`). An edit made while a save is in flight stays unsaved. Older drafts are
  settled at sign-in by comparing with the server's copy.
- **Sorcerer feats** were one too many from 3rd level: the bloodline feat starts at 7th (CRB).
- **"plain balanced knife" imported as a Lance.** Weapon names now match whole words; the pregame
  name is kept in the weapon's note. Across 210 item names this changed only that one.
  Builds already saved keep what they have; re-import to correct.
- **No warning for too many spells known.** Added `E.spellsKnownOver`. A spell a spellbook or
  full-list class could hold is not counted.
- **Unreadable text boxes** in the dark theme: unstyled inputs now take the theme.
- Tests: new cases in engine, import and storage suites; each new fix fails against the old code.
  The redraw part of the first fix has no automated test (no page harness); checked in a browser.
- Undo: `git checkout -- js css *_tests.js`, or `backups/*_pre-fivefixes_*`. On the server:
  `/opt/pf1cb/backups/pre-fivefixes_20261223_185029.tar.gz`.


## 2026-12-23 — Import offers captured characters only

Owner: active characters must not be importable. Dead ones are not listed either. Filtered before
duplicates are merged, so a live character reusing a name cannot hide the captured one.
Undo: `backups/*_pre-capturedonly_*`.

## 2026-12-23 — Level order, guided level-up, Riddle character, more feats and spells

- **Level order (bug).** HP rolls were indexed by position in class rows grouped by class, so a level
  added to an earlier row moved later rolls. Each level now has its own entry in `ch.track`.
- **Level up** button: one level, only what is new, undo (gear, coin and notes are not undone).
  Editing class rows by hand clears the undo history.
- **Riddle character**: one pick per player, held in `DATA.picks` (`GET/PUT/DELETE /api/picks`).
  Warns, does not block, when the run is not recorded as captured.
- **Build identity (bug).** Duplicates were matched on the Two Snakes key alone, and `ts_char:<player>`
  is a slot: importing a second character from it could delete the first build. Now player + name.
- **Feats +129, spells +372** (CRB + APG, spells 0-4) from SpoodBooter's data:
  `python3 tools/import_spoodbooter.py`. OGL notice in `js/data/ogl.html`.
- **Cavalier** no longer lists Knowledge (nobility) as a class skill. The other martial tables matched
  aonprd.com (one source).
- **Class choices** (second deploy, same day): a pick-list per choice on tab 2 (bloodline, domains,
  school, mystery, revelations, rage powers, talents, hexes, discoveries, order and others), from the
  Core Rulebook and APG: `python3 -I tools/import_psrd_choices.py <folder with book-cr.db, book-apg.db>`
  (PSRD-Data, branch release). Bloodline, mystery and order class skills are applied; their bonus
  spells and feats are shown as text only. Companions and eidolons stay free text.
- Tests: new `levelup_tests.js`; server and class table suites extended.
- Undo: `backups/*_pre-levelup_*`, or `git` (previous commit `2d00193`).

## 2026-09-10 — (p) NO UNNAMED CHARACTERS, AND DRAFTS BELONG TO WHOEVER MADE THEM. ✅ DEPLOYED `f4da6f28194a`

**Why.** The owner, with a screenshot of the picker showing four rows — `Dude`, `(unnamed)`,
`(unnamed)`, `Hakim`, `(unnamed)`, `Rango`: *"You should never save or have as a selection option
more than one (unnamed) character. Players shouldn't be able to save an unnamed character. Also,
if I'm logged in as player Bill, the only options that I should have available to me for import
at the characters I've played. I should not be able to see player James's characters to import."*

**Three claims; the third was already true, and saying so mattered more than "fixing" it.**

**1. Unnamed characters could be saved.** `doSave` refused only a *pristine* character, so
anything with a level or an import could be stored nameless. Now refused in `server.js` — the one
place every device shares, the same reasoning as the one-build-per-character rule — and in the
client, which says so in words and focuses the name field rather than showing a 400. Whitespace
is not a name, and the DM is not exempt.

**2. The picker accumulated identical `(unnamed)` rows, and showed another login's drafts.**
`S.list()` read **every** `pf1cb:char:*` key in localStorage with no owner and no filter. Two
distinct faults behind one symptom:

- Pressing **New** on an already-blank sheet minted another empty draft. It now recognises that
  a blank sheet *is* the new character.
- Empty unnamed drafts ("husks") are swept at boot, **after** identity is known — never before,
  because the sweep is scoped to the signed-in person and a sweep by nobody would reach into
  whoever used the browser last.
- An unnamed draft that **holds work is never deleted**; it is labelled by what is in it —
  `(unnamed · Sorcerer 1 · Sep 10, 05:07 PM)`. Losing somebody's unsaved character to tidy a
  menu would be a far worse bug than the one being fixed.
- Drafts now record who was signed in when written, and the picker shows only that person's. A
  draft from before this existed has no owner and is shown to everyone — hiding unsaved work is
  worse than one stale row.

**3. Import scoping was ALREADY correct, and is now pinned by a test.** The builder builds its
import list from the game's `/data/get` with the caller's own cookie, and Two Snakes' `canRead`
ends at `ownsKey(sess.user, key)`, which matches `ts_char:<user>` exactly and `ts_hist:<user>:`
by prefix. **Bill cannot see James's characters.** What the screenshot showed is the DM view —
the import dialog says so in as many words: *"you are the DM, so this is the whole table."*
`chronicles_tests.js` already asserted `/data/get` withholds another player's `ts_hist:`; it now
also asserts the **live** `ts_char:` slot, which is the one an importer actually reaches for, and
the seed gained `ts_char:alice` / `ts_char:bob` so the assertion is not vacuous — **before that,
it would have passed with no boundary at all.**

**Verification.**

- `./test.sh` green: engine 136, import 393, server **77** (was 73), class tables 124, **local
  drafts 12 (new suite)**. 742 assertions, 24 mutations.
- **`storage_tests.js` is new**, driving `storage.js` over a localStorage stub, with mutations
  `nohusk` and `noscope`; each kills exactly the assertions that depend on it.
- **`server_tests.js` now accepts a path argument** so a suite can be run against a backup. The
  four new refusal assertions **fail against the pre-change `server.js`** (copied to the repo
  root first — running it from `backups/` made `__dirname` wrong and 404'd every static file,
  which is a harness artifact and not evidence).
- Driven in the browser: three empty husks planted, reload swept them, the unnamed-with-work
  draft survived with a distinguishing label, **zero bare `(unnamed)` rows and no duplicate
  labels**, and pressing Save on an unnamed character moved focus to the name field and stored
  nothing.
- **A harness bug of mine, recorded because it cost a cycle:** the first `storage_tests.js` stub
  hid its entries behind a `Proxy`, `Object.keys()` came back empty, and all twelve assertions
  failed for a reason unrelated to the code under test.

**Not changed:** no constraint was loosened and no role gained or lost access. A player still
sees only their own; the DM still sees everything, deliberately.

**Activation.** `server.js` changed → **the service was restarted**, not just reloaded. Players
with the builder open must reload; `staleguard.js` will say so.

**Deployed 2026-09-10.** Build stamp **`f48a2fb38b48` → `f4da6f28194a`**. Verified: the deployed
`server.js` md5 matches local exactly (`392522fb…`), the refusal text is present in the file on
the box, the service came up on a fresh process, all **3 stored characters survived**, and the
served `storage.js`/`ui.js` are byte-identical to local. **Then the deployed `server.js` was
pulled back down and `server_tests.js` run against that exact file — 77/77** — so the guard is
proven in the bytes that are running, not merely in the bytes that were sent. VPS undo:
`/opt/pf1cb/backups/served_pre-namescope_20260910_*.tgz` (this one includes `server.js`) and
`pf1cb_data_pre-namescope_*.json`; a restore needs a restart.

**Undo.** `backups/*_pre-namescope_20260910_170311` (server, storage, ui, server_tests); delete
`storage_tests.js` and its two lines in `test.sh`. In Two Snakes:
`backups/chronicles_tests.js_pre-charkey_*`.

---

## 2026-09-10 — (o) EVERY FIELD IS EDITABLE. ✅ DEPLOYED `f48a2fb38b48`

**Why.** The owner: *"now I would like the ability to edit every field — whether manually
entering info into boxes or editing imported files. Edit functionality should be available to
both DM and to players. Do not remove other constraints on the various fields: I just want
players and dm to be able to edit their character sheets manually."*

Nothing here is gated on role. The builder has never had a player/DM split on editing — a player
already edits their own sheet and the DM edits every sheet — so "available to both" needed no
work, and no constraint was loosened: every warning, cap and rules check still fires exactly as
before. Two of them were deliberately left in place after asking: **race stays locked to Human**
(the other six Core races have no ability modifiers, size or traits in the data, so unlocking
would produce a silently wrong sheet, not a different one), and skill/feat/rank limits still warn.

**A survey first, because "every field" needed a definition.** Enumerating `blankCharacter()`
against every input on the page: weapons, HP rolls, gear, skills, feats, spells, specials, wealth
and notes already had editors, some in modals. The genuine gaps were **magic items (no editing at
all — only a delete button)**, `height` / `weight` / `eyes` / `hair`, `traits`, `languages`,
`hp.temp` / `hp.nonlethal` / `hp.misc`, `favoredSkillRanks`, the ability `house` and `misc` rows,
and the five misc adjusters — `initMisc`, `speedMisc`, `babMisc`, `cmbMisc`, `cmdMisc` — which
**the engine reads but the page could never set**.

**The interesting case is a computed total**, which has no box by nature. Chosen approach
(owner's call): both a modifier and a typed override.

- `E.OVERRIDABLE` + `E.applyOverrides` — 12 stats: AC, touch, flat-footed, three saves, BAB,
  initiative, speed, CMB, CMD, max HP. Adding a stat to that table is all it takes to make it
  overridable.
- **Overrides are applied LAST, after everything else is derived, and this is the whole design.**
  Anything earlier feeds back into the math: an overridden BAB would silently rewrite CMB, CMD
  and the entire attack routine, so one typed number would change half the sheet. Overriding a
  total means "print this number here" and nothing more. There is a test for each of those three
  non-leaks.
- `d.overridden` marks which totals are a person's word; `d.computed` keeps what the sheet
  thinks, so the reset button has somewhere to go and the player can see the difference.
- **The rules check says so out loud** — *"AC is set by hand to 21; the sheet computes 9"* — at
  `info` severity, because editing is legal, not a fault. An overridden and a computed AC are
  otherwise indistinguishable on a printout; the print stylesheet marks them with an asterisk.
- Clearing the box **removes** the override rather than storing 0 — otherwise "I changed my mind"
  silently becomes "my AC is zero". `0` itself is a legitimate override (a speed of 0) and is
  preserved, which is why the check is `=== undefined || === null || === ''` and not truthiness.

**Also added.** Click-to-edit on every vital, save total and the three AC numbers, each with a ↺
reset · an **Adjustments** modal holding all five misc adjusters, HP temp/nonlethal/misc,
favoured-class HP and ranks, the ability wheel-bump and misc rows, and a list of every total
currently set by hand · **magic item rows are now fully editable** (name, slot and effect —
an imported item's name and note are somebody's reading of a story, and the DM's word beats
both) · `height`, `weight`, `eyes`, `hair` on the identity strip · a **Traits & Languages** card.

**Verification.**

- `./test.sh` green: engine **136** (was 119), import 393, server 73, class tables 124.
- **`engine_tests.js --mutate=nooverride` added** and wired into `test.sh`; it makes the override
  layer a no-op and **kills exactly the 10 assertions that depend on it**, correctly leaving the
  no-leak and blank/garbage assertions standing — those describe the computed sheet.
- **Driven in a browser, not just unit-tested**: clicking AC opened an input, Enter committed,
  the card showed 21 with "by hand · computes 9 ↺", the rules check named it, ↺ restored 9 and
  removed the notice. The Adjustments modal renders 22 fields in 4 sections; a magic item's name
  and effect were edited in place; a trait row added.
- Legacy characters saved before today (no `overrides` key at all) derive unchanged, and an
  override survives an export/load round trip.

**Two corrections worth recording, because both were mine.** Driving the initiative adjuster I
read `+2` after typing `+3` and called it a bug; **Hakim's DEX is −1**, so −1 + 3 = +2 was correct
arithmetic — confirmed by driving three values (0 → −1, 3 → +2, 5 → +4). In the course of that I
also claimed the engine did not read `initMisc`/`speedMisc`; it does, on both counts
(`init = mods.dex + (ch.initMisc || 0)` and `speed += … + (ch.speedMisc || 0)`).

**One real fix came out of it.** The override input committed only via `blur()`, which is a no-op
on an element that never took focus — the typed value was stranded in a box nobody would look at
again. Enter now commits directly, with `change` as a second path and a `done` flag against
double-commit.

**Activation.** Static files — browser reload. **Anyone with the builder open must reload**;
`staleguard.js` will say so, since the stamp moved. This matters more than it did last time:
**three characters are now stored on the live server**, up from one, so people are using it.

**Deployed 2026-09-10.** Build stamp **`199098f5da62` → `f48a2fb38b48`**. Verified from outside
the box: five served files byte-identical to local, `applyOverrides` present in the served
`engine.js`, `ov-target` in the served stylesheet, the Adjustments button in the served page, and
**`engine_tests.js` run against the downloaded production bytes passes 136/136** — with a live
check confirming AC 12→21 and BAB 3→9 while CMB stays at 6. Service active, all three stored
characters intact, and `node_modules` correctly absent from the box. VPS undo:
`/opt/pf1cb/backups/served_pre-fulledit_20260910_*.tgz` and `pf1cb_data_pre-fulledit_*.json`.

**Undo.** `backups/*_pre-fulledit_20260910_163814` (engine, ui, html, engine_tests) and
`backups/styles.css_pre-fulledit_*`; drop `nooverride` from `test.sh`.

---

## 2026-09-10 — (n) THE SCAN BECOMES A TOOL, AND ONLY LOOKS AT WHAT CHANGED

**Why.** The owner: *"Since the items from captured or killed PCs should never change, can you
ensure that the next snapshot only updates the table with newly captured or killed players?
There is no sense in scanning the records again, unless I look at the results and am not happy
about what made it into the table."*

Exactly right, and it is now the design. **A captured or dead character is finished** — their
loadout cannot change again, so a verdict about their possessions is permanent. An active
character is still picking things up, and only captured characters enter the Main Game
(RIDDLE_OF_STEEL §2) — judging them now buys a verdict that may be stale next week.

**`scan_magic.mjs`** (new, checked in) with **`magic_scan.json`** (new, checked in — the
provenance record of every verdict ever reached, *including the ordinary ones*, which is what
makes "have we judged this already?" answerable at all; the shipped table holds only the
non-mundane and cannot serve as that record).

| command | does |
|---|---|
| `node scan_magic.mjs` | says what it would scan and what that would cost. **Spends nothing.** |
| `--run` | scans the new captured/dead items and updates the table |
| `--table-only` | rebuilds `js/data/magic_import.js` from the ledger |
| `--rescan "hakim"` | re-judges matching entries — the "I'm not happy with the table" path |
| `--rescan-all --run` | discards the ledger and judges everything again |
| `--include-active` / `--include-kit` | widen the net |

**A dry run is the default and spending needs `--run`.** That is enforced in code, not in a note
at the top of the file — the first full scan cost $3.64 and the owner tracks his credits.

**It found a bug in the original scan.** The first pass required a search word longer than three
characters, so items named `ale`, `bag`, `box`, `map` and two `iron key`s were **silently dropped
and never judged at all**. The tool has no such filter and surfaced all six. Judged for **$0.02**;
all six ordinary, so the shipped table is unchanged at 42 entries and the ledger is now complete
at **356**.

**Verification.**

- A second dry run reports **TO SCAN: 0** — the incremental logic actually excludes what it has
  already seen, rather than merely claiming to.
- `--table-only` twice running produces a **byte-identical** file (md5 `7650129…`).
- `--rescan "jade cylinder"` drops exactly 1 verdict, reports it, and — being a dry run — leaves
  the ledger at 356 untouched.
- **New tests pin the table to the ledger**: every non-mundane verdict reaches the table, the
  table invents nothing the ledger lacks, verdicts agree, and mundane judgments are recorded but
  never shipped. Import suite **389 → 393**; `--mutate=nomagic` fails them.
- The extractor is **piped** to the VPS over stdin, not interpolated into the remote command
  line — the first version did the latter and died on shell-eaten backslashes. The data file
  never leaves the box; only item names, descriptions and story passages come back.

**Not deployed, and does not need to be:** the 42 verdict rows are byte-identical to what is
live. Only the generated file's header comment changed. Live build remains `199098f5da62`.

**Undo.** Delete `scan_magic.mjs`, `scan_magic_prompt.txt` and `magic_scan.json`; the shipped
table stands on its own.

---

## 2026-09-10 — (m) MAGIC ITEMS COME OUT OF THE GEAR PILE. ✅ DEPLOYED `199098f5da62`

**Why.** The owner: *"in the equipment tab, for each character, there were items within the
narratives that were clearly of a magical nature. But all of these items have been lumped in with
the equipment ... most of these items were identified in the character ledgers."*

**The first attempt was wrong, and the measurement said so before the owner did.** A predicate
over item names and ledger prose, run across all 455 distinct real items, produced 12 hits of
which at least 3 were plainly wrong: it convicted the standard-issue `dark hooded cloak` (carried
by **eleven** characters) because its description says it "swallows light", took the issued cleric
`silver amulet of their deity` for its "warm to the touch", and matched `ward` **inside
"rewards"** and `charm` **inside "charming"**. It was also blind to `jade cylinder`, which carries
no description at all. The owner: *"pattern matching against things like 'charm' or 'magic' isn't
going to cut it."* This is the fifth time a word list has failed in this project.

**What replaced it: a lookup, decided once by reading the actual narrative.** With the owner's
authorisation to scan the stories, every item that appears on only one or two characters — the
acquired ones, as opposed to the issued kit — was extracted from the live story logs together
with each turn that mentions it and one turn of context either side. 350 items, ~250k tokens of
context, judged by `claude-opus-5` against a low-magic Hyborian standard: say magical only where
the narrative shows a property ordinary matter cannot have; a holy symbol, a grimoire, a component
pouch and a bloodline heirloom are ordinary equipment however numinous the prose; answer
`uncertain` rather than guess. **Measured cost: $3.64.**

**Verdicts: 16 magical, 26 uncertain, 308 ordinary** — frozen into `js/data/magic_import.js`,
keyed on character + item. The builder now performs a LOOKUP and never a guess; an item absent
from the table is ordinary gear, and nothing is inferred from its name.

The judgments are specific in a way no regex could be: Hakim's `tarnished iron diadem` "held the
creature animate and radiated a pressing cold ... the moment the crown was struck free, the cold
broke"; Brona's `iron finding rod` "leans and pulls of its own accord — a steady patient lean,
like a compass needle finding north"; Akiro's `dull grey metal staff` weighs almost nothing and
"the crowd parts around it — nobody touching it, nobody quite looking at it either". And the same
pass declined `bronze serpent amulet` as worked bronze off a corpse.

**What changed.**

- `js/data/magic_import.js` — **new**, generated. 42 entries. Loaded by `character_builder.html`
  and by the three test suites.
- `js/import_twosnakes.js` — `I.magicVerdict()` (lookup) and `I.magicNote()` (the Effect text).
  A judged item routes to `ch.magic` and **leaves the gear list**; checked BEFORE the weapon
  match, so Akiro's staff is not filed as a quarterstaff with its contract clauses in a footnote.
- `js/ui.js` — `renderMagic` showed `def.desc` and nothing else, so an imported magic item
  rendered an **empty Effect column**; it now falls back to the row's own note.
- The note states what the story established and the drawback, never an invented bonus (no
  "+1 to hit") — nobody has cast detect magic on these. `uncertain` items are prefixed
  **UNCONFIRMED ... DM to rule** and still surface, because that bucket is exactly what the owner
  was losing in the gear list.

**Verification.**

- `./test.sh` green: engine 119, import **389** (was 379), server 73, class tables 124.
- **`import_tests.js --mutate=nomagic` added** and wired into `test.sh`. It empties the table and
  **kills exactly the 7 table-dependent assertions**, leaving the two negative tests standing —
  which is correct, since an empty table cannot make a cloak magical.
- **The regression test is the cloak.** `dark hooded cloak` with its real ledger prose must stay
  in gear; so must an unjudged item whose description reads "glowing runes of eldritch enchanted
  magic". Silence is not a verdict of magical.
- The existing `every inventory line survives` invariant **caught the routing change on the first
  run** — there are now three destinations, not two. It counts all three.
- Live check across all 38 characters: **42 items move out of Equipment & Gear**, on 20 of them.
- Rendered in the browser: Hakim's sheet shows 6 Magic Items with their effects and the
  UNCONFIRMED flags, and 26 inventory rows land as 20 gear + 6 magic, nothing duplicated.

**Still open — the Two Snakes side.** The owner offered to have the findings written back into
the game's ledgers. **A new field on an inventory item would not survive there:** the `##IDESC##`
applier in `two_snakes.html` rebuilds the row as
`inv[idx]={name:...,desc:...,qty:...,mods:...}`, so any fifth key is dropped the first time the
narrator re-describes that object. Writing back therefore means the item's `desc` prose, or a
separate global key registered in `GLOBAL_KEYS`, or repairing that applier. Not started.

**Activation.** Static files — browser reload. **Anyone with the builder open must reload**;
`staleguard.js` will say so, since the stamp moved.

**Deployed 2026-09-10.** Build stamp **`6f694c524094` → `199098f5da62`**. Verified from outside
the box: `js/data/magic_import.js` serves 200 with all **42** entries, the script tag is in the
served page, six served files byte-identical to local, and `import_tests.js` run against the
**downloaded production bytes** passes **389/389** — with a live spot-check confirming Hakim's
diadem routes to Magic Items carrying its effect while the waterskin stays in gear. Service
active, the one stored character intact. VPS undo:
`/opt/pf1cb/backups/served_pre-magic_20260910_*.tgz` and `pf1cb_data_pre-magic_20260910_*.json`.

**Undo.** `backups/*_pre-magictable_*`, `backups/ui.js_pre-magicnote_*`; delete
`js/data/magic_import.js` and its script tag, and drop `nomagic` from `test.sh`. The raw verdicts
and the scan script are in the session scratchpad, not the repo.

---

## 2026-09-10 — (l) POINT BUY IS RETIRED. ✅ DEPLOYED `6f694c524094` 2026-09-10 22:21 UTC

**Why.** The owner, looking at the Rules Check on the dashboard: *"I'm not sure why it's talking
about point buy. None of the characters will be using point buy, because the stats from the
selected/imported Two Snakes character should be brought over just as they are. The only change
those stats would have is when they get to 4th lvl."*

**This was not a bug — it was a premise, and the premise is now withdrawn.** The importer's own
header stated it: the scores come across as-is *and* "the rules check reports exactly how far
over budget it is, and the player trims from a real starting point instead of a row of tens."
The trimming step no longer exists. Rolled is rolled.

**How loud it was, measured before the change** (all 38 live characters, run on the VPS against
`/home/deploy/two-snakes/two_snakes_data.json` so the data file never moved):

| | |
|---|---|
| "Point buy spends N of 20 — X over budget" | fired for **32 of 38** |
| "base score N is outside the 7-18 point buy range" | fired for **3 of 38** (e.g. Baelzar's INT 19) |
| point-buy cost of the imported scores | min 0, **median 34**, max 53, against a budget of 20 |

**What changed.**

- `js/engine.js` — both Abilities warnings deleted from `E.validate()`, `E.pointBuySpent()`
  removed, `pointBuyBudget` dropped from `blankCharacter()`. A comment in their place records
  the doctrine and the numbers above, so the next reader does not "restore" them.
- `js/data/core.js` — `POINT_BUY_COST` and `POINT_BUY_BUDGETS` deleted.
- `js/ui.js` — the budget selector, the "spent N of 20" readout and the "(over budget)" hint are
  gone from the Abilities card; the post-import toast no longer promises a point-buy report and
  now names the Arduin and the 4th-level +1 instead.
- `character_builder.html` — `pbHint`, `pbBudget` and `pbSpent` markup removed. The level-up
  readout (`incHint`) stays.
- **The only ability rule left is the one the owner named:** one +1 at 4th level,
  `floor(level/4)`, which was already implemented and is now covered by tests of its own.

**Verification.**

- `./test.sh` green: engine **119** (was 113), import 379, server 73, class tables 124.
- **`engine_tests.js --mutate=pointbuy` added** and wired into `test.sh`. It re-adds both retired
  warnings; **it kills exactly 5 assertions** — the four new absence checks plus the pre-existing
  "clean level-3 fighter has no hard warnings". An absence assertion that no mutation can break
  is not evidence, which is why this exists.
- `import_tests.js` — the assertion that an import IS reported over budget was **reversed**, with
  the old intent and the 32/38 measurement recorded beside it.
- Re-run against **live data with the new engine**: **0 point-buy warnings across all 38**
  characters, Arduin still carried for all 26 that have one.
- `node --check` on every touched file; the four render functions asserted still present (trap 2);
  `<div>` 94/94, `<section>`, `<label>`, `<h2>` all balanced (trap 3).

**Not changed, because it turned out already to work:** the Arduin import. 26 of the 38 live
characters have one stored in Two Snakes and all 26 come across — title, text, roll, chart and
ability mods, which stack into the derived scores. The other 12 have nothing stored on the Two
Snakes side; that is a game-data gap, not a builder one.

**Known and left alone:** non-ability Arduin mods are inert. Boomer's "Congenital Analgesia"
carries `maxHp: -2`; `E.abilityScores` reads only the six ability keys, so it rides along in the
data and shows on the Arduin card but never reaches HP.

**Activation.** Static files — a browser reload. **Anyone with the builder open must reload**;
`js/staleguard.js` will tell them, since the stamp moved.

**Deployed 2026-09-10 22:21 UTC, together with (k)** — the two were in one working tree and
shipped in one rsync. Build stamp **`158b39de074c` → `6f694c524094`**. Verified from outside the
box: all 12 served files byte-identical to local; **0** point-buy code or markup in what is
actually served; `class_table_tests.js` run against the **downloaded production bytes** passes
124/124, so the 29 corrected cells are live; service active, the one stored character intact.
VPS undo: `/opt/pf1cb/backups/served_pre-pointbuy_20260910_222108.tgz` (character_builder.html +
js + css as they were) and `pf1cb_data_pre-pointbuy_20260910_222108.json`.

**Undo.** `backups/*_pre-pointbuy-retire_20260910_144653` — one per touched file
(`engine.js`, `ui.js`, `core.js`, `character_builder.html`, `engine_tests.js`, `import_tests.js`).
`test.sh` needs `pointbuy` removed from its mutation list by hand.

---

## 2026-09-09 — (k) THE CLASS TABLES, VERIFIED — AND SEVEN CLASSES WERE WRONG. ✅ DEPLOYED 2026-09-10 (with (l))

Open item 1 of the handoff was "four APG class tables are unverified: Inquisitor, Oracle,
Summoner, Witch". They are now checked. **Three of the four were wrong — and so were four
classes nobody had flagged.** 29 table cells corrected in `js/data/classes.js`, plus three
proficiency/skill errors.

**Method.** Every cell was scraped from **d20pfsrd.com** and **aonprd.com** (Archives of Nethys)
and compared cell-for-cell; only values where the two sources agreed were used, and they agreed
everywhere they overlapped. The parsers, the diff and the generated expectations are all
deterministic — no value here was typed from memory.

**What was wrong:**

| Class | | What was wrong |
|---|---|---|
| Summoner | flagged | spells/day at 4-7 (**3rd-level spells arrived two levels early, at 6th**); spells known at 3, 6, 7 |
| Oracle | flagged | spells known at levels 2-7 — every row but the first |
| Inquisitor | flagged | spells/day at 1 and 7; spells known at 5, 6, 7; missing hand crossbow, longbow, repeating crossbow, shortbow |
| Witch | flagged | **tables were correct.** But proficiency listed the *wizard's* four weapons instead of all simple weapons |
| Cleric | not flagged | orisons climbed 4→5→6 with level; they stay at 4 from 2nd on |
| Druid | not flagged | same orison error |
| Bard | not flagged | spells known at 6th (1st-level column read 5, book says 4) |
| Paladin, Ranger | not flagged | 7th level opens a 2nd-level row at base 0, which was missing |
| Summoner | flagged | class skills listed 5 Knowledges; the book grants **Knowledge (all)** |

**The four `verify: true` flags are gone** — that is what they were for. The notice mechanism
stays; `engine_tests.js` now drives it from a synthetic flagged class rather than from whichever
class happens to be unverified, so removing the last flag no longer breaks the test.

**Two things worth keeping:**

1. **The flags pointed at the wrong half of the problem.** Four classes were flagged; seven were
   wrong. Being entered from recall made a table *suspect*, but not being flagged never made one
   *safe* — Cleric and Druid were carrying an invented orison progression the whole time.
2. **Verify the instrument.** The first pass fetched these pages through a summarising
   model, which returned the Oracle table shifted three rows down — the file's own numbers,
   relabelled onto the wrong levels. Had it been trusted, it would have "confirmed" the bug.
   Raw HTML + a written parser replaced it, and that parser then had three bugs of its own
   (it dropped literal `0` cells, mis-sliced AoN's two-section tables, and right-aligned rows
   whose trailing blank cell had collapsed) — each one produced a *plausible* wrong answer.
   **Every one was caught by a value that made no sense, not by the tool reporting an error.**

**`class_table_tests.js` is new** (124 assertions, wired into `test.sh` with four mutations).
It pins the data, not the engine — the existing 564 assertions all passed with 29 wrong cells in
place, because they only ever checked that a formula turned a table into slots correctly.
Expected values carry their provenance and date in the file header. **Proven against the
pre-change file: 33 failures**, exactly the errors found.

Suite totals: **564 -> 689 assertions, 15 -> 19 mutations.**

**Undo:** `backups/classes.js.20260909-095537.pre-apg-verify` and
`backups/engine_tests.js.20260909-095537.pre-apg-verify`; delete `class_table_tests.js` and
revert the two blocks added to `test.sh`. Note that undoing restores the wrong tables.

---

## 2026-09-09 — (j) SPELLS LIVE ON TAB 1

The full spell list — per-spell school, effect, casting time, range, duration, save, SR,
components and computed DC — now sits on **tab 1 directly under Spellcasting**, where the owner
looked for it. Tab 2 was already the fullest tab even without spells. The compact duplicate
summary added in (i) is gone; the real list is right beneath the slots.

**Two self-inflicted breakages while doing it, both from editing HTML and JS by naive text
search.** Worth recording because the pattern is the same one twice:

1. **`node --check` is not a completeness check.** A python edit cut a block from `ui.js` by
   line number and removed `wireTab2`, `renderSkills` and everything between. The file was still
   *syntactically valid*, so `--check` passed cleanly while tab 2 was dead. Restored from the
   pushed commit and redone with content-anchored boundaries plus a brace-balance assertion.

2. **A 4-space search string matched inside a 6-space line.** Extracting the spells card ended
   at `'    </div>\n'`, which occurs as a substring of `'      </div>\n'`. That truncated the
   card and left a stray `</div>`, which closes `<section>` early — so Skills, Feats, Class
   Features and Arduin all fell OUT of tab 2 and rendered orphaned outside any panel. The page
   still looked plausible; only a DOM query found it.

The move is now done by **matching `<div>` depth**, with assertions that the extracted block is
balanced, contains the fields it should, and swallows no named function — and every panel's
div balance is checked before writing, and again against the served page after deploying.

**Verified live:** p1–p4 all balanced; skills, feats, class features and Arduin back inside p2;
Spellcasting and Spells both in p1; 4 spell entries rendering for Rango.

---

## 2026-09-09 — (i) SPELLS WHERE PEOPLE LOOK · SKILL RANKS · SEIZED GEAR

**"Spells are not displayed" — and the spells were rendering perfectly.** On tab 2. The owner
was on **tab 1**, which carries a card headed **SPELLCASTING** that showed slots and nothing
else. Looking at the card called Spellcasting and seeing no spells is a completely reasonable
way to conclude the spells are missing. The information architecture was wrong, not the code.

I made this worse by diagnosing from the wrong evidence twice: first I checked a **fresh
import** when the owner was looking at a **saved character reloaded from the server**, and
declared it fine; then I verified the live files and the stored record and still could not
reproduce it. Both times the correct move was to ask what was on screen. A screenshot settled
it in seconds.

**Fixed:** the tab 1 Spellcasting card now lists the spells themselves, grouped by level, with a
button that jumps to the full detail on tab 2. Tab 2 keeps the per-spell summaries.

**Also fixed, visible in that same screenshot:** slot lines read **"1th 2"**. The level was being
concatenated with a hardcoded `'th'`, so every level was wrong except 4th. Now a lookup table —
1st, 2nd, 3rd, 4th. And a wizard's 0-level spells were labelled **orisons**; arcane casters call
them cantrips. `zeroLabel` is set per class (divine → orisons, everything else → cantrips).

### One rank per pregame skill (owner)

Every skill on the Two Snakes sheet now earns exactly **1 rank**. A rank is the smallest unit
that actually means "this character can do this": it switches on the +3 class-skill bonus and
lifts a trained-only skill out of unusable. One rank stays inside the 1st-level cap, so an
import is not instantly illegal on that axis — the skill-point budget is separate and the rules
check reports it plainly. Rango picks up Spellcraft, Knowledge (arcana), Knowledge (history),
Linguistics, Stealth and Survival (his "Track").

### Imported gear is seized (owner)

These characters come out of three years at the wheel and the Main Game opens with their
possessions taken. Items import as `name (seized)` with a note saying what happened. **Weapons
keep their rulebook name** — renaming them would break the weapon-table lookup that produces
attack and damage — so they carry a `seized` badge in the weapons table instead, and none
arrive equipped. Tab 3 shows a banner with the count and what it means.

**Tests:** engine 112 · import 379 · server 73 = **564**, all 15 mutations caught, including two
new ones: `noskillranks` and `notseized`.

---

## 2026-09-09 — (h) ONE BUILD PER PREGAME CHARACTER, ENFORCED ON THE SERVER

**Found by making the mistake.** Entry (g) stopped a re-import from creating a second file —
but only in the browser that already held the first, because `findByTwoSnakesKey` scans
*localStorage*. I then imported Rango through the API while the owner's own import already sat
on the server, and produced exactly the duplicate (g) was supposed to prevent.

That is not just my slip. **Importing on a laptop and again on a phone** finds nothing locally
either time and writes two server records. With nine players on their own devices it was going
to happen. The client check cannot see other devices; the server is the one place they share.

**The rule now lives in the PUT handler**, keyed on `twoSnakes.key`, and mirrors the client's:

- a save that supersedes **lower- or equal-level** copies of the same pregame character folds
  them away silently and reports `merged: [ids]`
- a save that would discard a **higher-level** build is refused with **409** carrying the
  conflicting id, name, level and class line, so the UI can ask instead of the server guessing
- `force: true` carries out the replacement once the player has said so
- it is **per owner** — two players may each build from the same shared record
- a character with **no** `twoSnakes` provenance is never deduplicated, so from-scratch builds
  are untouched

The server computes level straight off the stored shape (`levelOf`); it has no engine and needs
none for this.

**Client:** `S.commit(ch, force)` passes the flag, surfaces a 409 as a typed `CONFLICT` error,
and `conflictModal()` names the level and classes at risk before offering to replace. A silent
fold-in is reported too, so a player is told when a stale copy from another device was absorbed.

**Tests:** server 56 → **73**. The two-device case, the higher-level refusal, `force`, the
per-owner boundary, and the from-scratch exemption. Mutation-proved by making the server ignore
`twoSnakes.key` — seven assertions fail. One of them originally *threw* rather than failing;
guarded, because a crashing assertion reports worse than a failing one (the same fix entry (c)
needed).

**Live:** deployed after backing up `pf1cb_data.json`; the owner's Rango (Wizard 1, saved 04:15)
survived intact. My duplicate was deleted before the deploy.

---

## 2026-09-09 — (g) STALE-TAB GUARD · RE-IMPORT OVERWRITES

**The bug that caused this.** A tab left open across the (f) deploy imported Rango three times
using the *previous* version's code — all-10 ability scores, no spells — and saved it to the
server twice more **two hours after the fix was live**. The served files were correct the whole
time. Nothing in the app could tell, and the remedy was a spoken "hard-reload", which is a hope
rather than a mechanism. A fix nobody loads is not deployed.

Two Snakes had already been bitten by this and built `GET /build` for it. **The difference here
is that this app is not one file:** the stale assets were `js/ui.js` and `js/import_twosnakes.js`,
so a stamp over `character_builder.html` alone would have missed the very bug that motivated it.

**`GET /api/build` hashes every file the server will actually serve** — the allowlisted files
plus everything under `js/` and `css/` — keyed on mtime+size so it is cheap to re-check.
**Proved on the live box:** appending one comment to `js/ui.js` moved the stamp
`403e0a8e…` → `09194910…` and restoring it moved it back.

**`js/staleguard.js`** compares the stamp against the one the tab loaded with, on a 5-minute
timer and on window focus / tab-visible — the moments a left-open tab is picked back up. It
**fails open always** (a blip, a 404 mid-restart, or an empty stamp is never treated as stale)
and **once stale, never flips back**. The banner is built in JS and appended to `<body>` so it
cannot be styled away, is not a modal, and its exit is the reload button.

**Import from a stale tab is refused, not warned** — it is the one action that looks like it
worked while silently producing a character with no scores and no spells. **Save is only warned**,
never blocked: the character on screen is the player's real work and losing it would be worse
than storing an old-shaped record.

### Re-import overwrites (owner)

One Two Snakes character should not become a pile of near-identical files — that is how three
Rangos happened. A re-import now **replaces** the build already on file, reusing its id so the
stored record is overwritten rather than multiplied, and clearing any extra copies.

**Unless the build on file is a HIGHER LEVEL than the import** (owner) — an import always
arrives at level 1, so replacing a level-3 build throws away levelling the pregame record cannot
give back. That case is a confirmed choice naming the level and classes at risk.

*Known gap, stated rather than hidden:* a level-1 build carrying feats, skill ranks or armour is
overwritten without a prompt, because the rule is level-based as specified. Say the word if that
should also prompt.

**Also fixed:** `HEAD` returned 405, which silently misled my own `curl -I` check of the cache
headers into reading an error response instead of the file's. It now serves headers without a body.

**Duplicates cleared:** all three stored Rangos deleted through the API with a DM session — never
by hand-editing the data file under a running server. Store is empty and ready for a clean import.

---

## 2026-09-09 — (f) EXPLICIT SAVE · RICHER IMPORT · SPELL SUMMARIES

**1. Saving is explicit.** The server used to be written on a 900ms debounce after every edit,
so the status badge churned on every keystroke and the stored copy moved while the player was
still deciding. Now `S.commit()` writes the server and only the **Save** button (or ⌘/Ctrl-S)
calls it.

The browser still writes a **draft** on every edit — that is a refresh/crash net, not a save,
and the UI says "unsaved changes" while one exists. What another device sees, and what comes
back next sign-in, is the last **committed** version. Closing the tab with unsaved work now
raises the browser's own confirm dialog.

The badge shows `saved` / `unsaved changes` / `saving…` / `save failed` and only re-renders on
a real transition, not per keystroke. Verified: seven ability edits plus a rename, waited 2.2s
(well past the old auto-push), server **unchanged**; pressed Save, it landed; wiped local
storage and reloaded, and the saved version came back with the unsaved rename correctly gone.

**2. Ability scores, hit points and known spells now import** (owner). This reverses the
original call, which left every score at 10 because a pregame line like 18/12/14/16/17/12 is far
outside any point buy. It still is — the difference is that the rules check now *says so* ("Point
buy spends 33 of 20 points — 13 over budget") and the player trims from a real starting point
instead of a row of tens. Warn, never block, doing its job.

`chr` maps to `cha`; `luck` has no PF1E equivalent and stays reference-only. Current HP carries
across **unless the run ended at or below 0** — a character being rebuilt should not open dead.
Every derived Vital Statistic (AC, saves, initiative, CMB/CMD) now recomputes close to the
pregame sheet *because* the scores came across; copying those outputs directly would be wrong,
since the first armour or class change would contradict them.

**3. Spells import as NAMES ONLY** (owner, explicitly). Two Snakes writes its own flavour text
and it differs from the Pathfinder rules, so nothing from `spellDescs` is read. Names are matched
case- and punctuation-insensitively against the Core+APG data, and every detail shown comes from
there. Pinned by tests that plant a `TWOSNAKES FLAVOUR` string in the fixture and assert it never
appears in the imported character, plus the same check across all 17 real characters — and
mutation-proved by deliberately carrying the prose across (3 assertions fire).

**4. Each spell now carries its essential line**: school, effect, then Casting / Range / Duration
/ Save / SR / Components as a fact strip, plus the computed save DC per casting class. Grouped by
spell level, with anything above the character's caster level badged, and anything absent from
the Core/APG data kept and labelled rather than dropped.

### Bugs found while doing it

10. **The status badge went stale after an import.** `renderSync()` is not part of `renderAll()`,
    so an import set `dirty = true` and then re-rendered everything *except* the badge, which
    kept reading "saved" over unsaved work.
11. **A dead character imported at 0 current HP.** Faithful to the record, useless on a sheet
    being rebuilt for the Main Game.
12. Two test expectations of mine were wrong, not the code: I forgot the fixture's Arduin grants
    +2 STR when predicting the imported total.

**Tests:** engine 112 · import 333 · server 56 = **501**, all 13 mutations caught. The
`copystats` mutation is now inverted to `nostats`, and `nospells` is new.

---

## 2026-09-09 — (e) RENAMED, WIRED TO TWO SNAKES, AND DEPLOYED

**Live at https://reunion2027-twosnakes.com/builder/**

**1. `index.html` → `character_builder.html`.** The static allowlist and the `/` default in
`server.js` follow it, and `server_tests.js` asserts the new name.

**2. Identity is delegated to Two Snakes — the builder has no passwords at all.** The
access-code system (hashes, salt, `pf1cb_access.json`, `/api/login`, `/api/logout`) is gone.
`whoAmI()` forwards the caller's cookie to the game's `/me` and trusts the answer.

Why this is better than what it replaced: one login instead of two, no second set of codes to
distribute or leak, and a player cannot assume another identity here without a valid game
session. Signing out of the game locks the builder in the same instant — verified against the
live site, 401 immediately after `/logout`. If the game is unreachable the builder fails
**closed** (503), never open, and says the player's work is safe in their browser.

**3. The import is Two Snakes characters only.** The paste box is gone. `I.fetchLive()` reads
`/data/get`, so the game's own `canRead()` decides what is visible — a player sees their own
records, the DM sees everyone's, and it refuses `ts_apikey` and every `ts_user:` PIN record.
Nothing on this side can widen that. **Building from scratch is untouched:** New works signed
out, and the sign-in prompt says so.

**4. Both key spaces are read.** `ts_char:<player>` is only the current slot; finished runs are
archived under `ts_hist:<player>:<name>` with the same shape. Reading only `ts_char` would have
hidden most of what §2 lets a player choose from — on the live box it is the difference between
8 and 52 records. A captured character exists in **both** at once, so the roster deduplicates by
player+name and keeps the live slot; that took the local corpus from 26 rows to 17 real people.

**5. Relative API paths.** Served under `/builder/`, an absolute `/api/me` would leave the
builder entirely and land next to the game's `/api/chat`. The client derives its base from
`location.pathname`, so it works at the site root locally and under `/builder/` in production.

**6. `devproxy.js`** — a local stand-in for the production Caddy + game pair, so the `/builder/`
deployment could be exercised end to end (prefix stripping, shared cookie, real `/data/get`
scoping) before it touched the VPS. Dev only; explicitly excluded from the deploy.

### Deployment

`/opt/pf1cb`, `pf1cb.service` on 127.0.0.1:8732 (hardened unit: `ProtectSystem=strict`, one
writable path), Caddy `handle_path /builder/*`. The Caddyfile was backed up and **validated
before reload**, and the game's route was re-verified 200 immediately after. Port 8732 is not
reachable from outside; `server.js`, the data file, the test suites and `backups/` all 404.

### Tests

Engine 112 · import 234 · server 56 = **402**, plus the mutation runs. The server suite was
rewritten around a stub game server, so the delegation itself is under test: no cookie, an
unknown cookie, a revoked cookie, a **client-supplied `X-User` header** (must not grant
identity — mutation-proved), lower-casing, the cross-player boundary, and the game being down.

**Undo.** `systemctl disable --now pf1cb`, restore `/etc/caddy/Caddyfile.pre-builder.*` and
reload Caddy. The game is unaffected either way.

---

## 2026-09-08 — (d) LAYOUT DENSITY

Three requested changes, all to `index.html`, `css/styles.css` and `js/ui.js`.

**1. Classes & levels moved beside Race.** It was a separate row under a rule at the bottom of
the identity card; it is now a cell in the identity grid, immediately after Race. The cell spans
two grid tracks because a multiclass line ("Fighter 2 / Rogue 1") does not fit a 140px track.
The `<hr>` and the old row are gone. On a phone the box wraps and the Edit button drops to a
second line rather than overflowing.

**2. Rules Check collapses.** A Show/Hide control in the heading, with `aria-expanded` and
`aria-controls` on it. Collapsed, the heading still carries the severity badge and a count of
the remaining notes, so nothing is hidden without a trace.

The state lives in a module variable seeded from `localStorage`, deliberately **not** in the
render path: the panel is rebuilt on every recompute, so a state held inside the render would
spring back open on every keystroke. Verified it survives a skill edit, an ability edit and a
full reload. The `localStorage` read and write are both wrapped — a browser blocking storage
loses the preference, not the feature.

**3. Ability Scores and Vital Statistics made denser.** Measured against the previous values by
re-applying the old sizes in the live page rather than estimating:

| | before | after | saved |
|---|---|---|---|
| Ability grid | 156px | 133px | **−23px** |
| Vital statistics | 202px | 156px | **−46px** |
| Rules Check, collapsed | 141px | 54px | **−87px** |

Sixty-nine pixels off the always-visible stats, and 156px in total with the rules check folded.
Score type dropped 26→21px, vital values 27→21px, with padding, gaps, labels and sub-lines
scaled to match; the current-HP input came down 24→19px so it still lines up with its neighbours.

**Also fixed:** typing a character name left the *"The character has no name yet"* warning
sitting on screen. The name binding only redrew the identity strip, never re-derived, so the
rules check went stale while the player looked straight at the name they had typed. Name and
alignment now trigger a recompute like the other rules-bearing fields.

**Undo.** Restore `backups/index.html.*`, `backups/styles.css.*` and `backups/ui.js.*` from this
date.

---

## 2026-09-08 — (c) DOWNSCALED BANNER IMAGE

**What.** The banner and favicon now use `riddle-banner.png` (168×224, **29 KB**) instead of
`riddle.png` (768×1024, 1.05 MB) — a **97.3% reduction**. Generated with `sips -Z 224`; 224px
tall covers a 3× display at the 54px render box (which renders 40.5×54 at 1×, so 162px at 3×).
The full-size original is kept untouched as the source.

Files: `index.html`, `server.js`, `server_tests.js`, `css/styles.css` (comment only), plus the
new `riddle-banner.png`. Original backed up to `backups/riddle.png.original.bak`.

**Guarded against regression.** `server_tests.js` now asserts the served emblem is under 120 KB
and that `index.html` references `riddle-banner.png` and no longer `src="riddle.png"`. Swapping
the full-size file back in fails the suite rather than quietly costing every player 1 MB a load.

**Also fixed:** static responses were sent without `Content-Length` (Node fell back to chunked
encoding). Added — it is what made the size assertion possible, and browsers get real progress
and better caching from it.

**A factual correction to entry (b).** I claimed the emblem's black surround was "baked in, not
an alpha channel". I had not measured it. Decoding the PNG shows **65.9% of pixels are fully
transparent** and the near-opaque dark pixels are 13.2% — interior linework, not a background
rectangle. The dark band is still correct (lighten over white erases the emblem regardless), but
the reason given was invented rather than checked. Entry (b) now carries the correction inline,
because a confident wrong statement in this file outlives the session that wrote it.

**Undo.** In `index.html` point the `<img>` and the icon link back at `riddle.png` with
`width="768" height="1024"`, and revert the two `server_tests.js` assertions.

---

## 2026-09-08 — (b) BANNER

**What.** A banner across the top of the app carrying `riddle.png` and the title
**The Riddle of Steel**, reproducing the Two Snakes header treatment.

**Copied from `two_snakes.html`** (read, not guessed): the `.zia` header composition — emblem
beside a title block — with `.at`'s Cinzel 600 in `--red` `#CC0000` at `letter-spacing:.05em`,
`.as2`'s JetBrains Mono subtitle in `--as` `#A89880`, on the `--ni` `#0D0D0D` ground, and
`.header-logo`'s `object-fit:contain` + `mix-blend-mode:lighten`. Cinzel and JetBrains Mono now
load from Google Fonts, the same pairing that app uses, with real fallback stacks.

Files: `index.html`, `css/styles.css`, `server.js`, `server_tests.js`.

**One deliberate difference from Two Snakes, and why.** Two Snakes drops the emblem's black with
`mix-blend-mode: lighten`, which only works over a dark backdrop; that app is dark-only, so it
never has to care. This app has a light theme, and `lighten` resolves to white there, which would
have erased the emblem completely. **The banner therefore keeps its own dark band in both themes**
rather than running two different treatments. Verified in both.

> **Correction (entry c, same day).** This entry originally said the black was "baked in — the
> glow sits on opaque black, not transparency". That was asserted without measuring and it is
> wrong. The image is **66% fully transparent**: the surround is not a black rectangle, and the
> black is interior linework (13% of pixels are near-opaque dark). The conclusion above is
> unaffected — lighten over white still erases everything — but the stated reason was not.
> Because the surround really is transparent, a light-theme variant with no blend mode would
> also work; it is simply a different look from Two Snakes.

The `<h1>` moved from the control bar into the banner, so the page has exactly one and the title
is not printed twice.

**Undo.** Restore `backups/index.html.*`, `backups/styles.css.*` and `backups/server.js.*` from
this date, and revert the `server_tests.js` addition.

### Two bugs found while doing it

8. **`riddle.png` would have 404'd once deployed.** The static allowlist was `index.html`,
   `favicon.ico`, `js/` and `css/`; the emblem sits at the root and matched none of them. It
   worked locally only because nothing had exercised it. Added to `SERVE_FILES`, with a
   `server_tests.js` check on both the status and the `image/png` content type so it cannot
   regress silently.

9. **The page scrolled sideways on a phone** — 420px of content in a 375px viewport. Pre-existing,
   not caused by the banner, but the banner made it visible: the dark band stopped short of the
   right edge. A grid item defaults to `min-width:auto`, so the saves table forced its card past
   the viewport instead of scrolling inside its own `.tbl-wrap`. Fixed with `min-width:0` on
   `.cols > *`, `.card` and `.tbl-wrap`. All three tabs now measure exactly 375 on a 375 viewport
   and the wide tables still scroll internally.

**Print.** The banner stays as the sheet header but drops the black band, the blend mode and the
animation — over white, `lighten` would have erased the emblem there too. Title prints black.

---

## 2026-09-08 — (a) INITIAL BUILD

**What.** A standalone Pathfinder 1E character builder for The Riddle of Steel, in
`~/Documents/Pathfinder 1E CB`. Four tabs, Core Rulebook + Advanced Player's Guide data scoped
to levels 1–7, an optional server for VPS hosting, and an importer for Two Snakes characters.

**Owner decisions this was built against** (asked and answered at the start of the session):
- Data depth: full tables, feats and spells as a large searchable subset with a custom escape hatch
- Hosting: on the VPS next to Two Snakes, with its own login
- Import: yes — import the captured character, then rebuild
- Strictness: **warn, never block**
- Races: **humans only** (owner, mid-session)

**Scope decided by `RIDDLE_OF_STEEL.md` §2, not by me.** §2 is marked RESOLVED and fixes the
ladder at 3 → 7 with free multiclassing and a +2 STR/+2 CON bump. So: levels 1–7 only, and
because a 7th-level character cannot cast above 4th level, spells stop at level 4. This cut the
spell list by more than half and removed every feat gated above +6 BAB.

**Files created.**

| File | What |
|---|---|
| `index.html` | app shell, four tabs |
| `css/styles.css` | light, dark and print |
| `js/data/core.js` | abilities, 35 skills, races, sizes, carry, XP, wealth-by-level |
| `js/data/classes.js` | 17 classes (11 CRB + 6 APG), levels 1–7 |
| `js/data/equipment.js` | 73 weapons, 13 armors, 7 shields, 56 gear, 31 magic items |
| `js/data/feats.js` | 233 feats with machine-readable prerequisites |
| `js/data/spells.js` | 212 spells, levels 0–4 |
| `js/engine.js` | all derivation + rules checking; no DOM |
| `js/storage.js` | localStorage + offline-first server sync |
| `js/import_twosnakes.js` | Two Snakes → PF1E mapping |
| `js/ui.js` | the four tabs |
| `server.js` | optional server: login, per-player storage, DM sees the party |
| `engine_tests.js` | 112 checks, hand-worked from the CRB |
| `import_tests.js` | 128 checks, run against real production data |
| `server_tests.js` | 52 checks over real HTTP |
| `README.md`, `DEPLOY.md`, `run.sh`, `test.sh`, `.gitignore` | |

**Undo.** Delete the directory. Nothing outside it was touched — no Two Snakes file was
modified, and `two_snakes_data.json` was only ever read.

---

### Bugs found and fixed during the build

Each of these was found by running the thing, not by reading it.

1. **Encumbrance armor-check penalty was stacking with the armor's own.** The engine added the
   two. Pathfinder applies the *worse* of the two (CRB p.171), not the sum. Caught by
   `engine_tests.js` test 8 (chainmail on a STR 10 rogue). Fixed in `E.derive`:
   `acp = Math.min(acp, loadEff.acp)`.

2. **Every keystroke destroyed the input being typed in.** Any edit triggered a full re-render,
   which replaced the focused element — typing "16" lost focus after the "1". Affected the
   ability grid, skills table, gear rows, saves and AC. Fixed generally: every dynamic input
   carries a stable `data-fk`, and `recompute()` captures and restores focus and caret.

3. **`server.js` was serving its own source over HTTP.** The static handler was a denylist
   (block `pf1cb_data.json`, etc.), so `/server.js` returned 200 with the full source. Replaced
   with an **allowlist**: `index.html`, `js/`, `css/`, nothing else. Caught by `server_tests.js`.

4. **The print stylesheet lost to the dark theme.** The print block set variables on plain
   `:root`, which is outranked by `:root:not([data-theme="light"])`. Anyone in dark mode would
   have printed a black page. Fixed by matching the specificity explicitly.

5. **Hidden elements rendered as empty bars.** `.wmsg { display: flex }` overrides the UA's
   `[hidden] { display: none }`. Visible as a stray olive bar in the sign-in modal. Fixed with a
   global `[hidden] { display: none !important; }`.

6. **A fresh device pushed a blank placeholder character to the server.** On boot with an empty
   local store the app saved an empty character before the sync pull landed, so every new device
   seeded a junk row. Fixed with `E.isPristine()`: the placeholder is not persisted, is never
   pushed, and is replaced by the newest pulled character when one arrives.

7. **A test used the wrong instrument.** `import_tests.js` grepped the whole import blob for
   `/pin/i` to check no credential rode along, and fired on "Set-wors**hipp**ing" in the Stygia
   description. Replaced with a walk over JSON *keys* plus a token-shape check on values. This
   is the "a word list is the errand" trap: a substring match over prose cannot answer a
   structural question.

Also corrected: one test expectation of mine was simply wrong — full plate is ACP −6, not −7.
The code was right and the test was wrong.

---

### Known limits, stated rather than hidden

- **Four APG class tables are flagged `verify: true`** — Inquisitor, Oracle, Summoner, Witch.
  Entered from recall with lower confidence than the Core tables. The app displays a
  spot-check notice on any character with levels in them. The flag lives in the data
  (`js/data/classes.js`), so it cannot be forgotten. Verify against the APG before play.
- Feats and spells are a large working subset of Core + APG, not the complete lists.
- Not deployed. `DEPLOY.md` has the procedure; running it is a separate decision.
- The importer under-matches weapons on purpose: a pregame "broad sword" lands in gear with its
  description intact rather than being assigned a stat block it may not deserve.
