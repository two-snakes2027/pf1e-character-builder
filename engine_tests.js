/* Pathfinder 1E Character Builder — engine tests.
   Every expected value here is worked by hand from the Core Rulebook, NOT read back out of
   the engine. Run:  node engine_tests.js
   To prove the suite can fail, run it against a deliberately broken engine:
        node engine_tests.js --mutate=<name>
   which patches one formula before testing. A mutation that produces no failure means the
   suite does not actually cover that formula. */
global.window = {};
['core', 'classes', 'choices', 'equipment', 'feats', 'feats_extra', 'spells', 'magic_import', 'traits', 'companions', 'archetypes'].forEach(function (f) { require('./js/data/' + f + '.js'); });
require('./js/engine.js');
const PF = global.window.PF, E = PF.ENGINE, D = PF.DATA;

/* ------------------------------------------------------------------ mutation harness */
const mutArg = process.argv.find(function (a) { return a.indexOf('--mutate=') === 0; });
const MUT = mutArg ? mutArg.split('=')[1] : null;
if (MUT === 'bab') { E.babFor = function (p, n) { return n; }; }
if (MUT === 'save') { E.saveFor = function (q, n) { return q === 'good' ? 2 + n : Math.floor(n / 3); }; }
if (MUT === 'mod') { E.mod = function (s) { return Math.floor(s / 2) - 5 + 1; }; }
if (MUT === 'crit') {
  const orig = E.weaponLine;
  E.weaponLine = function (ch, w, d) { const r = orig(ch, w, d); r.threat = '20'; return r; };
}
if (MUT === 'skillrank') { const o = E.skillRankBudget; E.skillRankBudget = function (ch) { const r = o(ch); r.total += 5; return r; }; }
if (MUT === 'hp') { const o = E.hitPoints; E.hitPoints = function (ch, c) { const r = o(ch, c); r.max += 5; return r; }; }
if (MUT === 'nooverride') {
  /* Make the override layer a no-op. Every assertion in section 15 must fail — otherwise they
     are describing the computed sheet and would not notice the feature disappearing. */
  E.applyOverrides = function (ch, d) { d.overridden = {}; d.computed = {}; return d; };
}
if (MUT === 'pointbuy') {
  /* Re-add a point-buy warning of the exact shape retired on 2026-09-10. If the tests below
     still pass with this in place, they are not actually checking that it is gone. */
  const o = E.validate;
  E.validate = function (ch, d) {
    const out = o(ch, d);
    out.push({ sev: 'warn', where: 'Abilities',
               msg: 'Point buy spends 42 of 20 points — 22 over budget.' });
    out.push({ sev: 'warn', where: 'Abilities',
               msg: 'INT base score 19 is outside the 7-18 point buy range.' });
    return out;
  };
}
if (MUT === 'ac') { const o = E.derive; E.derive = function (ch) { const d = o(ch); d.ac.total += 2; return d; }; }
if (MUT === 'noarchetype') { E.archetypesOf = function () { return []; }; }
if (MUT === 'bonusspells') {
  const o = E.castingSummary;
  E.castingSummary = function (ch, m) {
    const r = o(ch, m); r.forEach(function (c) { Object.keys(c.slots).forEach(function (k) { if (k !== '0') c.slots[k] += 1; }); });
    return r;
  };
}

/* ------------------------------------------------------------------ tiny harness */
let pass = 0, fail = 0; const failures = [];
function eq(label, actual, expected) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a === e) { pass++; } else { fail++; failures.push(label + '\n     expected ' + e + '\n     actual   ' + a); }
}
function has(label, list, substr) {
  const hit = list.some(function (w) { return (w.msg || '').indexOf(substr) >= 0; });
  if (hit) pass++; else { fail++; failures.push(label + '\n     no warning containing: ' + substr); }
}
function hasNot(label, list, substr) {
  const hit = list.some(function (w) { return (w.msg || '').indexOf(substr) >= 0; });
  if (!hit) pass++; else { fail++; failures.push(label + '\n     unexpected warning containing: ' + substr); }
}

function mk(over) {
  const c = E.blankCharacter();
  Object.assign(c, over || {});
  return c;
}

/* ============================================================ 1. HUMAN FIGHTER 3
   base STR 16 DEX 14 CON 14 INT 10 WIS 12 CHA 8, +2/+2 house bump -> STR 18 CON 16.
   Hand-worked: mods +4/+2/+3/0/+1/-1. BAB full 3. Fort 2+floor(3/2)=3, Ref floor(3/3)=1,
   Will 1. HP 10 + 6 + 6 = 22 base rolls, +3 CON x3 = 31. Unarmored AC 10+2=12.
   CMB 3+4=7. CMD 10+3+4+2=19. Skill ranks (2+0 INT)x3 + 3 human = 9. */
(function () {
  const ch = mk({ name: 'Test Fighter', levels: [{ cls: 'Fighter', n: 3 }] });
  ch.abilities.base = { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 8 };
  const d = E.derive(ch);
  eq('F3 ability scores', d.abilities, { str: 18, dex: 14, con: 16, int: 10, wis: 12, cha: 8 });
  eq('F3 ability mods', d.mods, { str: 4, dex: 2, con: 3, int: 0, wis: 1, cha: -1 });
  eq('F3 BAB', d.babBase, 3);
  eq('F3 Fort', d.saves.fort.total, 6);
  eq('F3 Ref', d.saves.ref.total, 3);
  eq('F3 Will', d.saves.will.total, 2);
  eq('F3 HP max', d.hp.max, 31);
  eq('F3 AC unarmored', d.ac.total, 12);
  eq('F3 touch AC', d.ac.touch, 12);
  eq('F3 flat-footed AC', d.ac.flatFooted, 10);
  eq('F3 initiative', d.init, 2);
  eq('F3 CMB', d.cmb, 7);
  eq('F3 CMD', d.cmd, 19);
  eq('F3 speed', d.speed, 30);
  eq('F3 skill rank budget', d.skillRanks.total, 9);
  eq('F3 attack sequence', d.attackSeq, [3]);
})();

/* ============================================================ 2. FULL PLATE + SHIELD
   Full plate (+9, maxDex 1, ACP -7) + heavy steel shield (+2, ACP -2).
   Armor training raises max DEX to 2: AC = 10 + 9 + 2 + 2 = 23. Touch = 12. Flat = 10+9+2 = 21.
   ACP -9, but Fighter 3 armor training reduces by 1 -> -8. Speed 20. */
(function () {
  const ch = mk({ name: 'Armored', levels: [{ cls: 'Fighter', n: 3 }], armor: 'Full plate', shield: 'Shield, heavy steel' });
  ch.abilities.base = { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 8 };
  const d = E.derive(ch);
  eq('Plate AC: armor training raises the max DEX', d.ac.total, 23);
  eq('Plate touch AC', d.ac.touch, 12);
  eq('Plate flat-footed AC', d.ac.flatFooted, 21);
  eq('Plate max DEX applied: 1, +1 for armor training', d.ac.dex, 2);
  eq('Plate ACP: full plate -6, heavy steel shield -2, fighter armor training +1', d.acp, -7);
  eq('Plate speed', d.speed, 20);
  eq('Plate arcane spell failure', d.asf, 50);
})();

/* ============================================================ 3. MULTICLASS SAVES/BAB
   Fighter 2 / Rogue 1: BAB 2 + floor(3/4)=0 -> 2.
   Fort: fighter good 2+1=3, rogue poor floor(1/3)=0 -> 3.
   Ref:  fighter poor floor(2/3)=0, rogue good 2+0=2 -> 2.
   Will: 0 + 0 = 0.  Each class contributes separately (CRB p.31). */
(function () {
  const ch = mk({ name: 'Multi', levels: [{ cls: 'Fighter', n: 2 }, { cls: 'Rogue', n: 1 }] });
  ch.abilities.base = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
  ch.abilities.house = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  const d = E.derive(ch);
  eq('F2/R1 BAB', d.babBase, 2);
  eq('F2/R1 Fort base', d.saves.fort.base, 3);
  eq('F2/R1 Ref base', d.saves.ref.base, 2);
  eq('F2/R1 Will base', d.saves.will.base, 0);
  eq('F2/R1 total level', d.level, 3);
  /* Skill ranks: fighter 2+2 = 4, rogue 8 = 8, +3 human = 15 */
  eq('F2/R1 skill ranks', d.skillRanks.total, 15);
})();

/* ============================================================ 4. BAB ATTACK SEQUENCE */
(function () {
  eq('seq +6', E.attackSequence(6), [6, 1]);
  eq('seq +11', E.attackSequence(11), [11, 6, 1]);
  eq('seq +5', E.attackSequence(5), [5]);
  eq('seq +0', E.attackSequence(0), [0]);
  eq('BAB three-quarter at 7', E.babFor('threeq', 7), 5);
  eq('BAB half at 7', E.babFor('half', 7), 3);
  eq('BAB full at 7', E.babFor('full', 7), 7);
  eq('good save at 7', E.saveFor('good', 7), 5);
  eq('poor save at 7', E.saveFor('poor', 7), 2);
})();

/* ============================================================ 5. WEAPONS
   Fighter 3, STR 18 (+4). Longsword +1: attack 3+4+1 = 8, damage 1d8+5, threat 19-20 x2.
   Greatsword two-handed: damage 2d6 + floor(4*1.5)=6.
   Improved Critical (longsword) doubles 19-20 to 17-20. */
