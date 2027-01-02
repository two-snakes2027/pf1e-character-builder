/* Pathfinder 1E Character Builder — druid spontaneous summoning, versatile performance and more than
   one Perform skill.  Run:  node bard_druid_tests.js
   Numbers are worked by hand from the class text (checked on aonprd.com), not read back from the
   engine. --mutate=urban|versatile|onlyone|noknow each break one rule and must fail. */
'use strict';
global.window = {};
['core', 'classes', 'choices', 'equipment', 'feats', 'feats_extra', 'spells', 'spells_extra', 'magic_import', 'traits', 'companions', 'archetypes'].forEach(function (f) { require('./js/data/' + f + '.js'); });
require('./js/engine.js');
require('./js/sheet.js');
const PF = global.window.PF, E = PF.ENGINE, D = PF.DATA, SH = PF.SHEET;
const MUT = (process.argv.find(function (a) { return a.indexOf('--mutate=') === 0; }) || '').split('=')[1];
if (MUT === 'urban') D.ARCHETYPES.forEach(function (a) { a.removes = a.removes.filter(function (r) { return r.indexOf('Spontaneous') < 0; }); });
if (MUT === 'versatile') E.versatileChoices = function () { return []; };
if (MUT === 'onlyone') E.performKeys = function () { return ['Perform']; };
if (MUT === 'noknow') D.CLASS_BY_NAME.Bard.features = D.CLASS_BY_NAME.Bard.features.filter(function (f) { return f.name !== 'Bardic Knowledge'; });

