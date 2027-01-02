/* Pathfinder 1E Character Builder — domain and bloodline powers by level.  Run:  node powers_tests.js
   Which powers arrive at which level is checked against the power texts themselves, and the
   save DCs are worked by hand. --mutate=early|dc|silent|nototals each break one rule and must fail. */
'use strict';
global.window = {};
['core', 'classes', 'choices', 'equipment', 'feats', 'feats_extra', 'spells', 'magic_import', 'traits', 'companions', 'archetypes'].forEach(function (f) { require('./js/data/' + f + '.js'); });
require('./js/engine.js');
require('./js/sheet.js');
const PF = global.window.PF, E = PF.ENGINE, D = PF.DATA, SH = PF.SHEET;
const MUT = (process.argv.find(function (a) { return a.indexOf('--mutate=') === 0; }) || '').split('=')[1];
const real = E.powers;
if (MUT === 'early') E.powers = function (ch, d) {
  return real(Object.assign({}, ch, { levels: ch.levels.map(function (l) { return { cls: l.cls, n: 7 }; }) }), d);
};
if (MUT === 'dc') E.powers = function (ch, d) {
  return real(ch, d).map(function (p) { p.note = p.note.replace(/DC (\d+)/, function (m, n) { return 'DC ' + (Number(n) + 1); }); return p; });
};
if (MUT === 'nototals') E.powers = function (ch, d) { return real(ch, d).map(function (p) { p.adds = {}; return p; }); };
if (MUT === 'silent') E.powers = function (ch, d) { return real(ch, d).filter(function (p) { return p.uses !== null; }); };