(function () {
  const ch = mk({
    name: 'Swordsman', levels: [{ cls: 'Fighter', n: 3 }],
    weapons: [
      { name: 'Longsword', enh: 1, equipped: true },
      { name: 'Greatsword', hands: 'two', equipped: false },
      { name: 'Longbow', equipped: false }
    ]
  });
  ch.abilities.base = { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 8 };
  let d = E.derive(ch);
  eq('Longsword+1 attack', d.weapons[0].attack, 8);
  eq('Longsword+1 damage', d.weapons[0].damage, '1d8 +5');
  eq('Longsword threat', d.weapons[0].threat, '19-20');
  eq('Longsword crit mult', d.weapons[0].crit, 'x2');
  eq('Longsword type', d.weapons[0].type, 'S');
  eq('Greatsword two-handed damage', d.weapons[1].damage, '2d6 +6');
  eq('Longbow attack uses DEX', d.weapons[2].attack, 5);
  eq('Longbow range', d.weapons[2].range, '100 ft.');
  eq('Longbow damage no STR', d.weapons[2].damage, '1d8');

  ch.feats.push({ name: 'Improved Critical', choice: 'Longsword' });
  d = E.derive(ch);
  eq('Improved Critical longsword 19-20 -> 17-20', d.weapons[0].threat, '17-20');

  /* Falchion 18-20 doubled is 15-20; a 20 weapon doubled is 19-20. */
  const ch2 = mk({ levels: [{ cls: 'Fighter', n: 8 }], weapons: [{ name: 'Falchion', hands: 'two' }, { name: 'Warhammer' }] });
  ch2.feats = [{ name: 'Improved Critical', choice: 'Falchion' }, { name: 'Improved Critical', choice: 'Warhammer' }];
  const d2 = E.derive(ch2);
  eq('Improved Critical falchion 18-20 -> 15-20', d2.weapons[0].threat, '15-20');
  eq('Improved Critical warhammer 20 -> 19-20', d2.weapons[1].threat, '19-20');
})();

/* ============================================================ 6. NON-PROFICIENCY
   A wizard wielding a longsword is not proficient: -4 on the attack roll. */
(function () {
  const ch = mk({ name: 'Wiz', levels: [{ cls: 'Wizard', n: 4 }], weapons: [{ name: 'Longsword' }, { name: 'Dagger' }] });
  ch.abilities.base = { str: 10, dex: 10, con: 10, int: 18, wis: 10, cha: 10 };
  ch.abilities.house = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  const d = E.derive(ch);
  eq('Wizard longsword not proficient', d.weapons[0].proficient, false);
  eq('Wizard longsword attack has -4', d.weapons[0].attack, 2 + 0 - 4);
  eq('Wizard dagger IS proficient', d.weapons[1].proficient, true);
  has('non-proficiency warned', d.warnings, 'not proficient');
})();

/* ============================================================ 7. SPELLS PER DAY
   Wizard 7 with INT 18 (+4). Base table 4/4/3/2/1 for levels 0-4.
   Bonus spells for a +4 modifier: +1 at each of levels 1-4 (CRB p.17).
   -> 4 / 5 / 4 / 3 / 2. */
(function () {
  const ch = mk({ name: 'Wiz7', levels: [{ cls: 'Wizard', n: 7 }] });
  ch.abilities.base = { str: 10, dex: 10, con: 10, int: 18, wis: 10, cha: 10 };
  ch.abilities.house = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  const d = E.derive(ch);
  const c = d.casting[0];
  eq('Wizard 7 slots', c.slots, { 0: 4, 1: 5, 2: 4, 3: 3, 4: 2 });
  eq('Wizard 7 max spell level', c.maxSpellLevel, 4);
  eq('Wizard 7 save DC base', c.saveDcBase, 14);
  eq('Wizard 7 concentration', c.concentration, 11);
  eq('Wizard BAB at 7 is half', d.babBase, 3);

  /* Cleric 5, WIS 16 (+3): base 4/3/2/1, +1 bonus at levels 1-3, +1 domain at 1-3.
     Orisons stay at 4 from 2nd level on — they do not climb with level. */
  const cl = mk({ name: 'Cle5', levels: [{ cls: 'Cleric', n: 5 }] });
  cl.abilities.base = { str: 10, dex: 10, con: 10, int: 10, wis: 16, cha: 10 };
  cl.abilities.house = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  const dc = E.derive(cl).casting[0];
  eq('Cleric 5 slots incl. domain', dc.slots, { 0: 4, 1: 5, 2: 4, 3: 3 });

  /* A low casting ability does not grant bonus spells. */
  const lw = mk({ levels: [{ cls: 'Wizard', n: 7 }] });
  lw.abilities.base = { str: 10, dex: 10, con: 10, int: 11, wis: 10, cha: 10 };
  lw.abilities.house = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  eq('Wizard INT 11 gets no bonus slots', E.derive(lw).casting[0].slots, { 0: 4, 1: 4, 2: 3, 3: 2, 4: 1 });
})();

/* ============================================================ 8. SKILLS
   Rogue 3, DEX 16 base (no house DEX bump) -> +3. Stealth is a rogue class skill.
   5 ranks -> 5 + 3 DEX + 3 class = 11. Leather armor ACP 0 so no penalty.
   Knowledge (arcana) is NOT a rogue class skill -> ranks + INT only. */
(function () {
  const ch = mk({ name: 'Sneak', levels: [{ cls: 'Rogue', n: 3 }], armor: 'Leather' });
  ch.abilities.base = { str: 10, dex: 16, con: 12, int: 14, wis: 10, cha: 10 };
  ch.abilities.house = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  ch.skills = { Stealth: { ranks: 3, misc: 0 }, 'Knowledge (arcana)': { ranks: 2, misc: 0 } };
  const d = E.derive(ch);
  const st = d.skills.find(function (s) { return s.name === 'Stealth'; });
  const ka = d.skills.find(function (s) { return s.name === 'Knowledge (arcana)'; });
  eq('Stealth is a class skill', st.isClass, true);
  eq('Stealth total (3 ranks + 3 DEX + 3 class)', st.total, 9);
  eq('Knowledge (arcana) not a rogue class skill', ka.isClass, false);
  eq('Knowledge (arcana) total (2 + 2 INT)', ka.total, 4);
  /* Rogue 8 + INT 2 = 10/level x3 = 30, +3 human = 33 */
  eq('Rogue 3 skill ranks', d.skillRanks.total, 33);

  /* Armor check penalty reaches ACP skills only. */
  const hv = mk({ levels: [{ cls: 'Rogue', n: 3 }], armor: 'Chainmail' });
  hv.abilities.base = { str: 10, dex: 16, con: 12, int: 14, wis: 10, cha: 10 };
  hv.abilities.house = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  hv.skills = { Stealth: { ranks: 3, misc: 0 }, Bluff: { ranks: 3, misc: 0 } };
  const dh = E.derive(hv);
  eq('Chainmail ACP is -5', dh.acp, -5);
  eq('Stealth takes the ACP', dh.skills.find(function (s) { return s.name === 'Stealth'; }).acp, -5);
  eq('Bluff does not take the ACP', dh.skills.find(function (s) { return s.name === 'Bluff'; }).acp, 0);
})();

/* ============================================================ 9. FEAT PREREQUISITES */
(function () {
  /* Power Attack needs STR 13 and BAB +1. A wizard 1 with STR 10 fails both. */
  const ch = mk({ levels: [{ cls: 'Wizard', n: 1 }], feats: [{ name: 'Power Attack', choice: '' }] });
  ch.abilities.base = { str: 10, dex: 10, con: 10, int: 16, wis: 10, cha: 10 };
  ch.abilities.house = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  const d = E.derive(ch);
  has('Power Attack STR prereq caught', d.warnings, 'needs STR 13');
  has('Power Attack BAB prereq caught', d.warnings, 'needs base attack bonus +1');

  /* A fighter 3 with STR 18 meets them. */
  const f = mk({ levels: [{ cls: 'Fighter', n: 3 }], feats: [{ name: 'Power Attack', choice: '' }] });
  f.abilities.base = { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 10 };
  const df = E.derive(f);
  hasNot('Power Attack passes for a fighter', df.warnings, 'needs STR 13');

  /* Chained feats: Great Cleave needs Power Attack AND Cleave. */
  const g = mk({ levels: [{ cls: 'Fighter', n: 4 }], feats: [{ name: 'Great Cleave', choice: '' }] });
  g.abilities.base = { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 10 };
  const dg = E.derive(g);
  has('Great Cleave missing Power Attack', dg.warnings, 'needs the Power Attack feat');
  has('Great Cleave missing Cleave', dg.warnings, 'needs the Cleave feat');

  /* Duplicate feats are flagged. */
  const dup = mk({ levels: [{ cls: 'Fighter', n: 3 }], feats: [{ name: 'Dodge', choice: '' }, { name: 'Dodge', choice: '' }] });
  dup.abilities.base = { str: 12, dex: 14, con: 12, int: 10, wis: 10, cha: 10 };
  has('duplicate feat flagged', E.derive(dup).warnings, 'Duplicate feat');
})();

/* ============================================================ 10. FEAT EFFECTS FEED THE SHEET */
(function () {
  const ch = mk({ levels: [{ cls: 'Fighter', n: 3 }] });
  ch.abilities.base = { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 8 };
  const before = E.derive(ch);
  ch.feats = [
    { name: 'Improved Initiative', choice: '' }, { name: 'Dodge', choice: '' },
    { name: 'Toughness', choice: '' }, { name: 'Iron Will', choice: '' }
  ];
  const after = E.derive(ch);
  eq('Improved Initiative adds +4', after.init - before.init, 4);
  eq('Dodge adds +1 AC', after.ac.total - before.ac.total, 1);
  eq('Iron Will adds +2 Will', after.saves.will.total - before.saves.will.total, 2);
  eq('Toughness adds 3 hp at level 3', after.hp.max - before.hp.max, 3);
  /* Toughness gives +1/HD once HD exceeds 3. */
  const l7 = mk({ levels: [{ cls: 'Fighter', n: 7 }], feats: [{ name: 'Toughness', choice: '' }] });
  l7.abilities.base = { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 8 };
  eq('Toughness at 7 HD is +7', E.hitPoints(l7, 0).toughness, 7);
})();