let pass = 0; const fails = [];
const eq = function (label, a, b) {
  if (JSON.stringify(a) === JSON.stringify(b)) pass++;
  else fails.push(label + ': expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a));
};
/* One broken part must not hide the rest, least of all against older code. */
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
const page = function (ch) { return SH.html(ch, E.derive(ch)); };
const table = function (ch) { return E.derive(ch).skills; };
const skill = function (ch, name) { return table(ch).filter(function (s) { return s.name === name; })[0]; };
const performs = function (ch) { return table(ch).filter(function (s) { return s.name === 'Perform'; }); };
const feature = function (ch, cls) { return E.classFeatures(ch, cls, /^Spontaneous Casting$/); };
const summons = function (ch) { return E.derive(ch).casting.filter(function (c) { return c.cls === 'Druid'; })[0].spontaneous; };
const SNA = function (n) { return "Summon Nature's Ally " + n; };

/* --------------------------------------------------------------- spontaneous summoning */
part('druid feature', function () {
  const d = who('Druid', 1, { wis: 16 });
  eq('a 1st-level druid lists spontaneous casting', feature(d, 'Druid').length, 1);
  eq('and it is on the printed sheet', /Spontaneous Casting<\/b>[\s\S]*summon nature’s ally/.test(page(d)), true);
});
part('summons by level', function () {
  eq('druid 1: ally I', summons(who('Druid', 1, { wis: 16 })), [SNA('I')]);
  eq('druid 3: to II', summons(who('Druid', 3, { wis: 16 })), [SNA('I'), SNA('II')]);
  eq('druid 7: to IV', summons(who('Druid', 7, { wis: 16 })), [SNA('I'), SNA('II'), SNA('III'), SNA('IV')]);
  const html = page(who('Druid', 5, { wis: 16 }));
  eq('the sheet names the summons beside the slots', html.indexOf('Spontaneous casting') >= 0, true);
  eq('and prints each summon spell in the details',
    ['I', 'II', 'III'].every(function (n) { return html.indexOf('<b>Summon Nature&#39;s Ally ' + n + '</b>') >= 0
      || html.indexOf("<b>Summon Nature's Ally " + n + '</b>') >= 0; }), true);
  eq('but not one it cannot cast yet', html.indexOf("Ally IV") < 0, true);
  eq('a cleric has no summons', E.derive(who('Cleric', 3, { wis: 16 })).casting[0].spontaneous || [], []);
});
part('urban druid', function () {
  const u = who('Druid', 3, { wis: 16 }, { archetypes: { Druid: ['Urban Druid'] } });
  const got = feature(u, 'Druid');
  eq('an urban druid has only its own spontaneous casting', got.map(function (f) { return f.archetype; }), ['Urban Druid']);
  eq('and no summons', summons(u), []);
  eq('nor on the sheet', page(u).indexOf('Spontaneous casting') < 0, true);
  eq('another druid archetype keeps them', summons(who('Druid', 1, { wis: 16 }, { archetypes: { Druid: ['Aquatic Druid'] } })), [SNA('I')]);
});

/* --------------------------------------------------------------- more than one Perform */
/* Bard 6, CHA 16 (+3). Perform: ranks + 3 CHA + 3 class. */
const bard = function (more, cls, n) {
  return who(cls || 'Bard', n || 6, { cha: 16, dex: 14, wis: 10, int: 10 }, Object.assign({
    skills: { Perform: { ranks: 6, misc: 0, spec: 'Oratory' }, 'Perform 2': { ranks: 2, misc: 0, spec: 'Dance' } }
  }, more || {}));
};
part('two performs', function () {
  const b = bard();
  eq('both are listed, each with its own total',
    performs(b).map(function (s) { return [s.spec, s.ranks, s.total]; }), [['Oratory', 6, 12], ['Dance', 2, 8]]);
  eq('both cost ranks', E.skillRankBudget(b).spent, 8);
  const html = page(b);
  eq('both print', html.indexOf('Perform (Oratory)') >= 0 && html.indexOf('Perform (Dance)') >= 0, true);
});
part('a saved single Perform', function () {
  const old = who('Bard', 3, { cha: 16 }, { skills: { Perform: { ranks: 3, misc: 1, spec: 'lute, singing' } } });
  eq('keeps its ranks and what was typed',
    performs(old).map(function (s) { return [s.spec, s.ranks, s.misc, s.total]; }), [['lute, singing', 3, 1, 10]]);
  eq('a character with no Perform still shows one row', performs(who('Fighter', 1)).length, 1);
});
part('adding and removing', function () {
  const b = who('Bard', 2, { cha: 16 }, { skills: { Perform: { ranks: 2, misc: 0, spec: 'Sing' } } });
  eq('the next is numbered 2', E.addPerform(b), 'Perform 2');
  eq('then 3', E.addPerform(b), 'Perform 3');
  E.removePerform(b, 'Perform 2');
  eq('a removed one is gone', performs(b).length, 2);
  eq('and numbers are not reused under another', E.addPerform(b), 'Perform 4');
  E.removePerform(b, 'Perform');
  eq('the first cannot be removed', b.skills.Perform.ranks, 2);
  b.skills['Perform 4'].ranks = 2;
  eq('each takes up to the level', E.cappedRanks(b, 'Perform 4', 9), 2);
});

/* --------------------------------------------------------------- versatile performance */
const VP = { 'Bard|versatilePerformance|2|0': 'Oratory', 'Bard|versatilePerformance|6|0': 'Dance' };
const slots = function (ch) { return E.choiceSlots(ch).filter(function (s) { return s.list === 'versatilePerformance'; }); };
part('the choices', function () {
  eq('none at 1st level', slots(bard({}, 'Bard', 1)).length, 0);
  eq('one at 2nd', slots(bard({}, 'Bard', 2)).length, 1);
  eq('two at 6th', slots(bard({}, 'Bard', 6)).length, 2);
  eq('all nine kinds are offered', slots(bard())[0].options.length, 9);
  eq('the same kind cannot be picked twice',
    !!E.choiceProblem(bard({ choices: { 'Bard|versatilePerformance|2|0': 'Oratory' } }), slots(bard())[1], 'Oratory',
      slots(bard({ choices: { 'Bard|versatilePerformance|2|0': 'Oratory' } }))), true);
  eq('an Arcane Duelist gives it up', slots(bard({ archetypes: { Bard: ['Arcane Duelist'] } })).length, 0);
  eq('a Street Performer keeps it', slots(bard({ archetypes: { Bard: ['Street Performer'] } })).length, 2);
});
part('in place of two skills', function () {
  const b = bard({ choices: VP });
  const s = function (n) { const x = skill(b, n); return [x.total, x.via, x.usable]; };
  eq('Diplomacy takes Oratory', s('Diplomacy'), [12, 'Perform (Oratory)', true]);
  eq('Sense Motive takes Oratory', s('Sense Motive'), [12, 'Perform (Oratory)', true]);
  eq('Acrobatics takes Dance', s('Acrobatics'), [8, 'Perform (Dance)', true]);
  eq('Fly takes Dance', s('Fly'), [8, 'Perform (Dance)', true]);
  eq('Bluff is not one of theirs', s('Bluff'), [3, '', true]);
  eq('the ranks column is still the skill\'s own', skill(b, 'Diplomacy').ranks, 0);
  eq('it prints', page(b).indexOf('uses Perform (Oratory)') >= 0, true);
  eq('and is listed with the class choices', page(b).indexOf('Versatile performance: Oratory') >= 0, true);
});
part('armor check penalty through Dance', function () {
  const b = bard({ choices: VP, armor: 'Chain shirt' });
  const s = function (n) { return [skill(b, n).total, skill(b, n).via]; };
  eq('it comes off Acrobatics', s('Acrobatics'), [6, 'Perform (Dance)']);
  eq('and off Fly', s('Fly'), [6, 'Perform (Dance)']);
  eq('a skill without it is untouched', s('Diplomacy'), [12, 'Perform (Oratory)']);
  const own = bard({ choices: VP, armor: 'Chain shirt', skills: { Perform: { ranks: 6, spec: 'Oratory' },
    'Perform 2': { ranks: 2, spec: 'Dance' }, Acrobatics: { ranks: 0, misc: 7 } } });
  eq('the penalised figure does not replace a better one',
    [skill(own, 'Acrobatics').total, skill(own, 'Acrobatics').via], [7, '']);
});
part('only where it helps', function () {
  const b = bard({ choices: VP, skills: { Perform: { ranks: 1, spec: 'Oratory' }, Diplomacy: { ranks: 6 } } });
  eq('a better skill of its own is kept', [skill(b, 'Diplomacy').total, skill(b, 'Diplomacy').via], [12, '']);
});
part('a trained-only skill with no ranks', function () {
  const b = bard({ choices: { 'Bard|versatilePerformance|2|0': 'Wind instruments' },
    skills: { Perform: { ranks: 0, spec: 'Wind instruments' }, 'Handle Animal': { ranks: 0, misc: 20 } } });
  const h = skill(b, 'Handle Animal');
  eq('can be used, at the Perform total and not its own', [h.usable, h.total, h.via], [true, 3, 'Perform (Wind instruments)']);
});
part('no matching Perform', function () {
  const b = bard({ choices: { 'Bard|versatilePerformance|2|0': 'Comedy' } });
  eq('changes nothing', [skill(b, 'Bluff').total, skill(b, 'Bluff').via], [3, '']);
  eq('and says so', E.derive(b).warnings.some(function (w) { return /no Perform skill is set to Comedy/.test(w.msg); }), true);
});
part('Skill Focus in one Perform', function () {
  const b = bard({ feats: [{ name: 'Skill Focus', choice: 'Perform (dance)' }] });
  eq('goes to that one only', performs(b).map(function (s) { return s.total; }), [12, 11]);
  const plain = bard({ feats: [{ name: 'Skill Focus', choice: 'Perform' }] });
  eq('with no kind named, to the first', performs(plain).map(function (s) { return s.total; }), [15, 8]);
});
part('taking a level back', function () {
  const b = bard({ choices: VP, skills: { Perform: { ranks: 2, spec: 'Oratory' }, 'Perform 2': { ranks: 0, spec: 'Dance' } } }, 'Bard', 5);
  E.levelUp(b, { cls: 'Bard', hp: 5 });
  b.skills['Perform 2'].ranks = 6;   /* one more than level 5 allows once the level is gone */
  const words = (E.undoPreview(b) || []).join(' | ');
  eq('the preview names the Perform, not how it is stored', /Perform \(Dance\) \d/.test(words), true);
});

/* --------------------------------------------------------------- bardic knowledge */
const KNOW = D.SKILLS.map(function (s) { return s.name; }).filter(function (n) { return /^Knowledge /.test(n); });
const know = function (ch, n) { const s = skill(ch, n || 'Knowledge (arcana)'); return [s.total, s.usable, s.trainedOnly]; };
part('bardic knowledge', function () {
  const none = function (n, more) { return bard(Object.assign({ skills: {} }, more || {}), 'Bard', n); };
  eq('half level on all ten, usable with no ranks', KNOW.map(function (n) { return know(none(6), n); }),
    KNOW.map(function () { return [3, true, false]; }));
  eq('at least 1', know(none(1)), [1, true, false]);
  eq('rounded down', know(none(5)), [2, true, false]);
  eq('added to ranks and the class bonus', know(none(6, { skills: { 'Knowledge (arcana)': { ranks: 2 } } })), [8, true, false]);
  eq('other trained skills still need ranks', [skill(none(6), 'Spellcraft').usable, skill(none(6), 'Linguistics').total], [false, 0]);
  eq('no bard, no bonus', know(who('Wizard', 6, { int: 10 })), [0, false, true]);
  eq('an Arcane Duelist gives it up', know(none(6, { archetypes: { Bard: ['Arcane Duelist'] } })), [0, false, true]);
  eq('an Archivist keeps it', know(none(6, { archetypes: { Bard: ['Archivist'] } }))[1], true);
  const two = who('Bard', 2, { int: 10 }, { levels: [{ cls: 'Bard', n: 2 }, { cls: 'Fighter', n: 4 }] });
  eq('by bard level, not character level', know(two), [1, true, false]);
  eq('no trained mark on the sheet', /Knowledge \(arcana\) <small>trained/.test(page(none(6))), false);
});

fails.forEach(function (f) { console.log('  FAIL ' + f); });
console.log('\nBard and Druid tests\n  pass ' + pass + '   fail ' + fails.length);
process.exit(fails.length ? 1 : 0);
