/* Pathfinder 1E Character Builder — class table tests.

   These pin the DATA, not the engine. The engine suites check that a formula turns a table
   into slots correctly; nothing checked that the table itself was right, which is how 29 wrong
   cells sat in js/data/classes.js across 564 passing assertions until 2026-09-09.

   Every expected value below was scraped from d20pfsrd.com AND aonprd.com (Archives of Nethys)
   on 2026-09-09 and is included ONLY where the two sources agreed cell-for-cell. Levels 1-7,
   the Riddle of Steel ceiling. Do not "fix" a failure here by editing this file — check the
   book first; a mismatch means the data changed, and this file is the record of what the
   sources said.

   Run:  node class_table_tests.js
   Prove it can fail:  node class_table_tests.js --mutate=<spd|known|prof|skills|saves|feature>
*/
global.window = {};
['core', 'classes', 'equipment', 'feats', 'spells', 'magic_import'].forEach(function (f) { require('./js/data/' + f + '.js'); });
const D = global.window.PF.DATA;

const mutArg = process.argv.find(function (a) { return a.indexOf('--mutate=') === 0; });
const MUT = mutArg ? mutArg.split('=')[1] : null;
if (MUT === 'spd') { D.CLASS_BY_NAME['Summoner'].casting.spd[6][2] = 9; }
if (MUT === 'known') { D.CLASS_BY_NAME['Oracle'].casting.known[4][1] = 9; }
if (MUT === 'prof') { D.CLASS_BY_NAME['Witch'].prof.weapons = ['club', 'dagger']; }
if (MUT === 'skills') { D.CLASS_BY_NAME['Summoner'].classSkills = ['Craft', 'Fly']; }
if (MUT === 'saves') { D.CLASS_BY_NAME['Monk'].saves.ref = 'poor'; }
if (MUT === 'feature') { D.CLASS_BY_NAME['Fighter'].features[3].lvl = 4; }

let pass = 0; const fails = [];
function eq(label, actual, expected) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a === e) { pass++; } else { fails.push({ label: label, expected: e, actual: a }); }
}