/* ============================================================ 11. ENCUMBRANCE
   STR 18 -> light load 100 lb. Full plate (50) + tower shield (45) + greatsword (8) = 103
   -> medium load: max DEX 3, ACP -3 extra, speed capped. */
(function () {
  const ch = mk({ levels: [{ cls: 'Fighter', n: 3 }], armor: 'Full plate', shield: 'Shield, tower', weapons: [{ name: 'Greatsword' }] });
  ch.abilities.base = { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 8 };
  const d = E.derive(ch);
  eq('light load limit at STR 18', d.carry.light, 100);
  eq('total weight', d.carry.current, 103);
  eq('load level', d.loadLevel, 'medium');
  has('encumbrance warned', d.warnings, 'medium load');

  const light = mk({ levels: [{ cls: 'Rogue', n: 1 }], armor: 'Leather' });
  light.abilities.base = { str: 14, dex: 14, con: 12, int: 12, wis: 10, cha: 10 };
  light.abilities.house = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  eq('leather alone is a light load', E.derive(light).loadLevel, 'light');
})();

/* ============================================================ 12. MAGIC ITEMS */
(function () {
  const ch = mk({ levels: [{ cls: 'Fighter', n: 5 }] });
  ch.abilities.base = { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 8 };
  const before = E.derive(ch);
  ch.magic = [
    { name: 'Belt of Giant Strength +2', slot: 'Belt' },
    { name: 'Cloak of Resistance +1', slot: 'Shoulders' },
    { name: 'Ring of Protection +1', slot: 'Ring (1)' },
    { name: 'Amulet of Natural Armor +1', slot: 'Neck' }
  ];
  const after = E.derive(ch);
  eq('Belt +2 raises STR 18 -> 20', after.abilities.str, 20);
  eq('STR 20 modifier is +5', after.mods.str, 5);
  eq('Cloak +1 raises all saves', after.saves.fort.total - before.saves.fort.total, 1);
  eq('Ring +1 and Amulet +1 give +2 AC', after.ac.total - before.ac.total, 2);
  eq('deflection reaches touch AC', after.ac.touch - before.ac.touch, 1);
  eq('natural armor does NOT reach touch AC', after.ac.natural, 1);

  /* Two belts do not stack — the better one wins. */
  ch.magic.push({ name: 'Belt of Giant Strength +2', slot: 'Belt' });
  eq('same-type enhancement does not stack', E.derive(ch).abilities.str, 20);
})();

/* ============================================================ 13. MONK unarmored AC and speed
   Monk 6, WIS 16 (+3), DEX 14 (+2), no armor: AC = 10 + 2 DEX + 3 WIS + 1 (level 4+) = 16.
   Fast movement at 6th is +20 -> speed 50. Monk has all-good saves. */
(function () {
  const ch = mk({ name: 'Monk', levels: [{ cls: 'Monk', n: 6 }] });
  ch.abilities.base = { str: 12, dex: 14, con: 12, int: 10, wis: 16, cha: 10 };
  ch.abilities.house = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  const d = E.derive(ch);
  eq('Monk 6 unarmored AC', d.ac.total, 16);
  eq('Monk 6 speed', d.speed, 50);
  eq('Monk 6 all saves good', [d.saves.fort.base, d.saves.ref.base, d.saves.will.base], [5, 5, 5]);
  /* Armor switches the monk bonus off entirely. */
  ch.armor = 'Chain shirt';
  const d2 = E.derive(ch);
  eq('armored monk loses the WIS AC bonus', d2.ac.monk, 0);
  eq('armored monk loses fast movement', d2.speed, 30);
})();

/* ============================================================ 15. MANUAL OVERRIDES
   Added 2026-09-10: "I would like the ability to edit every field." A computed total is the one
   kind of field with no box by nature, so a typed value has to beat the arithmetic somewhere.
   Prove these can fail:  node engine_tests.js --mutate=nooverride  */
(function () {
  const base = function () {
    const c = mk({ levels: [{ cls: 'Fighter', n: 3 }] });
    c.abilities.base = { str: 14, dex: 14, con: 12, int: 10, wis: 10, cha: 10 };
    return c;
  };
  const plain = E.derive(base());

  /* 1. A typed number wins. */
  const c1 = base(); c1.overrides = { ac: 19 };
  eq('an overridden AC replaces the computed one', E.derive(c1).ac.total, 19);

  /* 2. AND IT MUST NOT LEAK. Overrides are applied last on purpose: an overridden BAB that fed
     back into the math would silently rewrite CMB, CMD and the whole attack routine, so one
     typed number would change half the sheet. Overriding a total means "print this here". */
  const c2 = base(); c2.overrides = { bab: 7 };
  const d2 = E.derive(c2);
  eq('the overridden BAB itself is used', d2.babBase, 7);
  eq('CMB does not follow it', d2.cmb, plain.cmb);
  eq('CMD does not follow it', d2.cmd, plain.cmd);
  eq('the attack sequence does not follow it', d2.attackSeq, plain.attackSeq);

  /* 3. Zero is a real answer — a speed of 0, a BAB of 0. A truthiness check would eat it. */
  const c3 = base(); c3.overrides = { speed: 0 };
  const d3 = E.derive(c3);
  eq('an override of 0 is honoured', d3.speed, 0);
  eq('and carries through to derived run speed', d3.speedRun, 0);

  /* 4. Empty means "not overridden", not "zero" — this is what clearing the box sends. */
  ['', null, undefined].forEach(function (blank, i) {
    const c = base(); c.overrides = { ac: blank };
    eq('a blank override (' + i + ') leaves the computed value', E.derive(c).ac.total, plain.ac.total);
  });

  /* 5. Garbage is ignored rather than turning a total into NaN. */
  const c5 = base(); c5.overrides = { ac: 'twelve' };
  eq('a non-numeric override is ignored', E.derive(c5).ac.total, plain.ac.total);

  /* 6. The sheet says which numbers are somebody's word, and what it would have said. */
  const c6 = base(); c6.overrides = { ac: 19, will: 4 };
  const d6 = E.derive(c6);
  eq('overridden totals are flagged', [d6.overridden.ac, d6.overridden.will], [true, true]);
  eq('the computed value is kept for the reset', d6.computed.ac, plain.ac.total);
  has('the rules check names the manual edit', d6.warnings, 'AC is set by hand to 19');
  has('and states what the sheet computes', d6.warnings, 'the sheet computes ' + plain.ac.total);

  /* 7. Editing by hand is legal — it must not read as a fault. */
  eq('a manual edit is info, not a warning',
    d6.warnings.filter(function (w) { return w.where === 'Manual edit'; })
      .map(function (w) { return w.sev; }), ['info', 'info']);

  /* 8. Every stat the table claims is overridable actually is. */
  const missed = E.OVERRIDABLE.filter(function (o) {
    const c = base(); c.overrides = {}; c.overrides[o.key] = 42;
    return E.derive(c).overridden[o.key] !== true;
  }).map(function (o) { return o.key; });
  eq('every stat in E.OVERRIDABLE can actually be overridden', missed, []);
}());

/* ============================================================ 14. VALIDATION WARNINGS */
(function () {
  /* POINT BUY IS RETIRED (2026-09-10). Imported pregame scores are the scores, so a line that
     would once have been 22 points over budget must now draw no comment at all — and neither
     must a 19, which is outside the old 7-18 range but is simply what somebody rolled.
     Proven able to fail by --mutate=pointbuy, which puts both warnings back. */
  const ch = mk({ levels: [{ cls: 'Fighter', n: 3 }] });
  ch.abilities.base = { str: 18, dex: 16, con: 16, int: 14, wis: 14, cha: 14 };
  const wRich = E.derive(ch).warnings;
  hasNot('no over-budget warning on a rich stat line', wRich, 'over budget');
  hasNot('no point-buy language anywhere', wRich, 'point buy');
  hasNot('no point-buy language anywhere (capitalised)', wRich, 'Point buy');

  const hiRoll = mk({ levels: [{ cls: 'Fighter', n: 3 }] });
  hiRoll.abilities.base = { str: 19, dex: 16, con: 16, int: 19, wis: 14, cha: 14 };
  hasNot('a rolled 19 is not flagged', E.derive(hiRoll).warnings, 'outside the 7-18');

  /* The one ability rule that DOES survive: a single +1 at 4th level. */
  const lv4 = mk({ levels: [{ cls: 'Fighter', n: 4 }] });
  has('the 4th-level increase is offered', E.derive(lv4).warnings, 'ability increase(s) still unspent');
  lv4.abilities.levelUp.str = 2;
  has('spending more than one is caught', E.derive(lv4).warnings, 'but only 1 earned');
  const lv3 = mk({ levels: [{ cls: 'Fighter', n: 3 }] });
  hasNot('nothing is offered before 4th', E.derive(lv3).warnings, 'still unspent');

  /* Skill ranks over the character-level cap. */
  const sk = mk({ levels: [{ cls: 'Rogue', n: 2 }] });
  sk.skills = { Stealth: { ranks: 5, misc: 0 } };
  has('skill rank cap', E.derive(sk).warnings, 'the cap is your character level');

  /* Alignment vs. class. */
  const pal = mk({ levels: [{ cls: 'Paladin', n: 3 }], alignment: 'Chaotic Evil' });
  has('paladin alignment', E.derive(pal).warnings, 'Paladin requires Lawful Good');
  const mk2 = mk({ levels: [{ cls: 'Monk', n: 3 }], alignment: 'Chaotic Good' });
  has('monk alignment', E.derive(mk2).warnings, 'Monk requires a lawful alignment');
  const bar = mk({ levels: [{ cls: 'Barbarian', n: 3 }], alignment: 'Lawful Good' });
  has('barbarian alignment', E.derive(bar).warnings, 'Barbarian must be nonlawful');

  /* Level past the campaign ceiling. */
  const hi = mk({ levels: [{ cls: 'Fighter', n: 9 }] });
  has('level over 7 warned', E.derive(hi).warnings, 'past the Riddle of Steel ceiling');

  /* The unverified-table notice fires for ANY class carrying verify:true. No shipped class
     carries it now (all four APG tables were verified against the SRD on 2026-09-09), so this
     tests the mechanism on a synthetic class rather than on today's data. */
  (function () {
    const real = D.CLASS_BY_NAME['Oracle'];
    const fake = JSON.parse(JSON.stringify(real)); fake.verify = true;
    D.CLASS_BY_NAME['Oracle'] = fake;
    const orc = mk({ levels: [{ cls: 'Oracle', n: 3 }] });
    has('verify:true raises the spot-check notice', E.derive(orc).warnings, 'flagged for a book spot-check');
    D.CLASS_BY_NAME['Oracle'] = real;
    const clean = mk({ levels: [{ cls: 'Oracle', n: 3 }] });
    hasNot('no spot-check notice once verified', E.derive(clean).warnings, 'flagged for a book spot-check');
  })();

  /* A clean Core character produces no 'warn' severity findings. */
  const clean = mk({ name: 'Clean', alignment: 'Neutral Good', nativeLanguage: 'Aquilonian',
                     levels: [{ cls: 'Fighter', n: 3 }] });
  clean.abilities.base = { str: 15, dex: 14, con: 13, int: 10, wis: 12, cha: 10 };
  clean.feats = [{ name: 'Power Attack', choice: '' }, { name: 'Dodge', choice: '' },
                 { name: 'Weapon Focus', choice: 'Longsword' }, { name: 'Toughness', choice: '' }];
  clean.skills = { Climb: { ranks: 3, misc: 0 }, Intimidate: { ranks: 3, misc: 0 }, Ride: { ranks: 3, misc: 0 } };
  const dcl = E.derive(clean);
  const hard = dcl.warnings.filter(function (w) { return w.sev === 'warn'; });
  eq('clean level-3 fighter has no hard warnings', hard.map(function (w) { return w.msg; }), []);
})();