let pass = 0; const fails = [];
const eq = function (label, a, b) {
  if (JSON.stringify(a) === JSON.stringify(b)) pass++;
  else fails.push(label + ': expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a));
};
const who = function (cls, n, scores, choices) {
  const ch = E.blankCharacter();
  Object.assign(ch, { name: 'P', levels: [{ cls: cls, n: n }], choices: choices || {} });
  ch.abilities.house = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  Object.assign(ch.abilities.base, scores || {});
  E.syncTrack(ch);
  return ch;
};
const powers = function (ch) { return E.powers ? E.powers(ch, E.derive(ch)) : []; };
const names = function (ch) { return powers(ch).map(function (p) { return p.name; }); };
const one = function (ch, name) { return powers(ch).filter(function (p) { return p.name === name; })[0] || {}; };
const druid = function (n, bond, scores) { return who('Druid', n, scores || { wis: 16 }, { 'Druid|natureBond|1|0': bond }); };
const sorc = function (n, line, scores, more) {
  return who('Sorcerer', n, scores || { cha: 18 }, Object.assign({ 'Sorcerer|bloodline|1|0': line }, more || {}));
};

/* ------------------------------------------------ not before its level */
eq('Air druid 5 has the arc only', names(druid(5, 'Air')), ['Lightning Arc']);
eq('and the resistance from 6th', names(druid(6, 'Air')), ['Lightning Arc', 'Electricity Resistance']);
eq('Arcane sorcerer 2', names(sorc(2, 'Arcane')), ['Arcana', 'Arcane Bond']);
eq('Arcane sorcerer 3', names(sorc(3, 'Arcane')), ['Arcana', 'Arcane Bond', 'Metamagic Adept']);
eq('an animal companion gives no domain powers', names(druid(6, 'Animal companion')), []);
eq('a power with no daily limit says so', one(druid(6, 'Air'), 'Electricity Resistance').uses, null);
eq('uses are 3 + WIS', one(druid(6, 'Air'), 'Lightning Arc').uses, 6);

/* ------------------------------------------------ every domain and bloodline, every level */
/* A paragraph that names a power starts "Name: ", and its level is the first "At Nth level" in it. */
const inText = function (option, level) {
  return option.text.split('\n').map(function (l) {
    const m = /^([A-Z][A-Za-z' -]+): /.exec(l);
    if (!m || /^(Class skill|Bonus spells|Bonus feats|Domain [Ss]pells|Granted Power)$/.test(m[1])) return null;
    const at = m[1] === 'Arcana' ? null : /(?:At|Starting at) (\d+)(?:st|nd|rd|th) level/.exec(l);
    return { name: m[1], level: at ? Number(at[1]) : 1 };
  }).filter(function (x) { return x && x.level <= level; }).map(function (x) { return x.name; }).sort();
};
const wrong = [], blank = [];
[['bloodline', 'Sorcerer'], ['domain', 'Cleric']].forEach(function (x) {
  D.CHOICES[x[0]].forEach(function (o) {
    for (let L = 1; L <= 7; L++) {
      const choices = {}; choices[x[1] + '|' + x[0] + '|1|0'] = o.name;
      const got = powers(who(x[1], L, { wis: 16, cha: 16 }, choices));
      const a = got.map(function (p) { return p.name; }).sort(), b = inText(o, L);
      if (JSON.stringify(a) !== JSON.stringify(b)) wrong.push(o.name + ' ' + L + ': ' + a.join('/') + ' not ' + b.join('/'));
      got.forEach(function (p) { if (!p.text) blank.push(o.name + '/' + p.name); });
    }
  });
});
eq('each level lists the powers the text gives by then', wrong.slice(0, 3), []);
eq('each power carries its text', blank.slice(0, 3), []);

/* ------------------------------------------------ DCs and other worked numbers */
eq('Minute Meteors: 10 + 2 + CHA 4', one(sorc(5, 'Starsoul'), 'Minute Meteors').note, 'Reflex DC 16');
eq('Serpent\'s Fang uses CON: 10 + 2 + 2', one(sorc(4, 'Serpentine', { cha: 18, con: 14 }), 'Serpent\'s Fang').note, 'Fortitude DC 14');
eq('Lullaby is a 0-level spell: 10 + CHA', one(sorc(4, 'Dreamspun'), 'Lullaby').note, 'Will DC 14');
eq('Protoplasm holds like a tanglefoot bag', one(sorc(4, 'Protean'), 'Protoplasm').note, 'Reflex DC 15 or glued down');
eq('Tremor trips with level + CHA', one(sorc(5, 'Deep Earth'), 'Tremor').note, 'trip +9');
eq('Lore Keeper: 15 + level + WIS', one(who('Cleric', 6, { wis: 16 }, { 'Cleric|domain|1|0': 'Knowledge' }), 'Lore Keeper').note, 'result 24');
eq('initiative bonus grows at 7th', [3, 7].map(function (n) { return String(one(sorc(n, 'Dreamspun'), 'Combat Precognition').note || '').slice(0, 2); }), ['+1', '+2']);
eq('a red dragon resists fire',
  one(sorc(3, 'Draconic', null, { 'Sorcerer|dragonType|1|0': 'Red' }), 'Dragon Resistances').note,
  'resist fire 5 · +1 natural armor, counted in AC');
eq('with no dragon type it asks for one', one(sorc(3, 'Draconic'), 'Dragon Resistances').note,
  'choose a dragon type · +1 natural armor, counted in AC');
eq('an air sorcerer\'s ray is electricity',
  one(sorc(3, 'Elemental', null, { 'Sorcerer|element|1|0': 'Air' }), 'Elemental Ray').note, 'electricity damage');

/* ------------------------------------------------ bonuses counted in the totals */
const sheetOf = function (ch) { return E.derive(ch); };
/* what a bloodline adds, against the same sorcerer with a bloodline that adds nothing */
const gain = function (n, line, more) {
  const a = sheetOf(sorc(n, line, null, more)), b = sheetOf(sorc(n, 'Fey'));
  return { ac: a.ac.total - b.ac.total, flat: a.ac.flatFooted - b.ac.flatFooted, touch: a.ac.touch - b.ac.touch,
    cmd: a.cmd - b.cmd, init: a.init - b.init };
};
const none = { ac: 0, flat: 0, touch: 0, cmd: 0, init: 0 };
eq('draconic adds nothing at 2nd', gain(2, 'Draconic'), none);
eq('draconic natural armor from 3rd: AC and flat-footed, not touch or CMD',
  gain(3, 'Draconic'), { ac: 1, flat: 1, touch: 0, cmd: 0, init: 0 });
eq('dreamspun initiative: none, then +1, then +2', [2, 3, 6, 7].map(function (n) { return gain(n, 'Dreamspun').init; }), [0, 1, 1, 2]);
eq('and nothing else', gain(3, 'Dreamspun'), { ac: 0, flat: 0, touch: 0, cmd: 0, init: 1 });
const typed = sorc(3, 'Draconic'); typed.acMisc.natural = 2;
eq('natural armor typed by hand still adds', sheetOf(typed).ac.natural, 3);
const mixed = who('Alchemist', 1, { cha: 14 }, { 'Sorcerer|bloodline|1|0': 'Draconic' });
mixed.levels.push({ cls: 'Sorcerer', n: 3 }); E.syncTrack(mixed);
eq('without the mutagen the bloodline counts', [sheetOf(mixed).ac.natural, sheetOf(mixed).bloodNatural], [1, 1]);
mixed.active = { mutagen: 'str' };
eq('with it, the higher of the two, not both', [sheetOf(mixed).ac.natural, sheetOf(mixed).bloodNatural], [2, 0]);
const low = who('Druid', 5, {}, { 'Sorcerer|bloodline|1|0': 'Draconic' });
low.levels.push({ cls: 'Sorcerer', n: 2 }); E.syncTrack(low);
eq('it goes by sorcerer level, not character level', sheetOf(low).ac.natural, 0);

/* ------------------------------------------------ printed sheet */
const page = function (ch) { return SH.html(ch, E.derive(ch)); };
const air = page(druid(5, 'Air'));
eq('the sheet prints the power a druid has', air.indexOf('Lightning Arc') >= 0, true);
eq('and not the one still to come', air.indexOf('Electricity Resistance') >= 0, false);
eq('the domain spells are still printed', air.indexOf('Domain spells:') >= 0, true);
const ab = page(sorc(1, 'Aberrant'));
eq('a 1st-level sorcerer\'s sheet has no 3rd-level power', ab.indexOf('Long Limbs') >= 0, false);
eq('and keeps the bonus spells line', ab.indexOf('Bonus spells:') >= 0, true);
eq('the sheet prints the DC', page(sorc(5, 'Starsoul')).indexOf('Reflex DC 16') >= 0, true);

console.log('\nPowers by level' + (MUT ? '  [MUTATION: ' + MUT + ']' : '') + '\n  pass ' + pass + '   fail ' + fails.length);
fails.forEach(function (f) { console.log('  FAIL ' + f); });
process.exit(fails.length ? 1 : 0);
