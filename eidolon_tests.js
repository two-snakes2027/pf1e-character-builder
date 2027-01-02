/* Pathfinder 1E Character Builder — the summoner's eidolon.  Run:  node eidolon_tests.js
   Numbers are worked by hand from the APG, not read back from the engine.
   --mutate=nofree|norules|nocost|nosmall each break one rule and must fail.
   --root=path runs the suite against another copy of js/. */
'use strict';
const path = require('path');
const arg = function (k) { return (process.argv.find(function (a) { return a.indexOf('--' + k + '=') === 0; }) || '').split('=')[1]; };
const ROOT = path.resolve(arg('root') || __dirname);
global.window = {};
['core', 'classes', 'choices', 'equipment', 'feats', 'feats_extra', 'spells', 'spells_extra', 'magic_import', 'traits', 'companions', 'archetypes'].forEach(function (f) { require(ROOT + '/js/data/' + f + '.js'); });
require(ROOT + '/js/engine.js');
require(ROOT + '/js/sheet.js');
const PF = global.window.PF, E = PF.ENGINE, D = PF.DATA, SH = PF.SHEET;
const MUT = arg('mutate') || '';
if (MUT === 'nofree') D.EIDOLON_FORMS.forEach(function (f) { f.free = []; });
if (MUT === 'norules') E.evolutionProblem = function () { return ''; };
if (MUT === 'nocost') D.CHOICES.evolution.forEach(function (e) { e.cost = 0; });
if (MUT === 'nosmall') { const real = E.eidolon; E.eidolon = function (ch) {
  return real(Object.assign({}, ch, { eidolon: Object.assign({}, ch.eidolon, { small: false }) })); }; }