/* ============================================================ 15. FEAT SLOT COUNTING
   Human Fighter 3: 1 (1st) + 1 (3rd) = 2 general, +1 human, + fighter 1st and 2nd = 2.
   Total 5. */
(function () {
  const ch = mk({ levels: [{ cls: 'Fighter', n: 3 }] });
  eq('human fighter 3 feat slots', E.featsEarned(ch), 5);
  const r = mk({ levels: [{ cls: 'Rogue', n: 3 }] });
  eq('human rogue 3 feat slots', E.featsEarned(r), 3);
  const w = mk({ levels: [{ cls: 'Wizard', n: 5 }] });
  eq('human wizard 5 feat slots (incl. Scribe Scroll + 5th)', E.featsEarned(w), 6);
})();

/* Sorcerer bloodline feats start at 7th (CRB): human 3 = 1st + 3rd + human; 7 = four odd
   levels + human + one bloodline. */
(function () {
  eq('human sorcerer 3 feat slots', E.featsEarned(mk({ levels: [{ cls: 'Sorcerer', n: 3 }] })), 3);
  eq('human sorcerer 6 feat slots', E.featsEarned(mk({ levels: [{ cls: 'Sorcerer', n: 6 }] })), 4);
  eq('human sorcerer 7 feat slots', E.featsEarned(mk({ levels: [{ cls: 'Sorcerer', n: 7 }] })), 6);
})();

/* Spells known. A 1st-level sorcerer knows two 1st-level spells. */
(function () {
  const four = ['Mage Armor', 'Magic Missile', 'Charm Person', 'Burning Hands'];
  const cast = function (levels, known) {
    const ch = mk({ levels: levels });
    ch.abilities.base = { str: 10, dex: 10, con: 10, int: 16, wis: 10, cha: 16 };
    ch.spells = { known: known, prepared: {}, notes: '' };
    return E.derive(ch).warnings;
  };
  has('sorcerer with too many spells known', cast([{ cls: 'Sorcerer', n: 1 }], four), 'the class allows 2');
  hasNot('sorcerer at the limit', cast([{ cls: 'Sorcerer', n: 1 }], four.slice(0, 2)), 'known, the class allows');
  hasNot('a wizard spellbook has no limit', cast([{ cls: 'Wizard', n: 1 }], four), 'known, the class allows');
  hasNot('sorcerer/wizard: the spellbook can hold them', cast([{ cls: 'Sorcerer', n: 1 }, { cls: 'Wizard', n: 1 }], four), 'known, the class allows');
})();

/* ============================================================ 16. WEALTH AND XP */
(function () {
  const ch = mk({ levels: [{ cls: 'Fighter', n: 3 }] });
  ch.wealth = { pp: 1, gp: 25, sp: 30, cp: 40 };
  const d = E.derive(ch);
  eq('wealth in gp', d.wealthGp, 10 + 25 + 3 + 0.4);
  eq('XP threshold for level 3', D.XP_MEDIUM[3], 5000);
  eq('wealth by level 3', D.WEALTH_BY_LEVEL[3], 3000);
  /* 100 coins weigh 2 lb. */
  const only = mk({ levels: [{ cls: 'Fighter', n: 1 }] });
  only.wealth = { pp: 0, gp: 100, sp: 0, cp: 0 };
  eq('100 coins weigh 2 lb', E.totalWeight(only), 2);
})();

/* character traits (2026-12-23) */
(function () {
  const list = D.TRAITS || [];
  eq('63 traits to pick from', list.length, 63);
  eq('every one has a name, list and clean text', list.filter(function (t) { return !t.name || !t.type || !t.text || /[<>]/.test(t.text); }).length, 0);
  eq('no name twice', new Set(list.map(function (t) { return t.name; })).size, list.length);
  const look = E.traitByName || function () { return null; };
  eq('found however it was typed', (look(' reactionary ') || {}).type, 'Combat');
  eq('an invented one is not', look('Friend of Ghost'), null);
  const said = function (traits) {
    const c = mk({ levels: [{ cls: 'Fighter', n: 1 }] }); c.traits = traits;
    return E.validate(c, E.derive(c)).filter(function (w) { return w.where === 'Traits'; }).length;
  };
  eq('two from one list is pointed out', said(['Reactionary', 'Anatomist']), 1);
  eq('two different lists are fine', said(['Reactionary', 'Highlander']), 0);
  eq('typed ones are left alone', said(['Friend of Ghost', 'Another']), 0);
})();

/* which spells can be chosen (2026-12-23) */
(function () {
  const access = E.spellAccess || function () { return {}; };
  const wiz = function (n, int) {
    const c = mk({ levels: [{ cls: 'Wizard', n: n }] }); c.abilities.base.int = int; return c;
  };
  const may = function (c, name) { return access(c, E.derive(c).casting, D.SPELL_BY_NAME[name]); };
  eq('a 1st-level wizard may take Magic Missile', may(wiz(1, 16), 'Magic Missile').ok, true);
  eq('but not Fireball', may(wiz(1, 16), 'Fireball').ok, false);
  eq('a 5th-level wizard may', may(wiz(5, 16), 'Fireball').ok, true);
  eq('not with too low a casting score', may(wiz(5, 10), 'Fireball').why, 'needs INT 13');
  eq('a spell off the class list', may(wiz(5, 16), 'Cure Light Wounds').ok, false);
})();

/* what can be chosen per spell level, and what is open (2026-12-23) */
(function () {
  const budget = E.spellBudget || function () { return []; };
  const mkc = function (levels, known) {
    const c = mk({ levels: levels });
    c.abilities.base = { str: 10, dex: 10, con: 10, int: 16, wis: 16, cha: 16 };
    c.spells = { known: known || [], prepared: {}, notes: '' };
    return c;
  };
  const of = function (c) { return budget(c, E.derive(c).casting); };
  const row = function (list, L) {
    const r = (list || []).filter(function (x) { return x.level === L; })[0] || {};
    return [r.allowed === undefined ? r.slots : r.allowed, r.have === undefined ? r.filled : r.have, r.open];
  };

  const sor = of(mkc([{ cls: 'Sorcerer', n: 1 }], ['Magic Missile']))[0] || {};
  eq('sorcerer 1st-level spells known: allowed, chosen, open', row(sor.known, 1), [2, 1, 1]);
  eq('sorcerer cantrips', row(sor.known, 0), [4, 0, 4]);
  eq('a sorcerer prepares nothing', sor.prepared, null);
  eq('over the limit is a negative open count',
    row((of(mkc([{ cls: 'Sorcerer', n: 1 }], ['Mage Armor', 'Magic Missile', 'Charm Person']))[0] || {}).known, 1), [2, 3, -1]);

  const w = mkc([{ cls: 'Wizard', n: 3 }], ['Magic Missile', 'Scorching Ray', 'Detect Magic']);
  const wiz = of(w)[0] || {};
  eq('wizard free spellbook entries: 3 + INT 3 + 2 per level, cantrips free', wiz.book, { name: 'spellbook', free: 10, have: 2 });
  eq('wizard has no spells-known column', wiz.known, null);
  eq('wizard empty 1st-level slots', row(wiz.prepared, 1), [3, 0, 3]);
  E.prepare(w, 'Wizard|1|0', 'Magic Missile');
  eq('a filled slot is counted', row((of(w)[0] || {}).prepared, 1), [3, 1, 2]);
  w.abilities.levelUp.int = 2;
  eq('a later INT increase adds no free spells', ((of(w)[0] || {}).book || {}).free, 10);

  eq('alchemist formulae: 2 + INT 3 + 1 per level', (of(mkc([{ cls: 'Alchemist', n: 3 }]))[0] || {}).book,
    { name: 'formula book', free: 7, have: 0 });
  eq('a witch keeps them in the familiar', ((of(mkc([{ cls: 'Witch', n: 1 }]))[0] || {}).book || {}).name, 'familiar');
  eq('a cleric records nothing', (of(mkc([{ cls: 'Cleric', n: 1 }]))[0] || {}).book, null);

  const dull = mkc([{ cls: 'Sorcerer', n: 4 }]);
  dull.abilities.base.cha = 11;
  eq('too low a score says so', (((of(dull)[0] || {}).known || []).filter(function (x) { return x.level === 2; })[0] || {}).why,
    'needs CHA 12');

  const two = of(mkc([{ cls: 'Sorcerer', n: 1 }, { cls: 'Wizard', n: 1 }], ['Magic Missile']));
  eq('a spell on both lists is not charged to either', [row((two[0] || {}).known, 1), ((two[1] || {}).book || {}).have,
    (two[0] || {}).uncounted, (two[1] || {}).uncounted], [[2, 0, 2], 0, 1, 1]);
})();