/* ---------------------------------------------------------------- the verified tables */
const BOOK = {
  'Bard': {
    spd: { 1: { 1: 1 }, 2: { 1: 2 }, 3: { 1: 3 }, 4: { 1: 3, 2: 1 }, 5: { 1: 4, 2: 2 }, 6: { 1: 4, 2: 3 }, 7: { 1: 4, 2: 3, 3: 1 } },
    known: { 1: { 0: 4, 1: 2 }, 2: { 0: 5, 1: 3 }, 3: { 0: 6, 1: 4 }, 4: { 0: 6, 1: 4, 2: 2 }, 5: { 0: 6, 1: 4, 2: 3 }, 6: { 0: 6, 1: 4, 2: 4 }, 7: { 0: 6, 1: 5, 2: 4, 3: 2 } },
  },
  'Cleric': {
    spd: { 1: { 0: 3, 1: 1 }, 2: { 0: 4, 1: 2 }, 3: { 0: 4, 1: 2, 2: 1 }, 4: { 0: 4, 1: 3, 2: 2 }, 5: { 0: 4, 1: 3, 2: 2, 3: 1 }, 6: { 0: 4, 1: 3, 2: 3, 3: 2 }, 7: { 0: 4, 1: 4, 2: 3, 3: 2, 4: 1 } },
  },
  'Druid': {
    spd: { 1: { 0: 3, 1: 1 }, 2: { 0: 4, 1: 2 }, 3: { 0: 4, 1: 2, 2: 1 }, 4: { 0: 4, 1: 3, 2: 2 }, 5: { 0: 4, 1: 3, 2: 2, 3: 1 }, 6: { 0: 4, 1: 3, 2: 3, 3: 2 }, 7: { 0: 4, 1: 4, 2: 3, 3: 2, 4: 1 } },
  },
  'Paladin': {
    spd: { 1: {}, 2: {}, 3: {}, 4: { 1: 0 }, 5: { 1: 1 }, 6: { 1: 1 }, 7: { 1: 1, 2: 0 } },
  },
  'Ranger': {
    spd: { 1: {}, 2: {}, 3: {}, 4: { 1: 0 }, 5: { 1: 1 }, 6: { 1: 1 }, 7: { 1: 1, 2: 0 } },
  },
  'Sorcerer': {
    spd: { 1: { 1: 3 }, 2: { 1: 4 }, 3: { 1: 5 }, 4: { 1: 6, 2: 3 }, 5: { 1: 6, 2: 4 }, 6: { 1: 6, 2: 5, 3: 3 }, 7: { 1: 6, 2: 6, 3: 4 } },
    known: { 1: { 0: 4, 1: 2 }, 2: { 0: 5, 1: 2 }, 3: { 0: 5, 1: 3 }, 4: { 0: 6, 1: 3, 2: 1 }, 5: { 0: 6, 1: 4, 2: 2 }, 6: { 0: 7, 1: 4, 2: 2, 3: 1 }, 7: { 0: 7, 1: 5, 2: 3, 3: 2 } },
  },
  'Wizard': {
    spd: { 1: { 0: 3, 1: 1 }, 2: { 0: 4, 1: 2 }, 3: { 0: 4, 1: 2, 2: 1 }, 4: { 0: 4, 1: 3, 2: 2 }, 5: { 0: 4, 1: 3, 2: 2, 3: 1 }, 6: { 0: 4, 1: 3, 2: 3, 3: 2 }, 7: { 0: 4, 1: 4, 2: 3, 3: 2, 4: 1 } },
  },
  'Alchemist': {
    spd: { 1: { 1: 1 }, 2: { 1: 2 }, 3: { 1: 3 }, 4: { 1: 3, 2: 1 }, 5: { 1: 4, 2: 2 }, 6: { 1: 4, 2: 3 }, 7: { 1: 4, 2: 3, 3: 1 } },
  },
  'Inquisitor': {
    spd: { 1: { 1: 1 }, 2: { 1: 2 }, 3: { 1: 3 }, 4: { 1: 3, 2: 1 }, 5: { 1: 4, 2: 2 }, 6: { 1: 4, 2: 3 }, 7: { 1: 4, 2: 3, 3: 1 } },
    known: { 1: { 0: 4, 1: 2 }, 2: { 0: 5, 1: 3 }, 3: { 0: 6, 1: 4 }, 4: { 0: 6, 1: 4, 2: 2 }, 5: { 0: 6, 1: 4, 2: 3 }, 6: { 0: 6, 1: 4, 2: 4 }, 7: { 0: 6, 1: 5, 2: 4, 3: 2 } },
  },
  'Oracle': {
    spd: { 1: { 1: 3 }, 2: { 1: 4 }, 3: { 1: 5 }, 4: { 1: 6, 2: 3 }, 5: { 1: 6, 2: 4 }, 6: { 1: 6, 2: 5, 3: 3 }, 7: { 1: 6, 2: 6, 3: 4 } },
    known: { 1: { 0: 4, 1: 2 }, 2: { 0: 5, 1: 2 }, 3: { 0: 5, 1: 3 }, 4: { 0: 6, 1: 3, 2: 1 }, 5: { 0: 6, 1: 4, 2: 2 }, 6: { 0: 7, 1: 4, 2: 2, 3: 1 }, 7: { 0: 7, 1: 5, 2: 3, 3: 2 } },
  },
  'Summoner': {
    spd: { 1: { 1: 1 }, 2: { 1: 2 }, 3: { 1: 3 }, 4: { 1: 3, 2: 1 }, 5: { 1: 4, 2: 2 }, 6: { 1: 4, 2: 3 }, 7: { 1: 4, 2: 3, 3: 1 } },
    known: { 1: { 0: 4, 1: 2 }, 2: { 0: 5, 1: 3 }, 3: { 0: 6, 1: 4 }, 4: { 0: 6, 1: 4, 2: 2 }, 5: { 0: 6, 1: 4, 2: 3 }, 6: { 0: 6, 1: 4, 2: 4 }, 7: { 0: 6, 1: 5, 2: 4, 3: 2 } },
  },
  'Witch': {
    spd: { 1: { 0: 3, 1: 1 }, 2: { 0: 4, 1: 2 }, 3: { 0: 4, 1: 2, 2: 1 }, 4: { 0: 4, 1: 3, 2: 2 }, 5: { 0: 4, 1: 3, 2: 2, 3: 1 }, 6: { 0: 4, 1: 3, 2: 3, 3: 2 }, 7: { 0: 4, 1: 4, 2: 3, 3: 2, 4: 1 } },
  },};