let pass = 0; const fails = [];
const eq = function (label, a, b) {
  if (JSON.stringify(a) === JSON.stringify(b)) pass++;
  else fails.push(label + ': expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a));
};
const part = function (label, fn) { try { fn(); } catch (err) { fails.push(label + ': ' + err.message); } };
const who = function (n, eidolon, more) {
  const ch = E.blankCharacter();
  Object.assign(ch, { name: 'Sum', race: 'Human', levels: n ? [{ cls: 'Summoner', n: n }] : [{ cls: 'Fighter', n: 3 }],
    eidolon: eidolon }, more || {});
  E.syncTrack(ch);
  return ch;
};
const ei = function (ch) { return E.derive(ch).eidolon; };
const evo = function (name, pick, more) { return Object.assign({ name: name }, pick ? { pick: pick } : {}, more || {}); };
const attacks = function (e) { return e.attacks.map(function (a) { return a.count + ' ' + a.name + ' ' + E.sign(a.attack) + ' ' + a.damage; }); };
const nums = function (e) { return [e.hp, e.ac, e.touch, e.flatFooted, e.fort, e.ref, e.will, e.cmb, e.cmd]; };
const skill = function (e, n) { return e.skills.filter(function (s) { return s.name === n; })[0]; };
const why = function (n, form, rows, name, value) {
  return E.evolutionProblem(who(n, { form: form, evolutions: rows }), name, -1, value);
};

part('quadruped 1st', function () {
  const e = ei(who(1, { form: 'quadruped' }));
  eq('HP AC saves CMB CMD', nums(e), [6, 14, 12, 12, 3, 4, 0, 3, 15]);
  eq('a sole bite takes one and a half STR', attacks(e), ['1 bite +3 1d6 +3']);
  eq('speed and pool', [e.speed, e.spent, e.pool, e.maxAttacks], [40, 0, 3, 3]);
});

part('biped 5th', function () {
  /* STR 16 +2 row +2 increase +1 at 5th = 21; pool 8 */
  const e = ei(who(5, { form: 'biped', abil: 'str', evolutions: [evo('Ability Increase', 'str'), evo('Energy Attacks', 'fire'),
    evo('Improved Natural Armor'), evo('Improved Natural Armor'), evo('Flight')] }));
  eq('points', [e.spent, e.pool], [8, 8]);
  eq('STR', e.abilities.str, 21);
  eq('HP AC saves CMB CMD', nums(e), [26, 22, 12, 20, 5, 3, 4, 9, 21]);
  eq('claws', attacks(e), ['2 claws +9 1d4 +5 plus 1d6 fire']);
  eq('flight and its class skill', [e.otherSpeed, skill(e, 'Fly').classSkill], ['fly 30 ft. (good)', true]);
  eq('ranks (6 - 2) x 4', e.skillRanks.total, 16);
  eq('nothing to warn about', e.warnings, []);
});

part('small serpentine 3rd', function () {
  const e = ei(who(3, { form: 'serpentine', small: true, ranks: { Stealth: 3 } }));
  eq('STR DEX CON', [e.abilities.str, e.abilities.dex, e.abilities.con], [9, 19, 11]);
  eq('HP AC saves CMB CMD', nums(e), [16, 19, 15, 15, 1, 7, 3, 1, 15]);
  eq('bite and tail slap, one die down', attacks(e), ['1 bite +3 1d4 -1 plus reach 10 ft.', '1 tail slap -2 1d4 -1']);
  /* 3 ranks + 4 DEX + 3 class + 4 size */
  eq('Stealth', skill(e, 'Stealth').total, 14);
  eq('climb, pool', [e.otherSpeed, e.pool], ['climb 20 ft.', 5]);
});

part('what may be picked', function () {
  eq('a biped buys claws once, for its legs', [why(1, 'biped', [], 'Claws'), why(1, 'biped', [evo('Claws')], 'Claws') !== ''], ['', true]);
  eq('pincers once', [why(1, 'biped', [], 'Pincers'), why(1, 'biped', [evo('Pincers')], 'Pincers') !== ''], ['', true]);
  eq('no rake on a biped', /quadruped/.test(why(4, 'biped', [], 'Rake')), true);
  eq('no pounce on a serpent', /quadruped/.test(why(4, 'serpentine', [], 'Pounce')), true);
  eq('web at 7th', [/level 7/.test(why(6, 'serpentine', [], 'Web')), why(7, 'serpentine', [], 'Web')], [true, '']);
  eq('energy attacks at 5th', [/level 5/.test(why(4, 'biped', [], 'Energy Attacks')), why(5, 'biped', [], 'Energy Attacks')], [true, '']);
  eq('sting needs a tail', [/tail/.test(why(1, 'biped', [], 'Sting')), why(1, 'biped', [evo('Tail')], 'Sting')], [true, '']);
  eq('trip needs a bite', [/bite/.test(why(4, 'biped', [], 'Trip')), why(4, 'quadruped', [], 'Trip')], [true, '']);
  eq('a form\u2019s bite may be bought once more', [why(1, 'quadruped', [], 'Bite'), why(1, 'quadruped', [evo('Bite')], 'Bite') !== ''], ['', true]);
  eq('natural armor once, twice from 5th', [why(4, 'biped', [evo('Improved Natural Armor')], 'Improved Natural Armor') !== '',
    why(5, 'biped', [evo('Improved Natural Armor')], 'Improved Natural Armor')], [true, '']);
  eq('a score once, twice from 6th', [why(5, 'biped', [evo('Ability Increase', 'str')], 'Ability Increase', 'str') !== '',
    why(6, 'biped', [evo('Ability Increase', 'str')], 'Ability Increase', 'str')], [true, '']);
  eq('a bought bite hits harder', attacks(ei(who(1, { form: 'quadruped', evolutions: [evo('Bite'), evo('Tentacle')] }))),
    ['1 bite +3 1d6 +3', '1 tentacle -2 1d4 +1']);
});

part('costs and limits', function () {
  const fly = ei(who(5, { form: 'biped', evolutions: [evo('Flight', '', { more: true, extra: 1 })] }));
  eq('magical flight with 20 ft. more', [fly.spent, fly.otherSpeed], [5, 'fly 50 ft. (perfect, magical)']);
  eq('Extra Evolution adds a point', ei(who(5, { form: 'biped' }, { feats: [{ name: 'Extra Evolution' }] })).pool, 9);
  eq('resist 10 at 5th', ei(who(5, { form: 'biped', evolutions: [evo('Resistance', 'cold')] })).defenses, ['resist cold 10']);
  const claws = function (small) { return ei(who(1, { form: 'biped', small: small, evolutions: [evo('Improved Damage', 'claws')] })).attacks[0].damage; };
  eq('Improved Damage, and Small', [claws(false), claws(true)], ['1d6 +3', '1d4 +1']);
  const many = who(4, { form: 'quadruped', evolutions: [evo('Claws'), evo('Gore'), evo('Tail'), evo('Tail Slap')] });
  eq('a fifth attack at 4th', ei(many).warnings.filter(function (w) { return /5 natural attacks/.test(w); }).length, 1);
  eq('and the sheet\u2019s warnings say so', E.derive(many).warnings.filter(function (w) { return /natural attacks/.test(w.msg || w.text || JSON.stringify(w)); }).length, 1);
});

part('no summoner, no eidolon', function () {
  eq('a fighter', ei(who(0, { form: 'biped' })), null);
  eq('no form yet: points only', [ei(who(2, null)).pool, ei(who(2, null)).form], [4, '']);
  eq('a chosen form is work to keep', E.hasBuildWork(who(1, { form: 'biped' })), true);
});

part('print', function () {
  const ch = who(5, { form: 'biped', name: 'Fang', evolutions: [evo('Skilled', 'Perception')] });
  const html = SH.html(ch, E.derive(ch));
  eq('the sheet prints it', ['Eidolon: Fang', 'claws', 'Skilled (Perception)'].map(function (t) { return html.indexOf(t) >= 0; }), [true, true, true]);
  const f = who(0, { form: 'biped', name: 'Fang' });
  eq('not without summoner levels', SH.html(f, E.derive(f)).indexOf('Eidolon: Fang'), -1);
});

console.log('\nEidolon tests\n  pass ' + pass + '   fail ' + fails.length);
fails.forEach(function (f) { console.log('  FAIL ' + f); });
process.exit(fails.length ? 1 : 0);