/* Add spell fills a slot for whole-list classes (2026-12-23) */
(function () {
  const slotOnly = E.slotOnly || function () {};
  const openSlot = E.openSlot || function () {};
  const inSlots = E.inSlots || function () { return {}; };
  const make = function (levels) {
    const c = mk({ levels: levels });
    c.abilities.base.wis = 16; c.abilities.base.int = 16; c.abilities.base.cha = 16;
    return c;
  };
  const casting = function (c) { return E.derive(c).casting; };
  const prep = function (c) { return E.preparation(c, casting(c)); };
  const spell = function (n) { return D.SPELL_BY_NAME[n]; };
  const take = function (c, name) {
    const slot = openSlot(prep(c), spell(name));
    if (slot) E.prepare(c, slot.key, name);
    return slot ? slot.key : null;
  };

  const druid = make([{ cls: 'Druid', n: 2 }]);
  eq('a druid spell goes to a slot', slotOnly(casting(druid), spell('Entangle')), true);
  eq('1st-level picks fill the 1st-level slots and then stop',
    [take(druid, 'Entangle'), take(druid, 'Entangle'), take(druid, 'Faerie Fire'), take(druid, 'Longstrider')],
    ['Druid|1|0', 'Druid|1|1', 'Druid|1|2', null]);
  eq('the same spell twice is counted twice', (inSlots(prep(druid)).Entangle || []).length, 2);
  eq('an orison takes an orison slot', take(druid, 'Guidance'), 'Druid|0|0');
  E.prepare(druid, 'Druid|1|1', '');
  eq('an emptied slot is offered again', take(druid, 'Longstrider'), 'Druid|1|1');

  const full = make([{ cls: 'Druid', n: 3 }]);
  ['Entangle', 'Entangle', 'Entangle', 'Entangle'].forEach(function (n) { take(full, n); });
  eq('a higher slot is not used up by a pick', (inSlots(prep(full)).Entangle || []).length, 3);

  eq('a wizard still records', slotOnly(casting(make([{ cls: 'Wizard', n: 1 }])), spell('Magic Missile')), false);
  eq('a sorcerer still records', slotOnly(casting(make([{ cls: 'Sorcerer', n: 1 }])), spell('Magic Missile')), false);
  eq('a spell also on a spellbook list is recorded',
    slotOnly(casting(make([{ cls: 'Cleric', n: 1 }, { cls: 'Wizard', n: 1 }])), spell('Detect Magic')), false);
})();

/* spells the DM has ruled out for players: marked, not removed (2026-12-23) */
(function () {
  const banned = E.isBanned || function () {};
  eq('detect magic, invisibility and fly are ruled out',
    [banned('Detect Magic'), banned('invisibility'), banned('Fly')], [true, true, true]);
  eq('so are identify, arcane sight and rope trick',
    [banned('Identify'), banned('Arcane Sight'), banned('Rope Trick')], [true, true, true]);
  eq('their relatives and the ones the owner kept are not',
    ['Greater Invisibility', 'See Invisibility', 'Invisibility Purge', 'Vanish', 'Zone of Truth', 'Detect Thoughts',
      'Speak with Dead', 'Create Water', 'Goodberry'].filter(function (n) { return banned(n) !== false; }), []);
  const c = mk({ levels: [{ cls: 'Wizard', n: 5 }] }); c.abilities.base.int = 16;
  c.spells.known = ['Fly'];
  E.prepare(c, 'Wizard|3|0', 'Fly');
  const rows = E.preparation(c, E.derive(c).casting)[0].rows;
  const slot = rows.filter(function (r) { return r.key === 'Wizard|3|0'; })[0];
  eq('a held one is kept, with a note', [slot.spell, slot.note],
    ['Fly', 'not allowed for players in this adventure']);
  eq('and is still among the options, for an NPC',
    slot.options.some(function (g) { return g.names.indexOf('Fly') >= 0; }), true);
})();

/* Items moved to "Items with undiscovered effects": display only, one row per entry. */
(function () {
  const ch = { magic: [{ name: 'ring', note: 'plain' }, { name: 'ring', note: 'hot' }], items: [{ name: 'rope', note: '' }], weapons: [] };
  const claim = function (list, name, note) { return { from: { list: list, name: name, note: note } }; };
  const held = E.claimedRows(ch, [claim('magic', 'ring', 'hot'), { name: 'no from' }]);
  eq('the row with the same note is taken, not its namesake', [held.magic, held.items], [{ 1: true }, {}]);
  eq('an edited note still matches by name, one row only', E.claimedRows(ch, [claim('magic', 'ring', 'gone')]).magic, { 0: true });
  eq('two entries take two rows', E.claimedRows(ch, [claim('magic', 'ring', 'x'), claim('magic', 'ring', 'hot')]).magic, { 0: true, 1: true });
  eq('an item with another name is left alone', E.claimedRows(ch, [claim('items', 'torch', '')]).items, {});
  eq('a note splits into effect, drawback and the DM\'s remark',
    E.splitEffects('UNCONFIRMED — never shown working. DM to rule. It hums. Drawback: hunted. Taken when captured — recover, replace or have the DM restore it.'),
    { effects: ['It hums.', 'Drawback: hunted.'], aside: 'UNCONFIRMED — never shown working. DM to rule.' });
})();

/* A skill holds no more ranks than the character has levels. */
(function () {
  const ch = E.blankCharacter();
  const cap = function (v, name) { return E.cappedRanks(ch, name || 'Climb', v); };
  eq('no levels, no ranks', cap(2), 0);
  ch.levels = [{ cls: 'Fighter', n: 2 }, { cls: 'Rogue', n: 1 }];
  eq('the cap is the total level, across classes', [cap(9), cap(3), cap(1)], [3, 3, 1]);
  eq('nothing negative or fractional', [cap(-2), cap(2.7), cap('')], [0, 2, 0]);

  ch.race = 'Dwarf';   /* no extra ranks from race */
  const total = E.skillRankBudget(ch).total;
  eq('the budget used below', total, 12);
  const r = function (n) { return { ranks: n, misc: 0 }; };
  ch.skills = { Climb: r(3), Ride: r(3), Swim: r(3), Stealth: r(1) };
  eq('a new skill gets only what is left', cap(3, 'Bluff'), 2);
  eq('a skill counts what it already holds', [cap(3, 'Climb'), cap(3, 'Stealth')], [3, 3]);
  ch.skills.Bluff = r(2);
  eq('nothing left, nothing more', [cap(3, 'Perception'), cap(3, 'Stealth'), cap(3, 'Bluff')], [0, 1, 2]);
  ch.skills.Stealth = r(3); ch.skills.Bluff = r(3);
  eq('over budget: keep or lower, never raise',
    [cap(3, 'Stealth'), cap(1, 'Stealth'), cap(1, 'Perception'), E.cappedRanks(ch, 'Climb', 9)], [3, 1, 0, 3]);
})();

