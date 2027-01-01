/* Pathfinder 1E Character Builder — the rules text a player reads is whole.  Run:  node text_tests.js
   --mutate=cut shortens every text as the old importer did, and --mutate=flat runs the paragraphs
   together: each must fail. */
global.window = {};
['core', 'classes', 'choices', 'equipment', 'feats', 'feats_extra', 'spells', 'magic_import', 'traits', 'companions', 'archetypes'].forEach(function (f) { require('./js/data/' + f + '.js'); });
require('./js/engine.js');
require('./js/sheet.js');
const PF = global.window.PF, D = PF.DATA, E = PF.ENGINE, SH = PF.SHEET;
const MUT = (process.argv.find(function (a) { return a.indexOf('--mutate=') === 0; }) || '').split('=')[1];

let pass = 0, fail = 0;
const ok = function (label, cond) { if (cond) pass++; else { fail++; console.log('  FAIL ' + label); } };

/* every piece of book text, with where it is */
const all = [];
Object.keys(D.CHOICES).forEach(function (list) {
  D.CHOICES[list].forEach(function (o) { all.push([list + ' ' + o.name, o]); });
});
D.ARCHETYPES.forEach(function (a) {
  all.push([a.name, a]);
  a.features.forEach(function (f) { all.push([a.name + ' / ' + f.name, f]); });
});
all.forEach(function (x) {
  if (MUT === 'cut' && x[1].text.length > 220) x[1].text = x[1].text.slice(0, 220) + ' …';
  if (MUT === 'flat') x[1].text = x[1].text.replace(/\n/g, ' ');
});
const text = function (list, name) {
  const o = D.CHOICES[list].filter(function (y) { return y.name === name; })[0];
  return o ? o.text : '';
};
const lines = function (list, name) { return text(list, name).split('\n'); };
const line = function (list, name, start) {
  return lines(list, name).filter(function (l) { return l.indexOf(start) === 0; })[0] || '';
};

const shortened = all.filter(function (x) { return / …/.test(x[1].text); }).map(function (x) { return x[0]; });
ok('no text is shortened (' + shortened.length + ': ' + shortened.slice(0, 3).join(', ') + ')', !shortened.length);

/* the powers each bloodline grants by 7th level, in the book's order */
const POWERS = {
  Aberrant: ['Acidic Ray', 'Long Limbs'], Abyssal: ['Claws', 'Demon Resistances'], Aquatic: ['Dehydrating Touch', 'Aquatic Adaptation'],
  Arcane: ['Arcane Bond', 'Metamagic Adept'], Boreal: ['Cold Steel', 'Icewalker'], Celestial: ['Heavenly Fire', 'Celestial Resistances'],
  'Deep Earth': ['Tremor', 'Rockseer'], Destined: ['Touch of Destiny', 'Fated'], Draconic: ['Claws', 'Dragon Resistances'],
  Dreamspun: ['Lullaby', 'Combat Precognition'], Elemental: ['Elemental Ray', 'Elemental Resistance'],
  Fey: ['Laughing Touch', 'Woodland Stride'], Infernal: ['Corrupting Touch', 'Infernal Resistances'],
  Protean: ['Protoplasm', 'Protean Resistances'], Serpentine: ['Serpent\'s Fang', 'Serpentfriend'],
  Shadow: ['Shadowstrike', 'Nighteye'], Starsoul: ['Minute Meteors', 'Voidwalker'], Stormborn: ['Thunderstaff', 'Stormchild'],
  Undead: ['Grave Touch', 'Death\'s Gift'], Verdant: ['Tanglevine', 'Photosynthesis']
};
ok('there are twenty bloodlines', D.CHOICES.bloodline.length === 20 && Object.keys(POWERS).length === 20);
D.CHOICES.bloodline.forEach(function (o) {
  ['Class skill: ', 'Bonus spells: ', 'Bonus feats: ', 'Arcana: '].concat((POWERS[o.name] || []).map(function (p) {
    return p + ': ';
  })).forEach(function (start) {
    const l = line('bloodline', o.name, start);
    ok(o.name + ' has ' + start + 'on its own line, whole', l.length > start.length && /[.)”"]$/.test(l.trim()));
  });
});
ok('powers above 7th level are still left out',
  !line('bloodline', 'Abyssal', 'Strength of the Abyss') && !line('bloodline', 'Undead', 'Grasp of the Dead'));
ok('Abyssal claws are read to the end', /1d4 points of damage each.*Charisma modifier/.test(line('bloodline', 'Abyssal', 'Claws: ')));
ok('bonus spells go to the last one', /wish \(19th\)\.$/.test(line('bloodline', 'Draconic', 'Bonus spells: ')));
ok('Necromancy has Grave Touch', !!line('school', 'Necromancy', 'Grave Touch: '));
ok('the dragon table is one row to a line', lines('bloodline', 'Draconic').indexOf('Black — Acid — 60-foot line') > 0
  && lines('bloodline', 'Draconic').indexOf('Silver — Cold — 30-foot cone') > 0);
ok('the disguise table is there', lines('rogueTalent', 'Quick Disguise').indexOf('Minor details only — 1 full-round action') > 0);
ok('an order has its edicts and every ability', !!line('order', 'Cockatrice', 'Edicts: ') && !!line('order', 'Cockatrice', 'Braggart: '));
ok('a patron goes to 18th level', /18th—shapechange\.$/.test(text('patron', 'Agility')));
const tricks = D.ARCHETYPES.filter(function (a) { return a.name === 'Skirmisher'; })[0]
  .features.filter(function (f) { return f.name === 'Hunter\'s Tricks'; })[0].text;
ok('the skirmisher\'s tricks are listed', /\nAiding Attack: /.test(tricks) && /\nVengeance Strike: /.test(tricks));

/* engine.js reads the spells back out of the domain text */
D.CHOICES.domain.forEach(function (o) {
  const ch = E.blankCharacter();
  Object.assign(ch, { levels: [{ cls: 'Cleric', n: 7 }], choices: { 'Cleric|domain|1|0': o.name } });
  const got = (E.clericDomains(ch) || { spells: [] }).spells;
  ok(o.name + ' domain still gives spells of levels 1 to 4',
    got.map(function (s) { return s.level; }).join() === '1,2,3,4'
    && got.every(function (s) { return s.name.length > 2 && !/[,\n—]/.test(s.name); }));
});

/* the printed sheet keeps the paragraphs */
const sorc = E.blankCharacter();
Object.assign(sorc, { levels: [{ cls: 'Sorcerer', n: 7 }], choices: { 'Sorcerer|bloodline|1|0': 'Undead' } });
const html = SH.html(sorc, E.derive(sorc));
ok('the sheet puts each power in its own entry', /<b>Grave Touch<\/b> <i>[^<]*<\/i><div class="sh-text"><div>[^<]+<\/div><\/div>/.test(html)
  && /<div><b>Bonus feats:<\/b> [^<]+<\/div>/.test(html));
ok('a long entry may break across pages', /class="sh-entry sh-long"><b>Bloodline: Undead/.test(html));

console.log('\nText tests\n  pass ' + pass + '   fail ' + fail);
process.exit(fail ? 1 : 0);
