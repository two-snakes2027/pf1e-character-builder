/* Pathfinder 1E Character Builder — the sorcerer's bloodline bonus spells and feat, Eschew
   Materials and arcane bond.  Run:  node sorcerer_tests.js
   Expected values are taken by hand from the class and bloodline text, not read back from the
   engine. --mutate=nosubs|nospells|noslot|nobond|noeschew each break one rule and must fail. */
'use strict';
global.window = {};
['core', 'classes', 'choices', 'equipment', 'feats', 'feats_extra', 'spells', 'spells_extra', 'magic_import', 'traits', 'companions', 'archetypes'].forEach(function (f) { require('./js/data/' + f + '.js'); });
require('./js/engine.js');
require('./js/sheet.js');
require('./js/storage.js');
const PF = global.window.PF, E = PF.ENGINE, SH = PF.SHEET, D = PF.DATA;
const MUT = (process.argv.find(function (a) { return a.indexOf('--mutate=') === 0; }) || '').split('=')[1];
if (MUT === 'nosubs') E.BONUS_SUBSTITUTES = {};
if (MUT === 'nospells') E.bonusSpells = function () { return []; };
if (MUT === 'noslot') E.bloodlineSlots = function () { return 0; };
if (MUT === 'nobond') {
  const o = E.choiceSlots;
  E.choiceSlots = function (ch) { return o(ch).filter(function (s) { return !(s.cls === 'Sorcerer' && s.list === 'arcaneBond'); }); };
}
if (MUT === 'noeschew') delete D.CLASS_BY_NAME.Sorcerer.grants;

