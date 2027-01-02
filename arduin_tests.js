/* Pathfinder 1E Character Builder — the Arduin roll.
   Run:  node arduin_tests.js [path-to-engine.js]
   Charts here are made up so each throw is known. Sheet numbers are worked by hand. */
'use strict';
const path = require('path');
global.window = {};
['core', 'classes', 'choices', 'equipment', 'feats', 'feats_extra', 'spells', 'spells_extra', 'magic_import', 'traits', 'companions', 'archetypes'].forEach(function (f) { require('./js/data/' + f + '.js'); });
require(path.resolve(__dirname, process.argv[2] || 'js/engine.js'));
require('./js/import_twosnakes.js');
const PF = global.window.PF, E = PF.ENGINE, I = PF.IMPORT;

let pass = 0; const fails = [];
const eq = function (label, a, b) {
  if (JSON.stringify(a) === JSON.stringify(b)) pass++;
  else fails.push(label + ': expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a));
};
const part = function (label, fn) { try { fn(); } catch (err) { fails.push(label + ': ' + err.message); } };

const CHARTS = {
  Warrior: { entries: [
    { lo: 1, hi: 10, title: 'Again', text: 'roll again', mods: {}, reroll: true },
    { lo: 11, hi: 60, title: 'Stout', text: 'Stout.', mods: { str: 2, fort: 2, ref: 1, will: -1, maxHp: 3 }, dmNotes: 'secret', needsDM: true },
    { lo: 61, hi: 100, title: 'Quick', text: 'Quick.', mods: { dex: 1 } }] },
  Mage: { entries: [{ lo: 1, hi: 100, title: 'Odd', text: 'Odd.', mods: {} }] }
};
const dice = function () { const n = Array.prototype.slice.call(arguments); let i = 0;
  return function () { return (n[i++] - 1) / 100 + 0.001; }; };
const fighter = function () {
  const ch = E.blankCharacter();
  Object.assign(ch, { name: 'F', levels: [{ cls: 'Fighter', n: 3 }] });
  ch.abilities.house = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  E.syncTrack(ch);
  return ch;
};

part('charts by class', function () {
  eq('fighter', E.ARDUIN_CHART_FOR.Fighter, 'Warrior');
  eq('druid', E.ARDUIN_CHART_FOR.Druid, 'HolyMan');
});
part('a roll', function () {
  const ch = fighter();
  eq('rolls', E.rollArduin(ch, CHARTS, 'Warrior', dice(42)), true);
  eq('entry', [ch.arduin.title, ch.arduin.roll, ch.arduin.chartKey], ['Stout', 42, 'Warrior']);
  eq('DM notes are not stored', 'dmNotes' in ch.arduin, false);
});
part('roll again is thrown past', function () {
  const ch = fighter();
  E.rollArduin(ch, CHARTS, 'Warrior', dice(5, 70));
  eq('lands on the next real entry', [ch.arduin.title, ch.arduin.roll], ['Quick', 70]);
});
part('one roll per character', function () {
  const ch = fighter();
  E.rollArduin(ch, CHARTS, 'Warrior', dice(42));
  ch.arduin = null;
  E.rollArduin(ch, CHARTS, 'Mage', dice(99));
  eq('the same throw comes back', [ch.arduin.title, ch.arduin.roll, ch.arduin.chartKey], ['Stout', 42, 'Warrior']);
  ch.arduin = null;
  eq('a cleared character still is not blank', E.isPristine(ch), false);
  eq('and a re-import would destroy work', E.hasBuildWork(ch), true);
});
part('no charts', function () {
  const ch = fighter();
  eq('refused', E.rollArduin(ch, {}, 'Warrior', dice(42)), false);
  eq('nothing stored', [ch.arduin, ch.arduinRolled], [null, null]);
});
part('numbers reach the sheet', function () {
  const ch = fighter();
  const before = E.derive(ch);
  eq('before', [before.saves.fort.total, before.saves.ref.total, before.saves.will.total, before.hp.max], [3, 1, 1, 22]);
  E.rollArduin(ch, CHARTS, 'Warrior', dice(42));
  const d = E.derive(ch);
  eq('str', d.abilities.str, 12);
  eq('saves', [d.saves.fort.total, d.saves.ref.total, d.saves.will.total], [5, 2, 0]);
  eq('save note', d.saves.fort.clsNote, 'Arduin +2');
  eq('hit points', d.hp.max, 25);
});

global.fetch = function () { return Promise.resolve({ ok: false, status: 401 }); };
const done = function () {
  console.log((fails.length ? '' : 'OK ') + pass + ' passed, ' + fails.length + ' failed');
  fails.forEach(function (f) { console.log('  FAIL ' + f); });
  process.exit(fails.length ? 1 : 0);
};
I.fetchArduinCharts().then(function () { fails.push('signed out: charts came anyway'); done(); },
  function (e) { eq('signed out is named', e.code, 'AUTH'); done(); });