/* ============================================================ LANGUAGES */
(function () {
  const list = D.LANGUAGES || [];
  eq('no Common to pick', list.filter(function (l) { return /common/i.test(l); }), []);
  eq('the list is there, sorted and without repeats',
    [list.length > 0, list], [true, Array.from(new Set(list)).sort()]);
  ['Aquilonian', 'Nemedian', 'Zamoran', 'Stygian', 'Cimmerian', 'Turanian'].forEach(function (l) {
    eq(l + ' is offered', list.indexOf(l) >= 0, true);
  });
  ['Acheronian', 'Atlantean', 'Lemurian', 'Pictish'].forEach(function (l) {
    eq(l + ' is offered', list.indexOf(l) >= 0, true);
  });
  eq('the dead tongues are marked, and Pictish is not one', D.DEAD_LANGUAGES,
    ['Acheronian', 'Atlantean', 'Lemurian']);
  eq('no homeland speaks a dead tongue', D.HOMELANDS.filter(function (h) {
    return (D.DEAD_LANGUAGES || []).indexOf((D.HOMELAND_LANGUAGE || {})[h]) >= 0;
  }), []);
  const ch = E.blankCharacter();
  eq('a new character speaks nothing until chosen', [ch.nativeLanguage, ch.languages], ['', []]);
  const asks = function () {
    return E.derive(ch).warnings.filter(function (w) { return /native language/.test(w.msg); }).length;
  };
  eq('no native language is pointed out', asks(), 1);
  ch.nativeLanguage = 'Zamoran';
  eq('and not once it is chosen', asks(), 0);
  ch.languages = ['Common', ' common ', 'Zamoran', 'Stygian', '', 'Old Acheronian'];
  eq('Common and a repeat of the native one go; blanks and typed ones stay',
    E.cleanLanguages ? E.cleanLanguages(ch) : null, ['Stygian', '', 'Old Acheronian']);

  const free = function (c) { return E.freeLanguages ? E.freeLanguages(c).map(function (f) { return f.name; }) : null; };
  const own = E.blankCharacter(); own.languages = ['Nemedian'];
  eq('a character built here speaks Nemedian free too', [free(own), E.cleanLanguages(own)], [['Nemedian'], []]);
  own.twoSnakes = {};
  eq('an imported one speaks Nemedian free, and does not list it twice',
    [free(own), E.cleanLanguages(own)], [['Nemedian'], []]);
  own.nativeLanguage = 'Nemedian';
  eq('a Nemedian already has it', free(own), []);

  /* the homeland's language comes free */
  eq('every homeland has a language from the list', D.HOMELANDS.filter(function (h) {
    return D.LANGUAGES.indexOf((D.HOMELAND_LANGUAGE || {})[h]) < 0;
  }), []);
  const native = function (c) { return E.nativeLanguage ? E.nativeLanguage(c) : c.nativeLanguage; };
  const warned = function (c) {
    return E.derive(c).warnings.some(function (w) { return /native language/.test(w.msg); });
  };
  const born = mk({ name: 'Born', homeland: 'Cimmeria', languages: ['Cimmerian', 'Stygian'] });
  eq('born in Cimmeria: Cimmerian is native without choosing', [native(born), free(born)], ['Cimmerian', ['Nemedian']]);
  eq('and is not listed again as learned', E.cleanLanguages(born), ['Stygian']);
  eq('and nothing is left to choose', warned(born), false);
  born.nativeLanguage = 'Aesir';
  eq('another native chosen: the homeland one is free beside it', [native(born), free(born)],
    ['Aesir', ['Cimmerian', 'Nemedian']]);
  born.homeland = 'Nemedia'; born.twoSnakes = { key: 'ts_char:x' };
  eq('an import born in Nemedia gets Nemedian once', free(born), ['Nemedian']);
  born.nativeLanguage = '';
  eq('and as the native one, not twice', [native(born), free(born)], ['Nemedian', []]);
  eq('no homeland and nothing chosen still asks', warned(mk({ name: 'Nowhere' })), true);

  /* how many extra languages may be learned */
  const scholar = function (int, over) {
    const c = mk(Object.assign({ name: 'Scholar', homeland: 'Cimmeria' }, over || {}));
    c.abilities.base.int = int;
    return c;
  };
  const budget = function (c) {
    const b = E.languageBudget ? E.languageBudget(c) : {};
    return [b.total, b.used];
  };
  const over = function (c) {
    return E.derive(c).warnings.filter(function (w) { return /extra languages/.test(w.msg); }).length;
  };
  eq('average INT and no Linguistics gives none', budget(scholar(10)), [0, 0]);
  eq('a low INT takes none away', budget(scholar(7, { skills: { Linguistics: { ranks: 2 } } })), [2, 0]);
  eq('INT and Linguistics add up', budget(scholar(14, { skills: { Linguistics: { ranks: 3 } } })), [5, 0]);
  eq('Cosmopolitan gives two', budget(scholar(10, { feats: [{ name: 'Cosmopolitan' }] })), [2, 0]);
  const rogue = function (ranks) {
    return scholar(10, { levels: [{ cls: 'Rogue', n: 2 }], skills: { Linguistics: { ranks: ranks } },
      choices: { 'Rogue|rogueTalent|2|0': 'Guileful Polyglot' } });
  };
  eq('Guileful Polyglot gives two, or four with Linguistics', [budget(rogue(0)), budget(rogue(1))], [[2, 0], [5, 0]]);
  const full = scholar(12, { languages: ['Stygian', '', 'Cimmerian', 'Nemedian'] });
  eq('blank, native and free ones are not counted', [budget(full), over(full)], [[1, 1], 0]);
  full.languages.push('Pictish');
  eq('one past the allowance is pointed out, not removed', [budget(full), over(full), full.languages.length], [[1, 2], 1, 5]);
})();

/* ============================================================ TRAIT LIMIT */
(function () {
  const who = function (over) { return mk(Object.assign({ name: 'Picker' }, over || {})); };
  const budget = function (c) {
    const b = E.traitBudget ? E.traitBudget(c) : {};
    return [b.total, b.used];
  };
  const over = function (c) {
    return E.derive(c).warnings.filter(function (w) { return /traits chosen/.test(w.msg); }).length;
  };
  const extra = { feats: [{ name: 'Additional Traits' }] };
  const paranoid = { title: 'Paranoid', text: 'You can no longer be suprised and gain the Alert combat trait. -2 Cha' };
  const granting = function (a) { return budget(who({ arduin: a }))[0]; };
  eq('two to begin with', budget(who()), [2, 0]);
  eq('Additional Traits gives two more', budget(who(extra)), [4, 0]);
  eq('an Arduin result that says it gains a trait gives one', granting(paranoid), 3);
  eq('a number typed for it wins over the text',
    [granting(Object.assign({ traits: 0 }, paranoid)), granting({ title: 'Gifted', text: 'Odd.', traits: 2 })], [2, 4]);
  eq('a result that only mentions a trait gives none', granting({ title: 'X', text: 'Your worst trait shows.' }), 2);
  eq('feat and Arduin add up', budget(who(Object.assign({ arduin: paranoid }, extra)))[0], 5);
  const full = who({ traits: ['Reactionary', 'Friend of Ghost', ''] });
  eq('a blank row is not counted, a typed one is', [budget(full), over(full)], [[2, 2], 0]);
  full.traits.push('Highlander');
  eq('one past the allowance is pointed out, not removed', [budget(full), over(full), full.traits.length], [[2, 3], 1, 4]);
})();

/* ============================================================ CLASS SKILLS */
(function () {
  const make = function (cls, over) {
    return Object.assign(E.blankCharacter(), { levels: [{ cls: cls, n: 1 }] }, over || {});
  };
  const bonus = function (c, name) {
    c.skills = Object.assign({}, c.skills); c.skills[name] = { ranks: 1, misc: 0 };
    return E.derive(c).skills.filter(function (s) { return s.name === name; })[0].classBonus;
  };
  eq('a class skill gets +3, another does not', [bonus(make('Fighter'), 'Climb'), bonus(make('Fighter'), 'Bluff')], [3, 0]);
  eq('no rank, no bonus',
    E.derive(make('Fighter')).skills.filter(function (s) { return s.name === 'Climb'; })[0].classBonus, 0);
  eq('a trait makes its skill a class skill', bonus(make('Fighter', { traits: ['Fast-Talker'] }), 'Bluff'), 3);
  const temple = make('Fighter', { traits: ['Child of the Temple'] });
  eq('a trait with a choice grants nothing until chosen', bonus(temple, 'Knowledge (religion)'), 0);
  temple.classSkillPicks = { 'Child of the Temple': 'Knowledge (religion)' };
  eq('then grants the one chosen', [bonus(temple, 'Knowledge (religion)'), bonus(temple, 'Knowledge (nobility)')], [3, 0]);
  temple.traits = [];
  eq('and stops with the trait', bonus(temple, 'Knowledge (religion)'), 0);
  const trick = make('Cleric', { choices: { 'Cleric|domain|1|0': 'Trickery', 'Cleric|domain|1|1': 'Knowledge' } });
  eq('domains add theirs', [bonus(trick, 'Stealth'), bonus(trick, 'Knowledge (local)')], [3, 3]);
  eq('the Survivalist talent adds Heal',
    bonus(Object.assign(make('Rogue'), { levels: [{ cls: 'Rogue', n: 2 }],
      choices: { 'Rogue|rogueTalent|2|0': 'Survivalist' } }), 'Heal'), 3);
  const arcane = make('Sorcerer', { choices: { 'Sorcerer|bloodline|1|0': 'Arcane' } });
  arcane.classSkillPicks = { 'Arcane bloodline': 'Knowledge (history)' };
  eq('the Arcane bloodline adds the Knowledge chosen', bonus(arcane, 'Knowledge (history)'), 3);

  /* Every name in the tables must be a real trait, and every trait that speaks of a class
     skill must be in them, so a new data import cannot drop one silently. */
  const offering = (D.TRAITS || []).filter(function (t) { return /class skill/i.test(t.text); });
  eq('every trait that grants a class skill is covered', offering.filter(function (t) {
    return !(E.classSkillGrants ? E.classSkillGrants(make('Fighter', { traits: [t.name] })) : [])
      .some(function (g) { return g.from === t.name; });
  }).map(function (t) { return t.name; }), []);
  eq('the trait data was loaded', offering.length > 20, true);
})();

/* ============================================================ ARCHETYPES (APG)
   Expected values are worked from each archetype's own text and the CRB class tables.
   Prove these can fail:  node engine_tests.js --mutate=noarchetype */
