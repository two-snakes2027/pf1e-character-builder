/* Pathfinder 1E Character Builder — printable sheet tests.  Run:  node sheet_tests.js
   --mutate=leak makes every mystery clue count as discovered and every item as visible, which
   must fail: otherwise nothing here would notice a DM secret reaching a player's sheet. */
global.window = {};
['core', 'classes', 'choices', 'equipment', 'feats', 'feats_extra', 'spells', 'magic_import', 'traits', 'companions', 'archetypes'].forEach(function (f) { require('./js/data/' + f + '.js'); });
require('./js/engine.js');
require('./js/sheet.js');
const PF = global.window.PF, E = PF.ENGINE, SH = PF.SHEET;
const MUT = (process.argv.find(function (a) { return a.indexOf('--mutate=') === 0; }) || '').split('=')[1];

let pass = 0, fail = 0;
const ok = function (label, cond) { if (cond) pass++; else { fail++; console.log('  FAIL ' + label); } };
const render = function (ch, ctx) {
  if (MUT === 'leak' && ctx) {
    ctx = Object.assign({}, ctx, { mysteries: (ctx.mysteries || []).map(function (it) {
      return Object.assign({}, it, { visible: true,
        clues: it.clues.map(function (c) { return Object.assign({}, c, { shown: true }); }) });
    }) });
  }
  return SH.html(ch, E.derive(ch), ctx);
};

const ch = E.blankCharacter();
Object.assign(ch, { name: 'Vala <of> Khoraja', homeland: 'Cimmeria', levels: [{ cls: 'Wizard', n: 3 }],
  languages: ['Stygian'], feats: [{ name: 'Alertness' }], luck: 11,
  weapons: [{ name: 'Dagger', equipped: true }],
  items: [{ name: 'Rope', qty: 2, w: 10, note: 'silk' }, { name: 'Black idol', qty: 1, w: 1, note: '' }],
  magic: [{ name: 'Serpent ring', note: 'SECRETPOWER' }],
  spells: { known: ['Magic Missile'], prepared: {}, notes: '' },
  notes: { background: 'Born in the hills.' } });
ch.abilities.base.int = 16;

const plain = render(ch);
ok('the name is there, escaped', plain.indexOf('Vala &lt;of&gt; Khoraja') >= 0 && plain.indexOf('<of>') < 0);
['Wizard 3', 'Alertness', 'Stygian', 'Cimmerian', 'Nemedian', 'Dagger', 'Rope', 'silk', 'Serpent ring', 'Magic Missile',
  'Born in the hills.', 'Perception', 'Skills', 'Attacks', 'Spells', 'prepared'].forEach(function (t) {
  ok('the sheet has ' + t, plain.indexOf(t) >= 0);
});
ok('no companion or traits heading when there are none',
  plain.indexOf('Animal companion') < 0 && plain.indexOf('>Traits<') < 0);
ok('the file name is safe', SH.fileName({ name: 'A/B: "C"' }).indexOf('/') < 0 && SH.fileName({}) === 'Character - character sheet');

const mysteries = [
  { name: 'Serpent ring', look: 'A coiled band.', truth: 'TRUTHTEXT', visible: true, from: { list: 'magic', name: 'Serpent ring', note: 'SECRETPOWER' },
    clues: [{ text: 'FOUNDCLUE', shown: true }, { text: 'HIDDENCLUE', shown: false }] },
  { name: 'HIDDENITEM', look: 'x', truth: '', visible: false, clues: [] }
];
const secret = render(ch, { mysteries: mysteries, claimed: E.claimedRows(ch, mysteries) });
ok('a discovered effect prints', secret.indexOf('FOUNDCLUE') >= 0 && secret.indexOf('A coiled band.') >= 0);
ok('an undiscovered effect does not', secret.indexOf('HIDDENCLUE') < 0);
ok('the DM truth does not', secret.indexOf('TRUTHTEXT') < 0);
ok('a hidden item does not', secret.indexOf('HIDDENITEM') < 0);
ok('a moved magic item drops its note from the magic list', secret.indexOf('SECRETPOWER') < 0);

const over = Object.assign(E.blankCharacter(), { overrides: { ac: 31 } });
ok('a number set by hand is starred', render(over).indexOf('31*') >= 0 && render(over).indexOf('set by hand') >= 0);
ok('an empty character still prints', render(E.blankCharacter()).indexOf('No class levels') >= 0);

console.log('\nSheet tests\n  pass ' + pass + '   fail ' + fail);
process.exit(fail ? 1 : 0);
