/* Pathfinder 1E Character Builder — daily uses that are ticked off.  Run:  node uses_tests.js
   Totals are worked by hand from the class text (checked on aonprd.com), not read back from the
   engine. --mutate=keep|over|nopowers each break one rule and must fail. */
'use strict';
global.window = {};
['core', 'classes', 'choices', 'equipment', 'feats', 'feats_extra', 'spells', 'magic_import', 'traits', 'companions', 'archetypes'].forEach(function (f) { require('./js/data/' + f + '.js'); });
require('./js/engine.js');
require('./js/sheet.js');
require('./js/storage.js');
const PF = global.window.PF, E = PF.ENGINE, D = PF.DATA, SH = PF.SHEET, S = PF.STORE;
const MUT = (process.argv.find(function (a) { return a.indexOf('--mutate=') === 0; }) || '').split('=')[1];
if (MUT === 'keep') { const o = E.newDay; E.newDay = function (ch) { const u = ch.used; o(ch); ch.used = u; }; }
if (MUT === 'over') { E.pools = (function (o) { return function (ch, d) { return o(ch, d).map(function (p) { p.used = (ch.used || {})[p.key] || 0; p.left = p.max - p.used; return p; }); }; })(E.pools); }
if (MUT === 'nopowers') { E.pools = (function (o) { return function (ch, d) { return o(ch, d).filter(function (p) { return p.group !== 'power'; }); }; })(E.pools); }