(function () {
  const arch = function (cls, n, names, over) {
    const ch = mk(Object.assign({ name: 'Arch', levels: [{ cls: cls, n: n }] }, over || {}));
    ch.abilities.base = { str: 16, dex: 14, con: 14, int: 10, wis: 18, cha: 10 };  /* WIS +4, DEX +2 */
    ch.archetypes = {}; ch.archetypes[cls] = names;
    return ch;
  };
  const skill = function (d, name) { return d.skills.filter(function (x) { return x.name === name; })[0]; };
  const weapon = function (ch, name) { return E.derive(Object.assign({}, ch, { weapons: [{ name: name }] })).weapons[0]; };
  const slotLists = function (ch) { return E.choiceSlots(ch).map(function (x) { return x.list; }); };
  const names = function (ch, cls) {
    return ((E.classDef ? E.classDef(ch, cls) : D.CLASS_BY_NAME[cls]).features || []).map(function (f) { return f.name; });
  };

  /* the data itself */
  const list = D.ARCHETYPES;
  eq('82 archetypes loaded', list.length, 82);
  const kept = [];
  list.forEach(function (a) {
    const res = a.removes.map(function (r) { return new RegExp(r); });
    a.features.forEach(function (f) {
      String(f.replaces || '').split(', ').filter(Boolean).forEach(function (rep) {
        D.CLASS_BY_NAME[a.cls].features.forEach(function (b) {
          const base = b.name.toLowerCase().replace(/\u2019/g, "'");
          if (base.indexOf(rep) === 0 && !res.some(function (r) { return r.test(b.name); })) kept.push(a.name + ': ' + b.name);
        });
      });
    });
  });
  eq('every replaced base feature is removed (Sacred Servant only changes smite)', kept, ['Sacred Servant: Smite Evil 1/day']);
  const feats = [], skills = [];
  list.forEach(function (a) {
    (a.grants || []).map(function (g) { return g[0]; }).concat(a.monkFeats || [], a.monkFeats6 || [])
      .forEach(function (f) { if (!D.FEAT_BY_NAME[f]) feats.push(a.name + ': ' + f); });
    [].concat(a.skillsAdd || [], a.skillsSet || [], a.skillsRemove || [],
      [].concat.apply([], (a.bonus || []).map(function (b) { return b.skills; })))
      .forEach(function (n) { if (!D.SKILLS.some(function (s) { return s.name === n; })) skills.push(a.name + ': ' + n); });
  });
  eq('every feat an archetype names exists', feats, []);
  eq('every skill an archetype names exists', skills, []);

  /* Fighter */
  let ch = arch('Fighter', 7, ['Two-Handed Fighter'], { armor: 'Full plate', choices: { 'Fighter|weaponTraining|5|0': 'Blades, Heavy' } });
  let d = E.derive(ch);
  eq('two-handed: bravery and armor training gone', names(ch, 'Fighter').filter(function (n) { return /^(Bravery|Armor Training)/.test(n); }), []);
  eq('two-handed: no fear bonus', d.defense.saves.filter(function (x) { return /fear/.test(x); }), []);
  eq('two-handed: full plate slows', d.speed, 20);
  eq('two-handed: full plate ACP', d.acp, -6);
  eq('two-handed: training on a greatsword', weapon(ch, 'Greatsword').damageBonus - Math.floor(d.mods.str * 1.5), 1);
  eq('two-handed: none on a longsword', weapon(ch, 'Longsword').damageBonus - d.mods.str, 0);

  ch = arch('Fighter', 7, ['Archer'], { armor: 'Breastplate', choices: { 'Fighter|weaponTraining|5|0': 'Bows' } });
  d = E.derive(ch);
  eq('archer: no weapon training choice', slotLists(ch), []);
  eq('archer: +1 with a bow', weapon(ch, 'Longbow').attack - d.ranged, 1);
  eq('archer: nothing on a sword', weapon(ch, 'Longsword').attack - d.melee, 0);
  eq('archer: Perception +2 at 6th or later', skill(d, 'Perception').classBonus, 2);
  eq('archer: medium armor slows without armor training', d.speed, 20);

  ch = arch('Fighter', 7, ['Weapon Master']);
  has('weapon master: unmade pick is mentioned', E.derive(ch).warnings, 'chosen weapon');
  ch.archetypePicks = { 'Weapon Master': 'Longsword' };
  d = E.derive(ch);
  eq('weapon master 7: +2 with the chosen weapon', weapon(ch, 'Longsword').attack - d.melee, 2);
  eq('weapon master: nothing with another', weapon(ch, 'Greatsword').attack - d.melee, 0);

  eq('free hand 3: +1 dodge', E.derive(arch('Fighter', 3, ['Free Hand Fighter'])).ac.dodge, 1);
  eq('free hand 6: +2 dodge', E.derive(arch('Fighter', 6, ['Free Hand Fighter'])).ac.dodge, 2);
  eq('free hand: none in medium armor', E.derive(arch('Fighter', 6, ['Free Hand Fighter'], { armor: 'Breastplate' })).ac.dodge, 0);

  /* Barbarian */
  d = E.derive(arch('Barbarian', 7, ['Savage Barbarian']));
  eq('savage 7: dodge, natural, DR', [d.ac.dodge, d.ac.natural, d.defense.dr], [1, 1, 0]);
  eq('savage: fear save line, no trap sense', d.defense.saves, ['+1 on saves against fear']);
  d = E.derive(arch('Barbarian', 7, ['Savage Barbarian'], { armor: 'Leather' }));
  eq('savage in armor: neither bonus', [d.ac.dodge, d.ac.natural], [0, 0]);
  d = E.derive(arch('Barbarian', 6, ['Invulnerable Rager']));
  eq('invulnerable 6: DR, uncanny dodge, trap sense', [d.defense.dr, d.uncanny, d.defense.ac], [3, false, []]);
  ch = arch('Barbarian', 6, ['Invulnerable Rager']);
  eq('invulnerable: improved uncanny dodge gone', names(ch, 'Barbarian').filter(function (n) { return /Uncanny/.test(n); }), []);
  eq('breaker: no fast movement', E.derive(arch('Barbarian', 1, ['Breaker'])).speed, 30);
  eq('drunken brute keeps trap sense', E.derive(arch('Barbarian', 6, ['Drunken Brute'])).defense.ac, ['+2 dodge AC against traps']);
  eq('superstitious 6: +2 initiative', E.derive(arch('Barbarian', 6, ['Superstitious'])).init, 4);
  eq('mounted fury 5: a mount at level 1', E.companionSources(arch('Barbarian', 5, ['Mounted Fury']))
    .map(function (x) { return [x.cls, x.level]; }), [['Barbarian', 1]]);
  eq('mounted fury 4: no mount yet', E.companionSources(arch('Barbarian', 4, ['Mounted Fury'])), []);

  /* Druid */
  d = E.derive(arch('Druid', 2, ['Cave Druid']));
  eq('cave: dungeoneering in, geography out',
    [skill(d, 'Knowledge (dungeoneering)').isClass, skill(d, 'Knowledge (geography)').isClass], [true, false]);
  eq('cave: its own +2, not Nature Sense',
    [skill(d, 'Survival').classBonus, skill(d, 'Knowledge (nature)').classBonus], [2, 0]);
  eq('aquatic 5: no wild shape yet', E.formsAt(arch('Druid', 5, ['Aquatic Druid'])).length, 0);
  d = E.derive(arch('Druid', 6, ['Aquatic Druid']));
  eq('aquatic 6: shapes as a 4th-level druid', d.uses.wildShape, { perDay: 1, hours: 4 });
  ch = arch('Druid', 4, ['Urban Druid'], { choices: { 'Druid|natureBond|1|0': 'Animal companion' } });
  d = E.derive(ch);
  eq('urban: no companion', [E.companionSources(ch), d.companion], [[], null]);
  has('urban: companion bond is warned about', d.warnings, 'cannot take an animal companion');
  eq('urban: Diplomacy class skill with +2', [skill(d, 'Diplomacy').isClass, skill(d, 'Diplomacy').classBonus], [true, 2]);
  eq('blight: no wild empathy', E.derive(arch('Druid', 3, ['Blight Druid'])).uses.wildEmpathy, []);

  /* Monk */
  ch = arch('Monk', 6, ['Zen Archer']);
  d = E.derive(ch);
  const bow = weapon(ch, 'Longbow');
  eq('zen: WIS to hit with a bow', bow.attack - d.babBase, 4);
  eq('zen: longbow proficient', bow.proficient, true);
  eq('zen: flurry with a bow', bow.flurry && bow.flurry.seq.length, 3);
  eq('zen: no flurry unarmed', d.unarmed.flurry, null);
  eq('zen: no Stunning Fist', [d.uses.stunningFist === undefined, E.hasFeat(ch, 'Stunning Fist'), E.hasFeat(ch, 'Perfect Strike'), E.hasFeat(ch, 'Point-Blank Master')], [true, false, true, true]);
  eq('zen: no maneuver training', d.maneuverTraining, 0);
  eq('zen: two extra feat slots', E.featsEarned(ch) - E.featsEarned(arch('Monk', 6, [])), 2);
  ch.feats = [{ name: 'Point-Blank Shot' }, { name: 'Manyshot' }];
  eq('zen: its own bonus feat list', Object.keys(E.monkBonusFeats(ch, E.derive(ch))).length, 2);
  ch = arch('Monk', 4, ['Monk of the Empty Hand']);
  eq('empty hand: kama is not proficient', weapon(ch, 'Kama').proficient, false);
  eq('empty hand: flurry unarmed only', [weapon(ch, 'Quarterstaff').flurry, !!E.derive(ch).unarmed.flurry], [null, true]);
  eq('ki mystic 3: WIS points', (E.derive(arch('Monk', 3, ['Ki Mystic'])).uses.ki || {}).points, 4);
  eq('ki mystic 4: half level + WIS + 2', E.derive(arch('Monk', 4, ['Ki Mystic'])).uses.ki.points, 8);
  eq('ki mystic: no Still Mind', E.derive(arch('Monk', 4, ['Ki Mystic'])).defense.saves, []);
  d = E.derive(arch('Monk', 2, ['Monk of the Sacred Mountain']));
  eq('sacred mountain: Toughness and natural armor', [d.hp.toughness, d.ac.natural], [3, 1]);

  /* Paladin and Ranger */
  eq('holy light: no spells', E.derive(arch('Paladin', 4, ['Warrior of the Holy Light'])).casting, []);
  ch = arch('Paladin', 6, ['Divine Defender']);
  eq('divine defender: no mercy, no mount', [slotLists(ch), E.companionSources(ch)], [[], []]);
  ch = arch('Ranger', 5, ['Guide']);
  eq('guide: no favored enemy, no companion', [slotLists(ch).indexOf('favoredEnemy'), E.companionSources(ch)], [-1, []]);
  eq('skirmisher: no spells', E.derive(arch('Ranger', 5, ['Skirmisher'])).casting, []);
  ch = arch('Ranger', 6, ['Beast Master']);
  d = E.derive(ch);
  eq('beast master: one feat fewer at 6th', E.featsEarned(arch('Ranger', 6, [])) - E.featsEarned(ch), 1);
  eq('beast master: class skill list replaced',
    [skill(d, 'Acrobatics').isClass, skill(d, 'Knowledge (dungeoneering)').isClass], [true, false]);
  eq('urban ranger: no terrain, no Endurance', [slotLists(arch('Ranger', 3, ['Urban Ranger'])).indexOf('favoredTerrain'),
    E.grantedBy(arch('Ranger', 3, []), 'Endurance'), E.grantedBy(arch('Ranger', 3, ['Urban Ranger']), 'Endurance')],
  [-1, 'Ranger', '']);

  /* Rogue */
  d = E.derive(arch('Rogue', 6, ['Acrobat'], { armor: 'Studded leather' }));
  eq('acrobat: no check penalty on Climb in light armor', [d.acp, skill(d, 'Climb').acp, skill(d, 'Disable Device').acp], [-1, 0, -1]);
  eq('acrobat: trap sense gone', d.defense.ac, []);
  eq('acrobat unarmored: +2 Acrobatics', skill(E.derive(arch('Rogue', 1, ['Acrobat'])), 'Acrobatics').classBonus, 2);
  ch = arch('Rogue', 3, ['Swashbuckler']);
  eq('swashbuckler: falchion not yet proficient', weapon(ch, 'Falchion').proficient, false);
  ch.archetypePicks = { Swashbuckler: 'Falchion' };
  eq('swashbuckler: the chosen weapon is', weapon(ch, 'Falchion').proficient, true);
  eq('rake 3: +1 Bluff', skill(E.derive(arch('Rogue', 3, ['Rake'])), 'Bluff').classBonus, 1);
  eq('burglar: no uncanny dodge', E.derive(arch('Rogue', 4, ['Burglar'])).uncanny, false);

  /* Bard */
  eq('court bard 4: half level to Diplomacy', skill(E.derive(arch('Bard', 4, ['Court Bard'])), 'Diplomacy').classBonus, 2);
  eq('sandman 6: trap sense +2', E.derive(arch('Bard', 6, ['Sandman'])).defense.ac, ['+2 dodge AC against traps']);
  eq('arcane duelist: Arcane Strike free', E.hasFeat(arch('Bard', 1, ['Arcane Duelist']), 'Arcane Strike'), true);

  /* choosing more than one */
  const by = function (n) { return D.ARCHETYPES.filter(function (a) { return a.name === n; })[0]; };
  const clash = function (a, b) { return E.archetypeConflict ? E.archetypeConflict(by(a), by(b)) : null; };
  eq('archer and two-weapon warrior conflict', clash('Archer', 'Two-Weapon Warrior'), true);
  eq('two shamans conflict', clash('Bear Shaman', 'Wolf Shaman'), true);
  eq('breaker and savage barbarian conflict (trap sense)', clash('Breaker', 'Savage Barbarian'), true);
  eq('breaker and superstitious conflict', clash('Breaker', 'Superstitious'), true);
  eq('drunken brute and superstitious do not', clash('Drunken Brute', 'Superstitious'), false);
  has('a conflicting pair is warned about', E.derive(arch('Fighter', 3, ['Archer', 'Two-Weapon Warrior'])).warnings, 'cannot both be taken');
  eq('two that fit together both apply', E.derive(arch('Barbarian', 6, ['Drunken Brute', 'Superstitious'])).speed, 30);

  /* storage */
  eq('a new character has no archetypes', E.blankCharacter().archetypes, {});
  eq('a chosen archetype counts as build work', E.hasBuildWork(arch('Fighter', 1, ['Archer'])), true);
  const other = mk({ name: 'x', levels: [{ cls: 'Rogue', n: 3 }] });
  other.archetypes = { Fighter: ['Archer'] };
  eq('an archetype of a class not held does nothing', skill(E.derive(other), 'Perception').classBonus, 0);
})();

