/* Pathfinder 1E Character Builder — rage powers that change a number, alchemist bombs and Craft
   (alchemy), Raging Climber and Swimmer, Feral mutagen.  Run:  node barb_alch_tests.js
   Numbers are worked by hand from the class text (checked on aonprd.com), not read back from the
   engine. --mutate=noswift|noresist|nobombs|nocraft|noclimb|noferal each break one rule and must fail. */
'use strict';
global.window = {};
['core', 'classes', 'choices', 'equipment', 'feats', 'feats_extra', 'spells', 'spells_extra', 'magic_import', 'traits', 'companions', 'archetypes'].forEach(function (f) { require('./js/data/' + f + '.js'); });
require('./js/engine.js');
require('./js/sheet.js');
require('./js/storage.js');
const PF = global.window.PF, E = PF.ENGINE, SH = PF.SHEET;
const MUT = (process.argv.find(function (a) { return a.indexOf('--mutate=') === 0; }) || '').split('=')[1];
if (MUT === 'noswift') E.swiftFoot = function () { return 0; };
if (MUT === 'noresist') E.rageResistances = function () { return []; };
if (MUT === 'nobombs') E.bombLine = function () { return ''; };
if (MUT === 'noclimb') { const o = E.skillTable; E.skillTable = function (ch, d) {
  return o(Object.assign({}, ch, { choices: {} }), d); }; }
if (MUT === 'noferal') E.feralAttacks = function () { return []; };
if (MUT === 'nocraft') { const o = E.skillTable; E.skillTable = function (ch, d) { return o(ch, d).map(function (s) { s.note = ''; return s; }); }; }