Object.keys(BOOK).forEach(function (name) {
  const c = D.CLASS_BY_NAME[name];
  if (!c) { fails.push({ label: name + ' exists', expected: 'a class', actual: 'undefined' }); return; }
  const cast = c.casting || {};
  ['spd', 'known'].forEach(function (kind) {
    if (!BOOK[name][kind]) return;
    Object.keys(BOOK[name][kind]).forEach(function (lv) {
      eq(name + ' ' + kind + ' level ' + lv, (cast[kind] || {})[lv] || {}, BOOK[name][kind][lv]);
    });
  });
});

/* ------------------------------------------------- proficiencies and skills that were wrong */
eq('Witch is proficient with all simple weapons',
   D.CLASS_BY_NAME['Witch'].prof.weapons, ['simple']);
eq('Witch wears no armour and carries no shield',
   D.CLASS_BY_NAME['Witch'].prof.armor, []);
eq('Inquisitor carries the four APG bows/crossbows',
   ['hand crossbow', 'longbow', 'repeating crossbow', 'shortbow'].filter(function (w) {
     return D.CLASS_BY_NAME['Inquisitor'].prof.weapons.indexOf(w) >= 0;
   }).length, 4);
eq('Summoner has Knowledge (all) — ten of them',
   D.CLASS_BY_NAME['Summoner'].classSkills.filter(function (s) {
     return s.indexOf('Knowledge') === 0;
   }).length, 10);

/* --------------------------------------------------- nothing is still awaiting a spot-check */
eq('no class table is still flagged verify:true',
   D.CLASSES.filter(function (c) { return c.verify; }).map(function (c) { return c.name; }), []);

/* ------------------------------------------------- Barbarian, Fighter and Monk, levels 1-7
   Checked against aonprd.com AND d20pfsrd.com on 2027-01-01 (Core Rulebook pages). The two
   agreed on everything pinned here but one list: d20pfsrd adds brass knuckles, cestus and
   temple sword to the monk's weapons. The Core list is kept. */
const MARTIAL = {
  'Barbarian': {
    hd: 12, ranks: 4, bab: 'full', saves: { fort: 'good', ref: 'poor', will: 'poor' },
    skills: ['Acrobatics', 'Climb', 'Craft', 'Handle Animal', 'Intimidate', 'Knowledge (nature)',
      'Perception', 'Ride', 'Survival', 'Swim'],
    armor: ['light', 'medium', 'shields (excl. tower)'], weapons: ['simple', 'martial'],
    features: ['1 Fast Movement', '1 Rage', '2 Rage Power', '2 Uncanny Dodge', '3 Trap Sense +1', '4 Rage Power',
      '5 Improved Uncanny Dodge', '6 Rage Power', '6 Trap Sense +2', '7 Damage Reduction 1/\u2014'],
  },
  'Fighter': {
    hd: 10, ranks: 2, bab: 'full', saves: { fort: 'good', ref: 'poor', will: 'poor' },
    skills: ['Climb', 'Craft', 'Handle Animal', 'Intimidate', 'Knowledge (dungeoneering)',
      'Knowledge (engineering)', 'Profession', 'Ride', 'Survival', 'Swim'],
    armor: ['all', 'shields (incl. tower)'], weapons: ['simple', 'martial'],
    features: ['1 Bonus Feat', '2 Bonus Feat', '2 Bravery +1', '3 Armor Training 1', '4 Bonus Feat',
      '5 Weapon Training 1', '6 Bonus Feat', '6 Bravery +2', '7 Armor Training 2'],
  },
  'Monk': {
    hd: 8, ranks: 4, bab: 'threeq', saves: { fort: 'good', ref: 'good', will: 'good' },
    skills: ['Acrobatics', 'Climb', 'Craft', 'Escape Artist', 'Intimidate', 'Knowledge (history)',
      'Knowledge (religion)', 'Perception', 'Perform', 'Profession', 'Ride', 'Sense Motive', 'Stealth', 'Swim'],
    armor: [], weapons: ['club', 'crossbow (light/heavy)', 'dagger', 'handaxe', 'javelin', 'kama', 'nunchaku',
      'quarterstaff', 'sai', 'shortspear', 'short sword', 'shuriken', 'siangham', 'sling', 'spear'],
    features: ['1 AC Bonus', '1 Bonus Feat', '1 Flurry of Blows', '1 Stunning Fist', '1 Unarmed Strike',
      '2 Bonus Feat', '2 Evasion', '3 Fast Movement +10', '3 Maneuver Training', '3 Still Mind', '4 Ki Pool',
      '4 Slow Fall 20 ft.', '5 High Jump', '5 Purity of Body', '6 Bonus Feat', '6 Fast Movement +20',
      '6 Slow Fall 30 ft.', '7 Wholeness of Body', '7 Ki Strike'],
  },
};