let pass = 0; const fails = [];
const eq = function (label, a, b) {
  if (JSON.stringify(a) === JSON.stringify(b)) pass++;
  else fails.push(label + ': expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a));
};

/* Scores are exactly what is typed: the blank character's house bonus is cleared. */
const who = function (cls, n, scores, more) {
  const ch = E.blankCharacter();
  Object.assign(ch, { name: 'U', levels: [{ cls: cls, n: n }] }, more || {});
  ch.abilities.house = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  Object.assign(ch.abilities.base, scores || {});
  E.syncTrack(ch);
  return ch;
};
const pools = function (ch) { return E.pools ? E.pools(ch, E.derive(ch)) : []; };
const pool = function (ch, key) { return pools(ch).filter(function (p) { return p.key === key; })[0] || {}; };
const max = function (ch, key) { return pool(ch, key).max; };
const maxes = function (ch, group) {
  const out = {};
  pools(ch).filter(function (p) { return !group || p.group === group; }).forEach(function (p) { out[p.key] = p.max; });
  return out;
};

/* --------------------------------------------------------------- totals */
const barb = who('Barbarian', 5, { con: 14 });
eq('rage: 4 + CON 2 + 2 a level after 1st', max(barb, 'rage'), 14);
eq('rage is counted in rounds', pool(barb, 'rage').unit, 'rounds');

const bard = who('Bard', 3, { cha: 16 });
eq('bardic performance: 4 + CHA 3 + 2 a level after 1st', max(bard, 'performance'), 11);
eq('Extra Performance adds 6', max(who('Bard', 3, { cha: 16 }, { feats: [{ name: 'Extra Performance' }] }), 'performance'), 17);
eq('a bard\'s slots: 3 at 1st level and 1 for CHA 16, none for cantrips', maxes(bard, 'slot'), { 'slot|Bard|1': 4 });

const druid = function (n, bond) {
  return who('Druid', n, { wis: 16 }, { choices: { 'Druid|natureBond|1|0': bond } });
};
eq('no wild shape at druid 3', max(druid(3, 'Air'), 'wildShape'), undefined);
eq('wild shape once at 4 and 5', [max(druid(4, 'Air'), 'wildShape'), max(druid(5, 'Air'), 'wildShape')], [1, 1]);
eq('twice at 6 and 7', [max(druid(6, 'Air'), 'wildShape'), max(druid(7, 'Air'), 'wildShape')], [2, 2]);
eq('a domain power is 3 + WIS', maxes(druid(6, 'Air'), 'power'), { 'power|Druid|Lightning Arc': 6 });
eq('the Animal domain counts rounds, 3 + level', maxes(druid(6, 'Animal'), 'power'), { 'power|Druid|Speak with Animals': 9 });
eq('a 6th-level domain power waits for 6th', maxes(druid(5, 'Plant'), 'power'), { 'power|Druid|Wooden Fist': 6 });
eq('and then counts the level in rounds', maxes(druid(6, 'Plant'), 'power'),
  { 'power|Druid|Wooden Fist': 6, 'power|Druid|Bramble Armor': 6 });
eq('an animal companion has no domain power', maxes(druid(6, 'Animal companion'), 'power'), {});
eq('a prepared caster has no slot counters: it has cast ticks', maxes(druid(6, 'Air'), 'slot'), {});
eq('a cleric has two domains', maxes(who('Cleric', 6, { wis: 16 },
  { choices: { 'Cleric|domain|1|0': 'Luck', 'Cleric|domain|1|1': 'Fire' } }), 'power'),
  { 'power|Cleric|Bit of Luck': 6, 'power|Cleric|Good Fortune': 1, 'power|Cleric|Fire Bolt': 6 });

const sorc = function (n, line) {
  return who('Sorcerer', n, { cha: 18 }, { choices: { 'Sorcerer|bloodline|1|0': line } });
};
eq('a bloodline power is 3 + CHA', maxes(sorc(4, 'Abyssal'), 'power'), { 'power|Sorcerer|Claws': 7 });
eq('sorcerer slots with the CHA 18 bonus', maxes(sorc(4, 'Abyssal'), 'slot'), { 'slot|Sorcerer|1': 7, 'slot|Sorcerer|2': 4 });
eq('Arcane at 2nd: the bond only', maxes(sorc(2, 'Arcane'), 'power'), { 'power|Sorcerer|Arcane Bond': 1 });
eq('Metamagic Adept once from 3rd', max(sorc(3, 'Arcane'), 'power|Sorcerer|Metamagic Adept'), 1);
eq('and twice at 7th', max(sorc(7, 'Arcane'), 'power|Sorcerer|Metamagic Adept'), 2);

eq('bombs: level + INT', max(who('Alchemist', 4, { int: 16 }), 'bombs'), 7);
const monk = who('Monk', 6, { wis: 14 });
eq('ki: half level + WIS', max(monk, 'ki'), 5);
eq('Stunning Fist: monk level', max(monk, 'stunningFist'), 6);
eq('a fighter has nothing to count', pools(who('Fighter', 7, { str: 16 })), []);

/* Every bloodline and domain whose text gives a daily count by level 7 has a counter, and each
   counter is named for a power in that text. Sun's only counted power comes at 8th; the subdomains
   Day, Thought (the same), Feather and Leadership have no daily limit on what they give by 7th. */
const uncounted = ['Sun', 'Day', 'Thought', 'Feather', 'Leadership'];
const missing = [], unnamed = [];
[['bloodline', 'Sorcerer'], ['domain', 'Cleric']].forEach(function (x) {
  D.CHOICES[x[0]].forEach(function (o) {
    const choices = {}; choices[x[1] + '|' + x[0] + '|1|0'] = o.name;
    const got = pools(who(x[1], 7, { wis: 16, cha: 16 }, { choices: choices })).filter(function (p) { return p.group === 'power'; });
    if (!got.length && uncounted.indexOf(o.name) < 0) missing.push(o.name);
    got.forEach(function (p) {
      if (o.text.indexOf(p.name + ':') < 0 && !(o.name === 'Dreamspun' && p.name === 'Lullaby')) unnamed.push(o.name + '/' + p.name);
    });
  });
});
eq('every bloodline and domain with a daily power has a counter', missing, []);
eq('every counter is a power named in the text', unnamed, []);

/* --------------------------------------------------------------- ticking off */
const set = function (ch, key, n) { if (E.setUsed) E.setUsed(ch, key, n); };
const play = who('Barbarian', 5, { con: 14 });
set(play, 'rage', 3);
eq('three rounds used', [pool(play, 'rage').used, pool(play, 'rage').left], [3, 11]);
set(play, 'rage', 99);
eq('no more used than there are', [pool(play, 'rage').used, pool(play, 'rage').left], [14, 0]);
set(play, 'rage', 0);
eq('reset leaves nothing stored', play.used, {});
set(play, 'rage', 12);
play.levels[0].n = 1; E.syncTrack(play);
eq('a lower total never shows more used than it has', [pool(play, 'rage').used, pool(play, 'rage').left], [6, 0]);

const day = sorc(4, 'Abyssal');
set(day, 'slot|Sorcerer|1', 2); set(day, 'power|Sorcerer|Claws', 4);
day.spells.prepared = { 'Druid|1|0': { spell: 'Entangle', cast: true } };
E.newDay(day);
eq('a new day gives everything back', [pool(day, 'slot|Sorcerer|1').used, pool(day, 'power|Sorcerer|Claws').used,
  day.spells.prepared['Druid|1|0'].cast], [0, 0, false]);

/* --------------------------------------------------------------- reload and save */
set(day, 'slot|Sorcerer|2', 3);
const back = S.migrate(JSON.parse(JSON.stringify(day)));
eq('uses survive a reload', pool(back, 'slot|Sorcerer|2').used, 3);
const clean = JSON.parse(JSON.stringify(day)); delete clean.used;
eq('a use ticked is a change to save', S.contentOf(S.migrate(clean)) === S.contentOf(back), false);
eq('a character saved before this has nothing used', S.migrate(clean).used, {});
eq('a damaged value is replaced', S.migrate(Object.assign({}, clean, { used: 'x' })).used, {});
S.save(day);
eq('the local draft holds them', (S.load(day.id).used || {})['slot|Sorcerer|2'], 3);

/* --------------------------------------------------------------- printed sheet */
const row = function (html, start) {
  const m = html.split('<div').filter(function (s) { return s.indexOf(start) >= 0; })[0] || '';
  return [(m.match(/☒/g) || []).length, (m.match(/☐/g) || []).length];
};
const pb = who('Bard', 3, { cha: 16 });
set(pb, 'performance', 4); set(pb, 'slot|Bard|1', 1);
const sheet = SH.html(pb, E.derive(pb));
eq('the sheet ticks off performance rounds', row(sheet, 'Bardic performance'), [4, 7]);
eq('and spontaneous slots', row(sheet, '1st-level slots'), [1, 3]);
const ps = sorc(4, 'Abyssal'); set(ps, 'power|Sorcerer|Claws', 2);
eq('and bloodline powers', row(SH.html(ps, E.derive(ps)), 'Claws'), [2, 5]);

console.log('\nDaily uses' + (MUT ? '  [MUTATION: ' + MUT + ']' : '') + '\n  pass ' + pass + '   fail ' + fails.length);
fails.forEach(function (f) { console.log('  FAIL ' + f); });
process.exit(fails.length ? 1 : 0);