let pass = 0; const fails = [];
const eq = function (label, a, b) {
  if (JSON.stringify(a) === JSON.stringify(b)) pass++;
  else fails.push(label + ': expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a));
};
const part = function (label, fn) { try { fn(); } catch (err) { fails.push(label + ': ' + err.message); } };

const who = function (cls, n, more) {
  const ch = E.blankCharacter();
  Object.assign(ch, { name: 'U', race: 'Human', levels: [{ cls: cls, n: n }] }, more || {});
  ch.abilities.house = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  Object.assign(ch.abilities.base, { cha: 16 });
  E.syncTrack(ch);
  return ch;
};
const BLOOD = 'Sorcerer|bloodline|1|0', BOND = 'Sorcerer|arcaneBond|1|0';
const sorc = function (blood, n, more, picks) {
  const choices = Object.assign({}, picks || {});
  if (blood) choices[BLOOD] = blood;
  return who('Sorcerer', n, Object.assign({ choices: choices }, more || {}));
};
const der = function (ch) { return E.derive(ch); };
const page = function (ch) { return SH.html(ch, E.derive(ch)); };
const has = function (html, text) { return html.indexOf(text) >= 0; };
const warned = function (ch, re) { return der(ch).warnings.some(function (w) { return re.test(w.msg); }); };
const names = function (ch) { return E.bonusSpells(ch).map(function (b) { return b.name; }); };
const texts = function (ch) { return E.bonusSpells(ch).map(E.bonusSpellText); };

/* --------------------------------------------------------------- bonus spells */
part('levels', function () {
  eq('none at 2nd', names(sorc('Undead', 2)), []);
  eq('the first at 3rd', names(sorc('Undead', 3)), ['Chill Touch']);
  eq('still one at 4th', names(sorc('Undead', 4)), ['Chill Touch']);
  eq('the second at 5th', names(sorc('Undead', 5)), ['Chill Touch', 'False Life']);
  eq('the third at 7th', names(sorc('Undead', 7)), ['Chill Touch', 'False Life', 'Vampiric Touch']);
  eq('at spell levels 1, 2 and 3', E.bonusSpells(sorc('Undead', 7)).map(function (b) { return b.level; }), [1, 2, 3]);
  eq('none without a bloodline', names(sorc('', 7)), []);
  eq('none for a wizard, whatever is stored', names(who('Wizard', 7, { choices: { 'Sorcerer|bloodline|1|0': 'Undead' } })), []);
  eq('every bloodline has all three by 7th', D.CHOICES.bloodline.filter(function (b) {
    return names(sorc(b.name, 7)).length !== 3;
  }).map(function (b) { return b.name; }), []);
  eq('and none of them is a banned spell', D.CHOICES.bloodline.filter(function (b) {
    return names(sorc(b.name, 7)).some(E.isBanned);
  }).map(function (b) { return b.name; }), []);
});

part('substitutes', function () {
  eq('arcane', texts(sorc('Arcane', 7)), ['1st Comprehend Languages (in place of Identify)',
    '2nd Blur (in place of Invisibility)', '3rd Dispel Magic']);
  eq('draconic', texts(sorc('Draconic', 7))[2], '3rd Haste (in place of Fly)');
  eq('it is on the casting card', der(sorc('Arcane', 5)).casting[0].bonusSpells.map(function (b) { return b.name; }),
    ['Comprehend Languages', 'Blur']);
  const html = page(sorc('Arcane', 7));
  eq('and on the sheet', has(html, 'Bloodline spells, known free') && has(html, 'Blur (in place of Invisibility)'), true);
  eq('with the spell text', has(html, E.findSpell('Comprehend Languages').desc.slice(0, 30)), true);
});

part('elemental', function () {
  const air = function (el) { return texts(sorc('Elemental', 7, {}, { 'Sorcerer|element|1|0': el })); };
  eq('water turns the fire spells to cold', air('Water'), ['1st Burning Hands (cold in place of fire)',
    '2nd Scorching Ray (cold in place of fire)', '3rd Protection from Energy']);
  eq('fire changes nothing', air('Fire')[0], '1st Burning Hands');
});

/* --------------------------------------------------------------- spells known */
/* Sorcerer 3 knows three 1st-level spells, sorcerer 2 two (CRB table). */
const knows = function (blood, n, list) { return sorc(blood, n, { spells: { known: list, prepared: {} } }); };
const over = function (ch) {
  return E.spellsKnownOver(ch, der(ch).casting).map(function (o) { return [o.level, o.have, o.allowed]; });
};
const three = ['Magic Missile', 'Shield', 'Mage Armor'];
part('spells known', function () {
  eq('a bonus spell typed in as known takes no place', over(knows('Arcane', 3, three.concat('Comprehend Languages'))), []);
  eq('and is not counted in what is chosen', E.spellBudget(knows('Arcane', 3, three.concat('Comprehend Languages')),
    der(knows('Arcane', 3, [])).casting)[0].known.filter(function (k) { return k.level === 1; })[0].have, 3);
  eq('another bloodline counts it', over(knows('Undead', 3, three.concat('Comprehend Languages'))), [[1, 4, 3]]);
  eq('before the level it is gained it counts', over(knows('Arcane', 2, ['Magic Missile', 'Shield', 'Comprehend Languages'])), [[1, 3, 2]]);
  eq('a saved pick is kept', knows('Arcane', 3, three).spells.known, three);
  eq('an unknown spell name does not stop the sheet', has(page(knows('Arcane', 3, ['No Such Spell'])), 'No Such Spell'), true);
});

/* --------------------------------------------------------------- Eschew Materials */
part('eschew materials', function () {
  eq('free from 1st', E.grantedBy(sorc('Arcane', 1), 'Eschew Materials'), 'Sorcerer');
  eq('not for a wizard', E.grantedBy(who('Wizard', 5), 'Eschew Materials'), '');
  eq('it takes no slot', E.featsEarned(sorc('Arcane', 1)), 2);
  eq('and is not offered again', E.featBlock(sorc('Arcane', 1), der(sorc('Arcane', 1)), 'Eschew Materials') !== '', true);
  eq('on the sheet', has(page(sorc('Arcane', 1)), 'free Sorcerer feat'), true);
  const old = sorc('Arcane', 3, { feats: [{ name: 'Eschew Materials', choice: '' }] });
  eq('a saved pick of it stays, with a note', [old.feats.length, warned(old, /already a free Sorcerer feat/)], [1, true]);
});

/* --------------------------------------------------------------- bloodline feat */
const feats = function (list) { return list.map(function (f) { const p = f.split('/'); return { name: p[0], choice: p[1] || '' }; }); };
const with7 = function (blood, list) { return sorc(blood, 7, { feats: feats(list) }); };
const split = function (ch) { return E.featSplit(ch, der(ch)); };
const ordinary = ['Toughness', 'Alertness', 'Great Fortitude', 'Lightning Reflexes', 'Athletic'];
const NEEDS_SLOT = /bloodline slot takes that bloodline/;
part('bloodline feat', function () {
  eq('no slot at 6th', split(sorc('Arcane', 6)).blood, 0);
  eq('one at 7th', split(sorc('Arcane', 7)).blood, 1);
  eq('none without a bloodline', split(sorc('', 7)).blood, 0);
  eq('six feats earned: four by level and race, plus this one', E.featsEarned(sorc('Arcane', 7)), 6);
  eq('the arcane list', E.bloodlineFeats(sorc('Arcane', 7)).map(function (f) { return f.name; }), ['Combat Casting',
    'Improved Counterspell', 'Improved Initiative', 'Iron Will', 'Scribe Scroll', 'Skill Focus', 'Spell Focus', 'Still Spell']);
  eq('a listed feat sits in it', split(with7('Arcane', ['Iron Will'])).bloodAt, 0);
  eq('an unlisted one does not', split(with7('Arcane', ['Toughness'])).bloodAt, -1);
  eq('the one that is not a combat feat is seated first', split(with7('Arcane', ['Improved Initiative', 'Iron Will'])).bloodAt, 1);
  eq('Skill Focus in the named skill', split(with7('Arcane', ['Skill Focus/Knowledge (arcana)'])).bloodAt, 0);
  eq('not in another skill', split(with7('Arcane', ['Skill Focus/Perception'])).bloodAt, -1);
  eq('Skill Focus in Craft, any kind', split(with7('Protean', ['Skill Focus/Craft (alchemy)'])).bloodAt, 0);
  eq('the list uses the builder\'s feat name', E.bloodlineFeats(sorc('Fey', 7)).some(function (f) { return f.name === 'Point-Blank Shot'; }), true);
  eq('and Point-Blank Shot sits in it', split(with7('Fey', ['Point-Blank Shot'])).bloodAt, 0);
  eq('six unlisted feats: one has no slot', warned(with7('Arcane', ordinary.concat('Endurance')), NEEDS_SLOT), true);
  eq('five and a listed one fit', warned(with7('Arcane', ordinary.concat('Iron Will')), NEEDS_SLOT), false);
  eq('prerequisites still apply', E.featBlock(with7('Arcane', []), der(with7('Arcane', [])), 'Improved Counterspell') === '', true);
  eq('the sheet prints the list', has(page(with7('Arcane', [])), 'Improved Counterspell, Improved Initiative, Iron Will'), true);
});

/* --------------------------------------------------------------- arcane bond */
const bondSlots = function (ch) { return E.choiceSlots(ch).filter(function (s) { return s.list === 'arcaneBond'; }); };
const power = function (ch) { return E.powers(ch, der(ch)).filter(function (p) { return p.name === 'Arcane Bond'; })[0]; };
part('arcane bond', function () {
  eq('asked of the arcane bloodline', bondSlots(sorc('Arcane', 1)).map(function (s) {
    return [s.key, s.options.map(function (o) { return o.name; })];
  }), [[BOND, ['Familiar', 'Bonded object']]]);
  eq('of no other', bondSlots(sorc('Undead', 7)).length, 0);
  const pet = sorc('Arcane', 7, {}, { 'Sorcerer|arcaneBond|1|0': 'Familiar' });
  const ring = sorc('Arcane', 7, {}, { 'Sorcerer|arcaneBond|1|0': 'Bonded object' });
  eq('a familiar has no spell a day', power(pet).uses, null);
  eq('a bonded object has one', power(ring).uses, 1);
  eq('the sheet names either', [has(page(pet), 'Arcane bond: Familiar'), has(page(ring), 'Arcane bond: Bonded object')], [true, true]);
  const need = function (ch) { return E.featPrereqProblems(ch, der(ch), { name: 'Improved Familiar', choice: '' }).join(' '); };
  eq('a familiar meets the feat\'s need', [/needs a familiar/.test(need(pet)), /needs a familiar/.test(need(ring))], [false, true]);
  PF.STORE.write(pet);
  eq('the pick survives being saved', bondSlots(PF.STORE.load(pet.id))[0].value, 'Familiar');
  eq('a wizard is asked as before', bondSlots(who('Wizard', 5)).map(function (s) { return s.key; }), ['Wizard|arcaneBond|1|0']);
  eq('and gets no bloodline spells', der(who('Wizard', 7)).casting[0].bonusSpells, []);
});

part('bloodline powers are named', function () {
  const ch = sorc('Elemental', 3, {}, { 'Sorcerer|element|1|0': 'Fire' });
  const feats = E.classDef(ch, 'Sorcerer').features.filter(function (f) { return f.name === 'Bloodline Power'; });
  const shown = feats.map(function (f) { return E.featureShown(ch, f, E.powers(ch, der(ch))); });
  eq('names', shown.map(function (s) { return s.name; }),
    ['Bloodline Power: Elemental Ray', 'Bloodline Power: Elemental Resistance']);
  eq('with the text', /ray deals 1d6 points of damage/.test((shown[0].found[0] || {}).text), true);
  const html = SH.html(ch, der(ch));
  eq('the print names it', html.indexOf('Bloodline Power: Elemental Ray') >= 0, true);
  eq('and no longer says only "first"', /First bloodline power/.test(html), false);
  const none = who('Sorcerer', 1);
  eq('no bloodline says where to pick', E.featureShown(none, feats[0], []).text,
    'First bloodline power. Pick a bloodline under Class Choices to see it.');
});

fails.forEach(function (f) { console.log('  FAIL ' + f); });
console.log('\nSorcerer tests\n  pass ' + pass + '   fail ' + fails.length);
process.exit(fails.length ? 1 : 0);