Object.keys(MARTIAL).forEach(function (name) {
  const b = MARTIAL[name], c = D.CLASS_BY_NAME[name];
  eq(name + ' hit die and skill ranks', [c.hd, c.skillRanks], [b.hd, b.ranks]);
  eq(name + ' BAB', c.bab, b.bab);
  eq(name + ' saves', [c.saves.fort, c.saves.ref, c.saves.will], [b.saves.fort, b.saves.ref, b.saves.will]);
  eq(name + ' class skills', c.classSkills, b.skills);
  eq(name + ' armor', c.prof.armor, b.armor);
  eq(name + ' weapons', c.prof.weapons, b.weapons);
  eq(name + ' features by level', c.features.map(function (f) { return f.lvl + ' ' + f.name; }), b.features);
});

eq('Fighter armor training says which armor no longer slows',
  D.CLASS_BY_NAME['Fighter'].features.filter(function (f) { return /^Armor Training/.test(f.name); })
    .map(function (f) { return (/Normal speed in (medium|heavy) armor/.exec(f.text) || [])[1]; }),
  ['medium', 'heavy']);

const monk = D.CLASS_BY_NAME['Monk'].monk;
eq('Monk unarmed damage', monk.unarmed, { 1: '1d6', 4: '1d8' });
eq('Monk AC bonus', monk.acBonus, { 1: 0, 4: 1 });
eq('Monk fast movement', monk.fastMove, { 1: 0, 3: 10, 6: 20 });
eq('Monk bonus feats', monk.bonusFeats,
  ['Catch Off-Guard', 'Combat Reflexes', 'Deflect Arrows', 'Dodge', 'Improved Grapple', 'Scorpion Style', 'Throw Anything']);
eq('Monk bonus feats added at 6th', monk.bonusFeats6,
  ['Gorgon\u2019s Fist', 'Improved Bull Rush', 'Improved Disarm', 'Improved Feint', 'Improved Trip', 'Mobility']);

/* ------------------------------------------------- the other two non-casting classes
   Rogue and Cavalier were checked against aonprd.com on 2026-12-23 (one source). One cell was
   wrong: Cavalier had Knowledge (nobility) as a class skill, which the base APG cavalier does
   not. */
eq('Cavalier class skills', D.CLASS_BY_NAME['Cavalier'].classSkills,
  ['Bluff', 'Climb', 'Craft', 'Diplomacy', 'Handle Animal', 'Intimidate', 'Profession', 'Ride', 'Sense Motive', 'Swim']);
[['Rogue', 8, 8], ['Cavalier', 10, 4]].forEach(function (r) {
  eq(r[0] + ' hit die and skill ranks', [D.CLASS_BY_NAME[r[0]].hd, D.CLASS_BY_NAME[r[0]].skillRanks], [r[1], r[2]]);
});

console.log('\nPathfinder 1E Character Builder — class table tests');
console.log('  pass ' + pass + '   fail ' + fails.length);
if (fails.length) {
  console.log('\nFailures:');
  fails.forEach(function (f, i) {
    console.log('  ' + (i + 1) + '. ' + f.label + '\n     expected ' + f.expected + '\n     actual   ' + f.actual);
  });
  process.exit(1);
}