/* Luck: the group's own 3d6 stat, typed in by the player. */
(function () {
  const lucky = function (n) { const c = E.blankCharacter(); c.luck = n; return c; };
  const warned = function (n) {
    return E.derive(lucky(n)).warnings.some(function (w) { return JSON.stringify(w).indexOf('Luck is rolled') >= 0; });
  };
  eq('a new character has a luck box, empty', E.blankCharacter().luck, null);
  eq('typed luck is work a re-import would lose', E.hasBuildWork(lucky(11)), true);
  eq('typed luck makes a character not pristine', E.isPristine(lucky(11)), false);
  eq('luck 3 is fine', warned(3), false);
  eq('luck 18 is fine', warned(18), false);
  eq('luck 2 is warned about', warned(2), true);
  eq('luck 19 is warned about', warned(19), true);
  eq('no luck yet is not warned about', warned(null), false);
})();

/* Feat prerequisites: the chain, and the prose ones the sheet can settle (2026-12-28). */
(function () {
  const who = function (cls, n) { return mk({ name: 'x', levels: [{ cls: cls, n: n }] }); };
  const open = function (name, ch) {
    return E.featPrereqProblems(ch, E.derive(ch), { name: name, choice: '' })
      .filter(function (p) { return p.indexOf('check by hand') < 0; }).length === 0;
  };
  eq('a halfling feat is closed to humans', open('Well-Prepared', who('Fighter', 1)), false);
  eq('so is a Small-size one', open('Taunt', who('Bard', 1)), false);
  eq('no eidolon, no eidolon feat', open("Summoner\u2019s Call", who('Fighter', 1)) && open("Summoner's Call", who('Fighter', 1)), false);
  eq('a Cleric can take a channel energy feat', open('Extra Channel', who('Cleric', 1)), true);
  eq('a Fighter cannot', open('Extra Channel', who('Fighter', 1)), false);
  eq('Point Blank Shot is a real link', (D.FEAT_BY_NAME['Parting Shot'].pre.feats || []).indexOf('Point-Blank Shot') >= 0, true);

  const ch = who('Fighter', 1); ch.feats = [{ name: 'Dodge', choice: '' }];
  const tree = E.featTree ? E.featTree(ch, E.derive(ch), 'Whirlwind Attack') : { feats: [], lines: [] };
  const kid = function (n, t) { return (t || tree).feats.filter(function (f) { return f.name === n; })[0] || { feats: [] }; };
  eq('the chain lists the feats needed', tree.feats.map(function (f) { return f.name; }),
    D.FEAT_BY_NAME['Whirlwind Attack'].pre.feats);
  eq('one already held is marked', kid('Dodge').have, true);
  eq('one not held is marked', kid('Mobility').have, false);
  eq('the chain goes deeper', kid('Dodge', kid('Mobility')).have, true);
  eq('with each step\u2019s other needs', tree.lines.some(function (l) { return l.text === 'base attack bonus +4' && l.state === 'unmet'; }), true);
})();

/* ============================================================ FEAT FILTER
   A prerequisite the sheet can settle must not sit under "check by hand", which the picker shows. */
(function () {
  const who = function (cls, over, names) {
    const ch = mk(Object.assign({ name: 'F', levels: [{ cls: cls, n: 7 }] }, over || {}));
    if (names) { ch.archetypes = {}; ch.archetypes[cls] = names; }
    return ch;
  };
  const state = function (ch, feat) {
    const p = E.featPrereqProblems(ch, E.derive(ch), { name: feat, choice: '' });
    if (!p.length) return 'met';
    return p.every(function (x) { return x.indexOf('check by hand') === 0; }) ? 'hand' : 'unmet';
  };
  const fighter = who('Fighter');
  eq('a fighter: what was getting through is unmet', ['Deepsight', 'Evolved Familiar', 'Improved Familiar',
    'Extra Arcana', 'Cooperative Crafting', 'Expanded Arcana', 'Pass For Human', 'Fast Drinker']
    .filter(function (f) { return state(fighter, f) !== 'unmet'; }), []);
  eq('humans meet the human feats', [state(fighter, 'Eclectic'), state(fighter, 'Racial Heritage')], ['met', 'met']);
  eq('a witch has a familiar', [state(who('Witch'), 'Evolved Familiar'), state(who('Witch'), 'Improved Familiar')],
    ['met', 'hand']);
  eq('a wizard who bonded an object has none',
    state(who('Wizard', { choices: { 'Wizard|arcaneBond|1|0': 'Bonded object' } }), 'Evolved Familiar'), 'unmet');
  eq('a wizard yet to choose is left to judge', state(who('Wizard'), 'Evolved Familiar'), 'hand');
  eq('a sorcerer can take Expanded Arcana', state(who('Sorcerer'), 'Expanded Arcana'), 'met');
  eq('a drunken master meets Fast Drinker\'s feature', state(Object.assign(who('Monk', {}, ['Drunken Master']), { arduin: null }), 'Fast Drinker') !== 'hand'
    && E.featPrereqProblems(who('Monk', {}, ['Drunken Master']), E.derive(who('Monk', {}, ['Drunken Master'])),
      { name: 'Fast Drinker', choice: '' }).join().indexOf('drunken ki'), -1);
  eq('a rogue never reaches +5d6 here', state(who('Rogue'), 'Dastardly Finish'), 'unmet');
  eq('cooperative crafting with rank and feat',
    [state(who('Wizard', { skills: { Craft: { ranks: 1 } }, feats: [{ name: 'Craft Wand', choice: '' }] }), 'Cooperative Crafting'),
     state(who('Wizard', { skills: { Craft: { ranks: 1 } } }), 'Cooperative Crafting')], ['met', 'unmet']);
  /* an archetype that removes a feature takes the feat with it */
  eq('a feature an archetype removes no longer meets a prerequisite: an urban druid has no wild shape',
    [state(who('Druid', {}, ['Urban Druid']), 'Aspect of the Beast'), state(who('Druid'), 'Aspect of the Beast')],
    ['unmet', 'hand']);
})();

/* ============================================================ REPORT */
console.log('\nPathfinder 1E Character Builder — engine tests' + (MUT ? '  [MUTATION: ' + MUT + ']' : ''));
console.log('  pass ' + pass + '   fail ' + fail);
if (failures.length) {
  console.log('\nFailures:');
  failures.forEach(function (f, i) { console.log('  ' + (i + 1) + '. ' + f); });
}
process.exit(fail ? 1 : 0);
