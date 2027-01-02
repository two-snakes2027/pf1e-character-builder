/* Pathfinder 1E Character Builder — what only shows up when classes are mixed.
   Run:  node multiclass_tests.js
   Numbers are worked by hand from the class text, not read back from the engine.
   --mutate=noowner|noholders each break one rule and must fail. */
'use strict';
global.window = {};
['core', 'classes', 'choices', 'equipment', 'feats', 'feats_extra', 'spells', 'spells_extra', 'magic_import', 'traits', 'companions', 'archetypes'].forEach(function (f) { require('./js/data/' + f + '.js'); });
require('./js/engine.js');
require('./js/sheet.js');
const PF = global.window.PF, E = PF.ENGINE, D = PF.DATA, SH = PF.SHEET;
const MUT = (process.argv.find(function (a) { return a.indexOf('--mutate=') === 0; }) || '').split('=')[1];
if (MUT === 'noowner') E.spellOwner = function () { return ''; };
if (MUT === 'noholders') E.spellHolders = function () { return []; };

let pass = 0; const fails = [];
const eq = function (label, a, b) {
  if (JSON.stringify(a) === JSON.stringify(b)) pass++;
  else fails.push(label + ': expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a));
};
const part = function (label, fn) { try { fn(); } catch (err) { fails.push(label + ': ' + err.message); } };
const pc = function (levels, scores, more) {
  const ch = E.blankCharacter();
  Object.assign(ch, { name: 'M', levels: levels.map(function (l) { return { cls: l[0], n: l[1] }; }) }, more || {});
  ch.abilities.house = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  Object.assign(ch.abilities.base, scores || {});
  E.syncTrack(ch);
  return ch;
};
const warned = function (ch, re) { return E.validate(ch, E.derive(ch)).some(function (w) { return re.test(w.msg); }); };

/* --------------------------------------------------------------- numbers that add by class */
part('totals', function () {
  /* Fighter 2 / Rogue 3: BAB 2+2, Fort 3+1, Ref 0+3, Will 0+1; ranks (2+0+1)*2 + (8+0+1)*3 */
  const d = E.derive(pc([['Fighter', 2], ['Rogue', 3]]));
  eq('BAB', d.babBase, 4);
  eq('saves', [d.saves.fort.base, d.saves.ref.base, d.saves.will.base], [4, 3, 1]);
  eq('skill ranks', d.skillRanks.total, 33);
});

/* --------------------------------------------------------------- favored class */
part('favored class bonus', function () {
  const ch = pc([['Fighter', 1]]);
  E.levelUp(ch, { cls: 'Rogue', favored: 'hp' });
  eq('none for a level in another class', [ch.hp.favoredHp || 0, ch.favoredSkillRanks || 0], [0, 0]);
  E.levelUp(ch, { cls: 'Fighter', favored: 'hp' });
  eq('one for a level in the favored class', ch.hp.favoredHp, 1);
  E.levelUp(ch, { cls: 'Rogue', favored: 'rank' });
  E.undoLevel(ch);
  eq('undoing the other class keeps it', [ch.hp.favoredHp, ch.favoredSkillRanks || 0], [1, 0]);
  eq('no warning when the count fits', warned(ch, /favored class bonuses taken/), false);
  ch.hp.favoredHp = 5;
  eq('too many is warned', warned(ch, /5 favored class bonuses taken for 2 level/), true);
});

/* --------------------------------------------------------------- features that meet */
part('uncanny dodge twice', function () {
  const note = function (r) { return E.defenses(pc([['Barbarian', 2], ['Rogue', r]])).ac.some(function (t) { return /cannot be flanked/.test(t); }); };
  eq('barbarian 2 / rogue 4 cannot be flanked', note(4), true);
  eq('rogue 3 has no second uncanny dodge yet', note(3), false);
});
part('monk speed with boots', function () {
  const boots = [{ name: 'Boots of Striding and Springing' }];
  const speed = function (levels, magic) { return E.derive(pc(levels, {}, { magic: magic || [] })).speed; };
  eq('monk 3', speed([['Monk', 3]]), 40);
  eq('the boots are the same kind of bonus', speed([['Monk', 3]], boots), 40);
  eq('the higher one counts', speed([['Monk', 6]], boots), 50);
  eq('barbarian fast movement still adds', speed([['Barbarian', 1], ['Monk', 3]], boots), 50);
});

/* --------------------------------------------------------------- casting limits */
part('casting limits', function () {
  const rager = [['Barbarian', 1], ['Sorcerer', 1]];
  eq('raging', warned(pc(rager, {}, { active: { rage: true } }), /while raging/), true);
  eq('not raging', warned(pc(rager), /cast while raging/), false);
  const metal = /druid in metal armor/;
  eq('druid in chainmail', warned(pc([['Druid', 1], ['Fighter', 1]], {}, { armor: 'Chainmail' }), metal), true);
  eq('druid with a steel shield', warned(pc([['Druid', 1]], {}, { shield: 'Shield, heavy steel' }), metal), true);
  eq('druid in leather with a wooden shield', warned(pc([['Druid', 1]], {}, { armor: 'Leather', shield: 'Shield, heavy wooden' }), metal), false);
  eq('a fighter in chainmail', warned(pc([['Fighter', 2]], {}, { armor: 'Chainmail' }), metal), false);
  const asf = /Arcane spell failure/;
  eq('bard in leather casts freely', warned(pc([['Bard', 1]], {}, { armor: 'Leather' }), asf), false);
  eq('bard in chainmail does not', warned(pc([['Bard', 1]], {}, { armor: 'Chainmail' }), asf), true);
  eq('sorcerer in leather', warned(pc([['Sorcerer', 1]], {}, { armor: 'Leather' }), asf), true);
});

/* --------------------------------------------------------------- whose spell is it */
const NAMES = ['Magic Missile', 'Shield', 'Burning Hands'];
const both = function (owner) {
  return pc([['Sorcerer', 1], ['Wizard', 1]], { int: 14, cha: 14 },
    { spells: { known: NAMES.slice(), prepared: {}, owner: owner || {} } });
};
const cast = function (ch) { return E.derive(ch).casting; };
const over = function (ch) { return E.spellsKnownOver(ch, cast(ch)).map(function (o) { return [o.cls, o.level, o.have, o.allowed]; }); };
const wizardCan = function (ch) {
  const rows = E.preparation(ch, cast(ch)).filter(function (p) { return p.cls === 'Wizard'; })[0].rows;
  const row = rows.filter(function (r) { return r.level === 1; })[0];
  const first = row.options.filter(function (g) { return g.level === 1; })[0];
  return first ? first.names : [];
};
const book = function (ch) {
  return E.spellBudget(ch, cast(ch)).filter(function (b) { return b.cls === 'Wizard'; })[0].book.have;
};
part('untagged spells are either', function () {
  const ch = both();
  eq('nothing counted over', over(ch), []);
  eq('the wizard may prepare any', wizardCan(ch), ['Burning Hands', 'Magic Missile', 'Shield']);
  eq('both lists hold them', E.spellHolders(cast(ch), D.SPELL_BY_NAME['Shield']).sort(), ['Sorcerer', 'Wizard']);
});
part('tagged spells', function () {
  const all = { 'Magic Missile': 'Sorcerer', Shield: 'Sorcerer', 'Burning Hands': 'Sorcerer' };
  eq('three on a 1st-level sorcerer is one too many', over(both(all)), [['Sorcerer', 1, 3, 2]]);
  eq('and the wizard has none of them', wizardCan(both(all)), []);
  const split = { 'Magic Missile': 'Sorcerer', Shield: 'Sorcerer', 'Burning Hands': 'Wizard' };
  eq('moving one to the wizard fits', over(both(split)), []);
  eq('the wizard prepares that one only', wizardCan(both(split)), ['Burning Hands']);
  eq('and the spellbook counts it', book(both(split)), 1);
  eq('Both counts for each', wizardCan(both({ Shield: 'Both', 'Magic Missile': 'Sorcerer', 'Burning Hands': 'Sorcerer' })), ['Shield']);
  eq('the owner prints', /· Wizard<\/i>/.test(SH.html(both(split), E.derive(both(split)))), true);
  const one = pc([['Wizard', 1]], { int: 14 }, { spells: { known: ['Shield'], prepared: {}, owner: { Shield: 'Sorcerer' } } });
  eq('a tag for a class the character lacks is ignored', wizardCan(one), ['Shield']);
});

console.log('\nMulticlass tests\n  pass ' + pass + '   fail ' + fails.length);
fails.forEach(function (f) { console.log('  FAIL ' + f); });
process.exit(fails.length ? 1 : 0);