let pass = 0; const fails = [];
const eq = function (label, a, b) {
  if (JSON.stringify(a) === JSON.stringify(b)) pass++;
  else fails.push(label + ': expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a));
};
const part = function (label, fn) { try { fn(); } catch (err) { fails.push(label + ': ' + err.message); } };

/* Scores are exactly what is typed: the blank character's house bonus is cleared. */
const who = function (cls, n, scores, more) {
  const ch = E.blankCharacter();
  Object.assign(ch, { name: 'U', levels: [{ cls: cls, n: n }] }, more || {});
  ch.abilities.house = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  Object.assign(ch.abilities.base, scores || {});
  E.syncTrack(ch);
  return ch;
};
const der = function (ch) { return E.derive(ch); };
const page = function (ch) { return SH.html(ch, E.derive(ch)); };
const warned = function (ch, re) { return der(ch).warnings.some(function (w) { return re.test(w.msg); }); };
const rp = function (level) { return 'Barbarian|ragePower|' + level + '|0'; };

/* --------------------------------------------------------------- Swift Foot */
const runner = function (n, more) {
  const picks = {}; [2, 4, 6].slice(0, n).forEach(function (l) { picks[rp(l)] = 'Swift Foot'; });
  return who('Barbarian', 6, {}, Object.assign({ choices: picks }, more || {}));
};
part('swift foot', function () {
  eq('not raging: fast movement only', der(runner(1)).speed, 40);
  eq('raging adds 5', der(runner(1, { active: { rage: true } })).speed, 45);
  eq('three times adds 15', der(runner(3, { active: { rage: true } })).speed, 55);
  eq('running is four times that', der(runner(3, { active: { rage: true } })).speedRun, 220);
  eq('the sheet says what rage adds', page(runner(2)).indexOf('Swift Foot +10 ft. while raging') >= 0, true);
  eq('nothing to say without it', page(runner(0)).indexOf('Swift Foot') < 0, true);
  const boots = { active: { rage: true }, magic: [{ name: 'Boots of Striding and Springing' }] };
  eq('an item\'s enhancement bonus does not add to it', der(runner(3, boots)).speed, der(runner(1, boots)).speed + 5);
});

/* --------------------------------------------------------------- Energy Resistance */
const guard = function (picks, details, more) {
  return who('Barbarian', 6, {}, Object.assign({ choices: picks, choiceDetails: details }, more || {}));
};
const two = function (a, b, more) {
  const picks = {}; picks[rp(2)] = 'Energy Resistance'; picks[rp(4)] = 'Energy Resistance';
  const det = {}; det[rp(2)] = a; det[rp(4)] = b;
  return guard(picks, det, more);
};
const resists = function (ch) { return der(ch).defense.saves.filter(function (s) { return /^resist /.test(s); }); };
part('energy resistance', function () {
  eq('half the barbarian level, each type', resists(two('Fire', 'Cold')), ['resist fire 3 while raging', 'resist cold 3 while raging']);
  eq('raging, it is simply there', resists(two('Fire', 'Cold', { active: { rage: true } })), ['resist fire 3', 'resist cold 3']);
  const one = {}; one[rp(2)] = 'Energy Resistance'; const d = {}; d[rp(2)] = 'Sonic';
  eq('at least 1', resists(who('Barbarian', 2, {}, { choices: one, choiceDetails: d })), ['resist sonic 1 while raging']);
  eq('the same type twice does not stack', resists(two('Fire', 'Fire')), ['resist fire 3 while raging']);
  eq('and says so', warned(two('Fire', 'Fire'), /does not stack/), true);
  eq('no type yet: nothing resisted', resists(guard(one, {})), []);
  eq('and it asks', warned(guard(one, {}), /choose the energy type/), true);
  eq('a type left on another power is ignored', resists(who('Barbarian', 6, {}, { choices: {}, choiceDetails: d })), []);
  eq('the sheet names the type with the pick', page(two('Fire', 'Cold')).indexOf('Rage power: Energy Resistance (Fire)') >= 0, true);
  eq('and the resistance', page(two('Fire', 'Cold')).indexOf('resist cold 3 while raging') >= 0, true);
  eq('only this power asks for a type', E.choiceSlots(runner(1)).some(function (s) { return s.detailOptions; }), false);
  const saved = two('Fire', 'Cold');
  PF.STORE.write(saved);
  eq('the types survive being saved and read back', resists(PF.STORE.load(saved.id)), ['resist fire 3 while raging', 'resist cold 3 while raging']);
});

/* --------------------------------------------------------------- bombs */
/* Alchemist 7, INT 16 (+3): 4 dice, splash 4 + 3 = 7, DC 10 + 3 + 3 = 16. */
const alch = function (found, n, more) {
  const picks = {}; found.forEach(function (f, i) { picks['Alchemist|discovery|' + [2, 4, 6][i] + '|0'] = f; });
  return who('Alchemist', n || 7, { int: 16 }, Object.assign({ choices: picks }, more || {}));
};
const lines = function (ch) { return der(ch).uses.bombs.kinds.map(function (k) { return E.bombLine(k); }); };
part('bomb discoveries', function () {
  eq('none without a discovery', lines(alch([])), []);
  eq('frost changes the energy', lines(alch(['Frost bomb'])),
    ['Frost bomb: 4d6 +3 cold · splash 7 · a direct hit is staggered on its next turn (Fortitude DC 16)']);
  eq('concussive changes the die', lines(alch(['Concussive bomb']))[0].indexOf('4d4 +3 sonic · splash 7') >= 0, true);
  eq('acid and shock', lines(alch(['Acid bomb', 'Shock bomb'])).map(function (l) { return l.split(' · ')[0]; }),
    ['Acid bomb: 4d6 +3 acid', 'Shock bomb: 4d6 +3 electricity']);
  eq('explosive widens the splash', /4d6 \+3 fire · splash 7 · splash radius 10 ft\./.test(lines(alch(['Explosive bomb']))[0]), true);
  eq('smoke and dispelling claim no damage', lines(alch(['Smoke bomb', 'Dispelling Bomb'])),
    ['Dispelling Bomb: no damage; a direct hit suffers a targeted dispel magic, caster level 7',
      'Smoke bomb: fog cloud, 10 ft. radius, 7 rounds']);
  eq('a discovery that is not a bomb adds no line', lines(alch(['Feral mutagen'])), []);
  eq('precise bombs leave squares out', der(alch(['Precise bombs'])).uses.bombs.precise, 3);
  const html = page(alch(['Frost bomb', 'Shock bomb']));
  eq('both print', html.indexOf('Frost bomb: 4d6 +3 cold') >= 0 && html.indexOf('Shock bomb: 4d6 +3 electricity') >= 0, true);
  eq('with the one-at-a-time rule', html.indexOf('A bomb takes only one of these changes.') >= 0, true);
});

/* --------------------------------------------------------------- Craft (alchemy) */
const craft = function (ch) { return der(ch).skills.filter(function (s) { return s.name === 'Craft'; })[0]; };
part('craft alchemy', function () {
  /* ranks 5 + INT 3 + class 3 = 11, and 7 more when making something */
  const a = alch([], 7, { skills: { Craft: { ranks: 5, misc: 0, spec: 'Alchemy' } } });
  eq('the total itself is unchanged', craft(a).total, 11);
  eq('the level is added when making alchemical items', craft(a).note, 'making alchemical items +18');
  eq('it prints', page(a).indexOf('making alchemical items +18') >= 0, true);
  eq('another craft\'s ranks are not counted', craft(alch([], 7, { skills: { Craft: { ranks: 5, spec: 'bows' } } })).note,
    'making alchemical items +10 (type alchemy here to count ranks)');
  eq('nothing for a barbarian', craft(who('Barbarian', 3)).note, '');
});

/* --------------------------------------------------------------- Raging Climber and Swimmer */
/* Barbarian 6, STR 14 (+2, +4 while raging: +2 becomes +4). Climb with 1 rank: 1 + 2 + 3 = 6;
   raging 1 + 4 + 3 + 6 = 14. Swim, no ranks: 2, raging 4 + 6 = 10. */
const skill = function (ch, name) { return der(ch).skills.filter(function (s) { return s.name === name; })[0]; };
const climber = function (names, more) {
  const picks = {}; names.forEach(function (v, i) { picks[rp([2, 4, 6][i])] = v; });
  return who('Barbarian', 6, { str: 14 }, Object.assign({ choices: picks, skills: { Climb: { ranks: 1 } } }, more || {}));
};
const raging = { active: { rage: true } };
part('raging climber and swimmer', function () {
  const both = ['Raging Climber', 'Raging Swimmer'];
  eq('not raging: nothing added', [skill(climber(both), 'Climb').total, skill(climber(both), 'Swim').total], [6, 2]);
  eq('raging adds the level', [skill(climber(both, raging), 'Climb').total, skill(climber(both, raging), 'Swim').total], [14, 10]);
  eq('each adds to its own skill', [skill(climber(['Raging Swimmer'], raging), 'Climb').total,
    skill(climber(['Raging Swimmer'], raging), 'Swim').total], [8, 10]);
  eq('the row says what rage adds', skill(climber(both), 'Climb').note, 'Raging Climber +6 while raging');
  eq('and when it is counted', skill(climber(both, raging), 'Swim').note, 'Raging Swimmer +6 counted');
  eq('nothing to say without it', skill(climber([]), 'Climb').note, '');
  eq('it prints', page(climber(both)).indexOf('Raging Swimmer +6 while raging') >= 0, true);
});

/* --------------------------------------------------------------- Feral mutagen */
/* Alchemist 7: base attack +5. STR 14, DEX 12. A Strength mutagen makes STR 18 (+4): two claws and
   a bite at +9, 1d6+4 and 1d8+4; beside a weapon all three are secondary, +4 and half STR, +2. */
const feral = function (on, more, found) {
  return alch(found || ['Feral mutagen'], 7, Object.assign({ active: { mutagen: on } }, more || {}));
};
const str14 = function (on, more, found) {
  const ch = feral(on, more, found); Object.assign(ch.abilities.base, { str: 14, dex: 12 }); return ch;
};
const attacks = function (ch) { return der(ch).natural.map(function (a) { return [a.count, a.name, a.attack, a.damage]; }); };
const focusFeat = function (choice) { return { feats: [{ name: 'Weapon Focus', choice: choice }] }; };
part('feral mutagen', function () {
  eq('none until a mutagen is taken', attacks(str14('')), []);
  eq('two claws and a bite', attacks(str14('str')), [[2, 'claw', 9, '1d6 +4'], [1, 'bite', 9, '1d8 +4']]);
  eq('any mutagen will do', attacks(str14('con')), [[2, 'claw', 7, '1d6 +2'], [1, 'bite', 7, '1d8 +2']]);
  eq('secondary beside a weapon', der(str14('str')).natural[0].note, 'with a weapon attack: +4 · 1d6 +2 (secondary)');
  eq('Weapon Focus on claws counts for claws only', attacks(str14('str', focusFeat('claws'))).map(function (a) { return a[2]; }), [10, 9]);
  eq('and is not called an unknown weapon', warned(str14('str', focusFeat('claw')), /no weapon is called/), false);
  eq('an amulet of mighty fists adds to both', attacks(str14('str', { magic: [{ name: 'Amulet of Mighty Fists +1' }] })),
    [[2, 'claw', 10, '1d6 +5'], [1, 'bite', 10, '1d8 +5']]);
  eq('no discovery, no claws', attacks(str14('str', {}, ['Frost bomb'])), []);
  const html = page(str14('str'));
  eq('the sheet lists them', html.indexOf('2 × claw') >= 0 && html.indexOf('1d8 +4') >= 0, true);
  eq('and says what they are with the mutagen off', page(str14('')).indexOf('Feral mutagen: while a mutagen is in effect') >= 0, true);
  /* Intimidate: CHA 10, no ranks. */
  eq('+2 Intimidate while it lasts', [skill(str14(''), 'Intimidate').total, skill(str14('str'), 'Intimidate').total], [0, 2]);
  eq('the row says so', skill(str14(''), 'Intimidate').note, 'Feral mutagen +2 while a mutagen is in effect');
});

/* already working before this change; kept so that the to-do item stays closed */
part('mutagen and poison resistance', function () {
  const off = der(alch([], 5)), on = der(alch([], 5, { active: { mutagen: 'str' } }));
  eq('mutagen: +4 STR, -2 INT', [on.abilities.str - off.abilities.str, on.abilities.int - off.abilities.int], [4, -2]);
  eq('mutagen: +2 natural armor', on.ac.total - off.ac.total, 2);
  eq('poison resistance at 5th', off.defense.saves, ['+4 on saves against poison']);
});

fails.forEach(function (f) { console.log('  FAIL ' + f); });
console.log('\nBarbarian and Alchemist tests\n  pass ' + pass + '   fail ' + fails.length);
process.exit(fails.length ? 1 : 0);
