/* Two Snakes -> PF1E import tests.
   Runs against the REAL two_snakes_data.json when it is present (it is gitignored and carries
   secrets, so nothing from it is ever printed here beyond character names and derived counts),
   and against a small built-in fixture otherwise, so the suite still runs anywhere.

   node import_tests.js
   node import_tests.js --mutate=<name>    to prove a check can fail */
const fs = require('fs'), path = require('path');
global.window = {};
['core', 'classes', 'equipment', 'feats', 'spells', 'magic_import', 'lost_items'].forEach(function (f) { require('./js/data/' + f + '.js'); });
require('./js/engine.js');
require('./js/import_twosnakes.js');
const PF = global.window.PF, E = PF.ENGINE, I = PF.IMPORT, D = PF.DATA;

const mutArg = process.argv.find(function (a) { return a.indexOf('--mutate=') === 0; });
const _magicMut = process.argv.indexOf('--mutate=nomagic') >= 0;
if (_magicMut) {
  /* Empty the curated table. Every routing assertion below must fail — if they still pass, they
     are testing nothing and a magical item would be silently filed as gear again. */
  global.window.PF.DATA.IMPORT_MAGIC = {};
}
const MUT = mutArg ? mutArg.split('=')[1] : null;
if (MUT === 'nostats') {   /* the old behaviour: leave every score at 10 */
  const o = I.toCharacter;
  I.toCharacter = function (rec) {
    const ch = o(rec);
    ch.abilities.base = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
    return ch;
  };
}
if (MUT === 'noskillranks') {
  const o = I.toCharacter;
  I.toCharacter = function (rec) { const ch = o(rec); ch.skills = {}; return ch; };
}
if (MUT === 'notseized') {
  const o = I.toCharacter;
  I.toCharacter = function (rec) {
    const ch = o(rec);
    ch.items.forEach(function (i) { i.name = i.name.replace(/ \(seized\)$/, ''); i.seized = false; });
    ch.weapons.forEach(function (w) { w.seized = false; });
    return ch;
  };
}
if (MUT === 'nospells') {
  const o = I.toCharacter;
  I.toCharacter = function (rec) { const ch = o(rec); ch.spells.known = []; return ch; };
}
if (MUT === 'dropgear') {
  const o = I.toCharacter;
  I.toCharacter = function (rec) { const ch = o(rec); ch.items = []; ch.weapons = []; return ch; };
}
if (MUT === 'dropard') {
  const o = I.toCharacter;
  I.toCharacter = function (rec) { const ch = o(rec); ch.arduin = null; return ch; };
}
if (MUT === 'weaponmatch') { I.matchWeapon = function () { return null; }; }

let pass = 0, fail = 0; const failures = [];
function ok(label, cond, detail) {
  if (cond) pass++; else { fail++; failures.push(label + (detail ? '\n     ' + detail : '')); }
}
function eq(label, a, b) { ok(label, JSON.stringify(a) === JSON.stringify(b), 'expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a)); }

/* ------------------------------------------------------------------ fixture */
const FIXTURE = {
  'ts_char:fixture': {
    status: 'captured', encounterCount: 12,
    charData: {
      name: 'Fixture Druid', cls: 'Druid', land: 'Hyrkania', landd: 'Grass and horses.',
      god: 'Erlik', godd: 'The bright one.', trade: 'Herdsman', alignment: 'True Neutral',
      gender: 'female', turnNo: 40, placesVisited: ['a', 'b'],
      stats: { str: 18, con: 14, dex: 12, int: 16, wis: 17, chr: 12, luck: 8 },
      sheet: {
        hp: 10, maxHp: 10, ac: 11, bab: 0, fort: 4, ref: 1, will: 5, init: 1,
        skills: ['Survival', 'Perception', 'Knowledge (Nature)', 'Heal', 'Track', 'Ride', 'Stealth'],
        spells: ['Entangle', 'Obscuring Mist'],
        /* Two Snakes writes its own flavour text for spells. It differs from the PF1E rules
           and must never reach the builder — names only, details from the rulebook data. */
        spellDescs: {
          'Entangle': 'TWOSNAKES FLAVOUR: the grass itself hates them, and closes like a fist.',
          'Obscuring Mist': 'TWOSNAKES FLAVOUR: a cold breath rolls off the river and blinds all.'
        },
        classFeature: 'Wild Empathy — can calm a beast others could not approach',
        wealth: { cp: 3, sp: 6, gp: 0, pp: 0 },
        arduin: {
          title: 'Mountain Man', chartKey: 'HolyMan', roll: 17,
          text: 'The mountains were always your home. +2 to Str, Toughness free, climb is a class skill.',
          mods: { str: 2 }
        }
      },
      inv: [
        { name: 'wooden-hafted sickle', desc: 'Curved iron blade on a carved oak handle.' },
        { name: 'belt knife', desc: 'Plain iron knife.' },
        { name: 'rough-spun green robes', desc: 'Wool dyed with weld and woad.' },
        { name: 'waterskin', desc: 'Cured hide flask.' }
      ]
    }
  }
};

/* ------------------------------------------------------------------ fixture checks */
(function () {
  const roster = I.extractRoster(FIXTURE);
  eq('fixture roster length', roster.length, 1);
  eq('fixture roster key is the full data key', roster[0].key, 'ts_char:fixture');
  eq('fixture player parsed from the key', roster[0].player, 'fixture');
  eq('a ts_char record is the current slot', roster[0].slot, 'current');
  eq('a ts_char record is not archived', roster[0].archived, false);
  eq('fixture roster name', roster[0].name, 'Fixture Druid');

  const ch = I.toCharacter(roster[0]);

  /* identity carried */
  eq('name carried', ch.name, 'Fixture Druid');
  eq('gender carried', ch.gender, 'female');
  eq('homeland carried', ch.homeland, 'Hyrkania');
  eq('deity carried', ch.deity, 'Erlik');
  eq('alignment carried', ch.alignment, 'True Neutral');
  eq('race is forced to Human', ch.race, 'Human');
  eq('class seeded at 1 level', ch.levels, [{ cls: 'Druid', n: 1 }]);

  /* Ability scores ARE imported (owner, 2026-09-09). chr -> cha; luck has no PF1E home. */
  /* The stored STR 18 already holds this fixture's Arduin +2 (2026-12-23), so the box gets 16. */
  eq('pregame ability scores become the base scores', ch.abilities.base,
    { str: 16, dex: 12, con: 14, int: 16, wis: 17, cha: 12 });
  ok('pregame stats also kept as reference', ch.twoSnakes.pregameStats.str === 18
    && ch.twoSnakes.pregameStats.cha === 12, 'chr should map to cha');
  eq('luck has no PF1E home but is retained for reference', ch.twoSnakes.pregameStats.luck, 8);
  ok('luck never leaks into an ability score',
    Object.keys(ch.abilities.base).indexOf('luck') < 0
    && Object.values(ch.abilities.base).indexOf(8) < 0);

  /* REVERSED 2026-09-10. This used to assert the opposite — that the rules check reported how
     far over a 20-point budget the imported line sat, so the player knew what to trim. The owner
     retired point buy: the pregame scores come across as rolled and stay that way, so an import
     must now produce NO point-buy comment at all. Measured before the change: 32 of the 38 live
     characters drew the over-budget warning. */
  const dImp = E.derive(ch);
  ok('an imported sheet draws no point-buy comment',
    !dImp.warnings.some(function (w) { return /over budget|point buy|7-18/i.test(w.msg); }),
    JSON.stringify(dImp.warnings.map(function (w) { return w.msg; })));
  /* 18 stored (Arduin included) + 2 wheel = 20; CON 14 + 2 wheel = 16. */
  ok('the house +2/+2 and the Arduin both stack on top of the imported scores',
    dImp.abilities.str === 20 && dImp.abilities.con === 16,
    'str ' + dImp.abilities.str + ' con ' + dImp.abilities.con);

  /* Full health stays blank, so it follows the derived maximum; an injury carries across. */
  eq('a full-health character imports with no typed current hp', ch.hp.current, null);
  eq('and so reads as full', E.derive(ch).hp.current, E.derive(ch).hp.max);
  (function () {
    const hurt = JSON.parse(JSON.stringify(FIXTURE['ts_char:fixture']));
    hurt.charData.sheet.hp = 6;                                  /* 4 damage of 10 */
    const h = I.toCharacter(I.extractRoster({ 'ts_char:h': hurt })[0]);
    eq('an injured character keeps the same damage', E.derive(h).hp.max - h.hp.current, 4);
    E.levelUp(h, { cls: 'Druid' });
    eq('and still has it after a level', E.derive(h).hp.max - h.hp.current, 4);
    E.undoLevel(h);
    eq('undo puts current hp back', E.derive(h).hp.max - h.hp.current, 4);
  })();
  (function () {
    /* Hakim's shape: eight pregame skills, 4 + 1 INT + 1 human = 6 ranks at 1st level. */
    const eight = JSON.parse(JSON.stringify(FIXTURE['ts_char:fixture']));
    eight.charData.stats.int = 13;
    eight.charData.sheet.arduin = null;
    eight.charData.sheet.skills = ['Survival', 'Perception', 'Knowledge (Nature)', 'Heal', 'Swim',
      'Profession (Sailor)', 'Handle Animal', 'Ride'];
    const h = I.toCharacter(I.extractRoster({ 'ts_char:e': eight })[0]);
    eq('a specialty in brackets is still the skill', (h.skills.Profession || {}).ranks, 1);
    eq('nothing is left unmatched', h.twoSnakes.unmatchedSkills, []);
    ok('the specialty is kept in the background', /Profession \(Sailor\)/.test(h.notes.background), h.notes.background);
    let b = E.skillRankBudget(h);
    eq('the extra pregame ranks are free', [b.spent, b.total, b.left, b.free], [8, 8, 0, 2]);
    E.levelUp(h, { cls: 'Druid' });
    b = E.skillRankBudget(h);
    eq('a level adds its normal ranks on top', b.left, 6);
    h.levels = [{ cls: 'Rogue', n: 1 }]; h.track = [];
    b = E.skillRankBudget(h);
    eq('a class that pays for all eight gets none free', [b.free, b.left], [0, 2]);
    /* a sheet saved before the fix has seven ranks and no Profession */
    delete h.skills.Profession;
    h.twoSnakes.skillHints = h.twoSnakes.skillHints.filter(function (x) { return x !== 'Profession'; });
    h.levels = [{ cls: 'Druid', n: 1 }]; h.track = [];
    eq('an earlier import stops reading over budget', E.skillRankBudget(h).left, 0);
    const msg = I.describeImport(h);
    ok('the message names the wheel bump', /plus \+2 STR and \+2 CON/.test(msg), msg);
    ok('and does not say the scores are unchanged', !/exactly as they were rolled|only change/.test(msg), msg);
  })();
  (function () {
    /* A run that ended in death recorded 0 hp. The rebuilt character must not open dead. */
    const dead = JSON.parse(JSON.stringify(FIXTURE['ts_char:fixture']));
    dead.charData.sheet.hp = 0; dead.status = 'dead';
    const dch = I.toCharacter(I.extractRoster({ 'ts_char:d': dead })[0]);
    eq('a dead run does not import 0 current hp', dch.hp.current, null);
    ok('and the derived sheet gives it full hit points', E.derive(dch).hp.current > 0);
    const neg = JSON.parse(JSON.stringify(FIXTURE['ts_char:fixture']));
    neg.charData.sheet.hp = -4;
    eq('negative hp is ignored too', I.toCharacter(I.extractRoster({ 'ts_char:n': neg })[0]).hp.current, null);
  })();

  /* Known spells become real entries so each can show its own summary. */
  ok('known spells are imported as entries', ch.spells.known.length === 2,
    JSON.stringify(ch.spells.known));
  ok('Entangle matched the Core data', ch.spells.known.indexOf('Entangle') >= 0);
  ok('Obscuring Mist matched the Core data', ch.spells.known.indexOf('Obscuring Mist') >= 0);
  /* NAMES ONLY. The pregame's own spell prose is different from the Pathfinder rules, so
     nothing from spellDescs may survive the import — the summary must come from D.SPELLS. */
  ok('no Two Snakes spell flavour text rides along with the import',
    !/TWOSNAKES FLAVOUR/.test(JSON.stringify(ch)),
    'pregame spell prose leaked into the imported character');
  ok('imported spells are plain names, not objects',
    ch.spells.known.every(function (x) { return typeof x === 'string'; }),
    JSON.stringify(ch.spells.known));
  (function () {
    const ent = D.SPELL_BY_NAME['Entangle'];
    ok('the displayed detail comes from the Pathfinder data', !!ent && ent.save === 'Reflex partial'
      && ent.rng === 'Long' && ent.dur === '1 min./lvl (D)',
      ent ? [ent.save, ent.rng, ent.dur].join(' | ') : 'Entangle missing from the spell data');
  })();
  ok('every imported spell that matched has a summary to show',
    ch.spells.known.every(function (n) {
      const def = D.SPELL_BY_NAME[n];
      return !def || (def.save && def.rng && def.dur && def.ct && def.comp);
    }));
  eq('house +2/+2 bump is present', { str: ch.abilities.house.str, con: ch.abilities.house.con }, { str: 2, con: 2 });

  /* named gear kept, weapons recognised */
  const weaponNames = ch.weapons.map(function (w) { return w.name; });
  ok('sickle recognised as a weapon', weaponNames.indexOf('Sickle') >= 0, 'got ' + JSON.stringify(weaponNames));
  const itemNames = ch.items.map(function (i) { return i.name; });
  ok('robes kept as an item, marked seized',
    itemNames.indexOf('rough-spun green robes (seized)') >= 0, JSON.stringify(itemNames));
  ok('waterskin kept as an item, marked seized',
    itemNames.indexOf('waterskin (seized)') >= 0, JSON.stringify(itemNames));
  ok('gear descriptions survive as notes',
    ch.items.some(function (i) { return /Wool dyed/.test(i.note); }));
  eq('nothing from the pregame inventory is lost',
    ch.weapons.length + ch.items.length, 4);

  /* arduin */
  ok('arduin carried', !!ch.arduin && ch.arduin.title === 'Mountain Man');
  eq('arduin roll carried', ch.arduin ? ch.arduin.roll : null, 17);
  eq('arduin mods carried', ch.arduin ? ch.arduin.mods : null, { str: 2 });

  /* the arduin STR +2 must actually reach the derived sheet */
  const d = E.derive(ch);
  eq('arduin +2 STR is on the sheet once', d.abilities.str, 16 /* base */ + 2 /* house */ + 2 /* arduin */);

  /* coin */
  eq('coin carried', ch.wealth, { pp: 0, gp: 0, sp: 6, cp: 3 });

  /* Every pregame skill earns exactly one rank (owner). */
  const spent = Object.keys(ch.skills).reduce(function (s, k) { return s + ch.skills[k].ranks; }, 0);
  eq('each pregame skill earns one rank', spent, ch.twoSnakes.skillHints.length);
  ok('every rank is exactly 1, never more',
    Object.keys(ch.skills).every(function (k) { return ch.skills[k].ranks === 1; }),
    JSON.stringify(ch.skills));
  ok('a mapped skill actually has its rank', (ch.skills['Survival'] || {}).ranks === 1,
    'Track should have become one rank of Survival');
  ok('only mapped skills get ranks',
    Object.keys(ch.skills).every(function (k) { return ch.twoSnakes.skillHints.indexOf(k) >= 0; }));
  (function () {
    /* One rank is inside the 1st-level cap, so the import is not instantly illegal there. */
    const dd = E.derive(ch);
    ok('no skill exceeds the rank cap on import',
      !dd.warnings.some(function (w) { return /the cap is your character level/.test(w.msg); }),
      JSON.stringify(dd.warnings.filter(function (w) { return /cap/.test(w.msg); }).map(function (w) { return w.msg; })));
    ok('a class skill with a rank gets its +3',
      dd.skills.some(function (sk) { return sk.ranks === 1 && sk.isClass && sk.classBonus === 3; }));
  })();

  /* Gear was taken when they were captured. */
  ok('every imported item is marked seized in its NAME',
    ch.items.every(function (i) { return / \(seized\)$/.test(i.name); }),
    JSON.stringify(ch.items.map(function (i) { return i.name; })));
  ok('every imported item carries the seized flag',
    ch.items.every(function (i) { return i.seized === true; }));
  ok('imported weapons are flagged seized too',
    ch.weapons.every(function (w) { return w.seized === true; }));
  ok('no seized weapon arrives equipped',
    ch.weapons.every(function (w) { return !w.equipped; }));
  ok('the note says what happened',
    ch.items.every(function (i) { return /Taken when captured/.test(i.note); }));
  ok('a weapon keeps its rulebook name so the rules still find it',
    ch.weapons.every(function (w) { return !/\(seized\)/.test(w.name); }),
    JSON.stringify(ch.weapons.map(function (w) { return w.name; })));
  ok('the seized flag survives derivation onto the weapon line',
    E.derive(ch).weapons.every(function (w) { return w.seized === true; }));
  ok('Knowledge (Nature) normalised to PF1E casing',
    ch.twoSnakes.skillHints.indexOf('Knowledge (nature)') >= 0, JSON.stringify(ch.twoSnakes.skillHints));
  ok('Track maps onto Survival', ch.twoSnakes.skillHints.indexOf('Survival') >= 0);
  ok('skill hints are deduplicated',
    ch.twoSnakes.skillHints.length === new Set(ch.twoSnakes.skillHints).size);

  /* pregame prose lands somewhere a player will read it */
  ok('background mentions the homeland', /Hyrkania/.test(ch.notes.background));
  ok('background mentions the trade', /Herdsman/.test(ch.notes.background));
  ok('background carries the three years', /THE THREE YEARS/.test(ch.notes.background));
  ok('class feature preserved as a special',
    ch.specials.some(function (s) { return /Wild Empathy/.test(s.text); }));
  ok('an unmatched spell name is still kept', I.matchSpell('Zzzz Not A Spell') === null);
  eq('a loosely written name still matches', I.matchSpell('cure light wounds'), 'Cure Light Wounds');
  eq('punctuation and case are tolerated', I.matchSpell('Mage-Armor'), 'Mage Armor');

  /* the imported character must survive derivation with no crash and be a valid shape */
  ok('derives without throwing', !!d && typeof d.ac.total === 'number');
  ok('warnings are produced, not exceptions', Array.isArray(d.warnings));
  eq('an imported character speaks Nemedian free',
    PF.ENGINE.freeLanguages ? PF.ENGINE.freeLanguages(ch).map(function (l) { return l.name; }) : null, ['Nemedian']);
})();

/* --------------------------------------------- archived characters (ts_hist) ------
   §2 has each player pick one of their CAPTURED characters. A captured run is normally
   already archived under ts_hist:<player>:<name>, so an import that read only ts_char:
   would hide most of what a player may actually choose from. */
(function () {
  const hist = JSON.parse(JSON.stringify(FIXTURE['ts_char:fixture']));
  hist.status = 'captured'; hist.encounterCount = 30;
  hist.charData.name = 'Archived Rogue'; hist.charData.cls = 'Rogue';
  const blob = {
    'ts_char:pat': FIXTURE['ts_char:fixture'],
    'ts_hist:pat:archived_rogue': hist,
    'ts_user:pat': { pin: 'should never appear' },
    'ts_world_lore': { entries: [] }
  };
  const roster = I.extractRoster(blob);
  eq('both key spaces are read', roster.length, 2);

  /* A captured character sits in ts_char AND ts_hist at the same time; it must be listed once. */
  const dupBlob = {
    'ts_char:pat': FIXTURE['ts_char:fixture'],
    'ts_hist:pat:fixture_druid': FIXTURE['ts_char:fixture']
  };
  const deduped = I.extractRoster(dupBlob);
  eq('a character in both key spaces is listed once', deduped.length, 1);
  eq('and it is the live slot that survives', deduped[0].slot, 'current');
  /* the same name under a DIFFERENT player is a different character */
  const twoPlayers = {
    'ts_char:pat': FIXTURE['ts_char:fixture'],
    'ts_char:sam': FIXTURE['ts_char:fixture']
  };
  eq('same name, different players, both kept', I.extractRoster(twoPlayers).length, 2);
  ok('the archived character is present',
    roster.some(function (r) { return r.name === 'Archived Rogue'; }),
    JSON.stringify(roster.map(function (r) { return r.name; })));
  const arch = roster.find(function (r) { return r.name === 'Archived Rogue'; });
  eq('archived flag set', arch.archived, true);
  eq('archived slot label', arch.slot, 'archived');
  eq('archived player parsed', arch.player, 'pat');
  eq('archived status carried', arch.status, 'captured');
  eq('the current slot sorts first', roster[0].slot, 'current');
  ok('non-character keys are ignored',
    !roster.some(function (r) { return /never appear/.test(JSON.stringify(r)); }));
  /* an archived record must build a character just like a current one */
  const ch = I.toCharacter(arch);
  eq('archived record still maps its class', ch.levels, [{ cls: 'Rogue', n: 1 }]);
  eq('archived record imports its scores too', ch.abilities.base.str, 16);
})();

/* --------------------------------------------- the live feed ---------------------
   fetchLive must go to the game's own /data/get with the session cookie and must not
   accept a payload from anywhere else. */
(function () {
  const calls = [];
  global.fetch = function (url, opts) {
    calls.push({ url: url, credentials: opts && opts.credentials });
    return Promise.resolve({
      ok: true, status: 200,
      json: function () { return Promise.resolve({ 'ts_char:pat': FIXTURE['ts_char:fixture'] }); }
    });
  };
  let result = null;
  I.fetchLive().then(function (r) { result = r; });
  /* resolve the microtask queue */
  return Promise.resolve().then(function () {}).then(function () {
    eq('fetchLive calls the game data endpoint', calls[0] && calls[0].url, '/data/get');
    eq('fetchLive sends the session cookie', calls[0] && calls[0].credentials, 'same-origin');
  });
})();

(function () {
  /* a 401 from the game is reported as an auth problem, not a generic failure */
  global.fetch = function () { return Promise.resolve({ ok: false, status: 401 }); };
  return I.fetchLive().then(function () {
    ok('401 should reject', false, 'it resolved instead');
  }, function (e) {
    eq('401 is surfaced as an auth error', e.code, 'AUTH');
  });
})();

/* ------------------------------------------------------------------ shape tolerance */
(function () {
  /* a bare charData */
  const bare = I.extractRoster(FIXTURE['ts_char:fixture'].charData);
  eq('accepts a bare charData', bare.length, 1);
  /* a single record */
  const one = I.extractRoster(FIXTURE['ts_char:fixture']);
  eq('accepts a single ts_char record', one.length, 1);
  /* string-encoded records, which is how the data file stores some of them */
  const strEncoded = { 'ts_char:x': JSON.stringify(FIXTURE['ts_char:fixture']) };
  eq('accepts string-encoded records', I.extractRoster(strEncoded).length, 1);
  /* junk */
  eq('junk yields nothing rather than throwing', I.extractRoster({ foo: 1 }).length, 0);
  eq('null yields nothing', I.extractRoster(null).length, 0);

  /* only captured characters are offered for import */
  const run = function (name, status) { return { status: status, charData: { name: name } }; };
  const mixed = {
    'ts_char:a': run('Active Al', 'active'), 'ts_hist:a:caught': run('Caught', 'captured'),
    'ts_hist:a:gone': run('Gone', 'dead'), 'ts_hist:a:old': run('No Status', undefined),
    'ts_char:b': run('Reused', 'active'), 'ts_hist:b:reused': run('Reused', 'captured')
  };
  const offered = I.extractRoster(mixed, { capturedOnly: MUT !== 'allstatus' });
  eq('only captured runs are offered, even under a reused name',
    offered.map(function (r) { return r.name + ':' + r.status; }).sort(), ['Caught:captured', 'Reused:captured']);
})();

/* ------------------------------------------------------------------ weapon matcher */
(function () {
  eq('plain longsword', I.matchWeapon('a fine longsword'), 'Longsword');
  eq('inverted name form', I.matchWeapon('a short sword, notched'), 'Sword, short');
  eq('sickle', I.matchWeapon('wooden-hafted sickle'), 'Sickle');
  eq('dagger', I.matchWeapon('bone-handled dagger'), 'Dagger');
  eq('non-weapon returns null', I.matchWeapon('rough-spun green robes'), null);
  eq('waterskin is not a weapon', I.matchWeapon('waterskin'), null);
  eq('"balanced" is not a lance', I.matchWeapon('plain balanced knife'), 'Dagger');
  eq('a plural still matches', I.matchWeapon('two daggers'), 'Dagger');
  eq('"hand axe" is a handaxe', I.matchWeapon('hand axe'), 'Handaxe');
  eq('other joined names', [I.matchWeapon('a great axe'), I.matchWeapon('short bow'), I.matchWeapon('great-sword'),
    I.matchWeapon('war hammer'), I.matchWeapon('quarter staff')], ['Greataxe', 'Shortbow', 'Greatsword', 'Warhammer', 'Quarterstaff']);
  eq('a short sword stays a short sword', I.matchWeapon('short sword'), 'Sword, short');
  /* owner's picks for the pregame's vague names */
  const picks = function (names) { return names.map(function (n) { return I.matchWeapon(n); }); };
  eq('a hunting bow is a shortbow', picks(['hunting bow', 'Old hunting-bow and arrows']), ['Shortbow', 'Shortbow']);
  eq('knives and dirks are daggers', picks(['belt knife', 'bone-handled hunting knife', 'two skinning knives', 'a black dirk', 'sheath knife', 'knife in a leather sheath']),
    ['Dagger', 'Dagger', 'Dagger', 'Dagger', 'Dagger', 'Dagger']);
  eq('a short heavy blade is a short sword', picks(['short heavy blade', 'a short, heavy blade']), ['Sword, short', 'Sword, short']);
  eq('what goes with a weapon stays gear', picks(['knife sheath', 'sheath for a dagger', 'dagger scabbard', 'knife sharpener', 'whetstone for knives',
    'sharpening stone', 'spare string for a hunting bow', 'arrows for a hunting bow', 'hunting bow string', 'set of knife sheaths', 'penknife']),
    [null, null, null, null, null, null, null, null, null, null, null]);
  const ard = function (title, text) {
    return I.toCharacter({ charData: { name: 'T', cls: 'Monk', sheet: { arduin: { title: title, text: text } } } }).arduin.text;
  };
  eq('a title run into the Arduin text is taken off', ard('Awesome Future', 'Awesome FutureYou have...'), 'You have...');
  eq('a sentence opening with the title stays', [ard('Awesome Future', 'Awesome Future awaits you.'), ard('Big Hands', 'Gain the feature.')],
    ['Awesome Future awaits you.', 'Gain the feature.']);
  eq('a real weapon still wins over a knife', picks(['spear with a knife lashed to it', 'sword and scabbard']), ['Spear', null]);
  const made = I.toCharacter({ charData: { name: 'T', cls: 'Rogue', inv: [{ name: 'bone-handled dagger' }] } });
  const bare = I.describeImport(made);
  ok('no Arduin is claimed when there is none',
    !/rolled Arduin/.test(bare) && /No Arduin ability is on record/.test(bare), bare);
  ok('no ability scores are claimed when there are none', /all start at 10/.test(bare), bare);
  const full = I.describeImport(I.toCharacter({ charData: { name: 'F', cls: 'Wizard', stats: { str: 12 },
    sheet: { hp: 5, spells: ['Magic Missile'], arduin: { title: 'X' } } } }));
  ok('everything that arrived is named',
    /Ability scores, current hit points, the rolled Arduin and 1 known spell came across/.test(full), full);
  ok('the pregame weapon name is kept in the note',
    /bone-handled dagger/.test((made.weapons[0] || {}).note || ''), JSON.stringify(made.weapons[0]));
})();

/* ------------------------------------------------------------------ MAGIC ITEM ROUTING

   Added 2026-09-10. Items the narrative identified as magical belong under Magic Items, not
   buried in Equipment & Gear. The verdicts come from a curated table (js/data/magic_import.js),
   not a pattern match — the pattern-match attempt is the reason test 4 below exists.

   Prove these can fail:  node import_tests.js --mutate=nomagic  */
(function () {
  const mkRec = function (charName, items) {
    return { status: 'active', encounterCount: 3, charData: {
      name: charName, cls: 'Fighter', land: 'Cimmeria', god: 'Crom', gender: 'male',
      stats: { str: 14, con: 12, dex: 12, int: 10, wis: 10, chr: 10 },
      sheet: { hp: 8, maxHp: 8, skills: [], spells: [] },
      inv: items
    } };
  };

  /* 1. A demonstrated magical object leaves the gear list entirely. */
  const hakim = I.toCharacter(mkRec('Hakim', [
    { name: 'tarnished iron diadem', desc: 'A seamless band of tarnished iron, cold to the touch.' },
    { name: 'waterskin', desc: 'Cured hide flask.' }
  ]));
  ok('a narrative-identified magic item goes to Magic Items',
    hakim.magic.some(function (m) { return /tarnished iron diadem/.test(m.name); }),
    JSON.stringify(hakim.magic.map(function (m) { return m.name; })));
  ok('and does NOT also sit in gear',
    !hakim.items.some(function (i) { return /tarnished iron diadem/.test(i.name); }),
    JSON.stringify(hakim.items.map(function (i) { return i.name; })));
  ok('an ordinary item beside it is untouched',
    hakim.items.some(function (i) { return /waterskin/.test(i.name); }));

  /* 2. The Effect column has something to say: what it did, and what it costs. */
  const diadem = hakim.magic.find(function (m) { return /diadem/.test(m.name); }) || { note: '' };
  ok('the note describes what the story showed it doing',
    /animate|cold|corpse|crown/i.test(diadem.note), diadem.note.slice(0, 90));
  ok('the note carries the drawback', /Drawback:/.test(diadem.note), diadem.note.slice(0, 90));
  ok('the seized provenance survives the move', /Taken when captured/.test(diadem.note));

  /* 3. Uncertain is labelled as uncertain rather than asserted. */
  const mel = I.toCharacter(mkRec('Mel the Swell', [{ name: 'jade cylinder', desc: '' }]));
  const jade = mel.magic.find(function (m) { return /jade cylinder/.test(m.name); }) || { note: '' };
  ok('an uncertain item still surfaces under Magic Items', !!mel.magic.length);
  ok('and is flagged UNCONFIRMED for the DM', /UNCONFIRMED/.test(jade.note), jade.note.slice(0, 80));

  /* 4. THE REGRESSION TEST. A pattern match over ledger prose convicted this standard-issue
        thief's cloak because its description says it "swallows light" — it is carried by eleven
        different characters. Atmosphere is not enchantment. */
  const sheb = I.toCharacter(mkRec('Sheboygan', [
    { name: 'dark hooded cloak', desc: 'Dyed black wool, deep hood. Swallows light and features alike.' },
    { name: 'silver amulet of their deity', desc: 'Cast silver pendant on a chain. Warm to the touch.' }
  ]));
  ok('evocative prose alone does not make a cloak magical',
    sheb.items.some(function (i) { return /dark hooded cloak/.test(i.name); }) && !sheb.magic.length,
    JSON.stringify(sheb.magic.map(function (m) { return m.name; })));

  /* 5. An item nobody judged stays gear. Silence is not a verdict of magical. */
  const unknown = I.toCharacter(mkRec('Nobody At All',
    [{ name: 'a thing never seen before', desc: 'glowing runes of eldritch enchanted magic' }]));
  ok('an unjudged item stays in gear however it reads',
    unknown.items.length === 1 && unknown.magic.length === 0,
    JSON.stringify(unknown.magic.map(function (m) { return m.name; })));
}());

/* ------------------------------------------------------------------ TABLE <-> LEDGER

   js/data/magic_import.js is GENERATED from magic_scan.json by scan_magic.mjs. If someone edits
   the generated file by hand, the next `--table-only` silently reverts them; if someone edits the
   ledger and forgets to regenerate, the builder ships a stale verdict. These pin the two
   together so either mistake fails loudly here instead. */
(function () {
  let ledger;
  try { ledger = require('./magic_scan.json'); }
  catch (e) { ok('magic_scan.json is present', false, e.message); return; }

  const norm = function (x) { return String(x || '').toLowerCase().replace(/\s+/g, ' ').trim(); };
  const table = D.IMPORT_MAGIC || {};
  const fromLedger = {};
  ledger.scans.forEach(function (x) {
    if (x.verdict === 'mundane') return;
    fromLedger[norm(x.character) + '||' + norm(x.item)] = x.verdict;
  });

  const missing = Object.keys(fromLedger).filter(function (k) { return !table[k]; });
  ok('every non-mundane ledger verdict reached the shipped table', missing.length === 0,
    missing.slice(0, 4).join(' | '));

  const extra = Object.keys(table).filter(function (k) { return !fromLedger[k]; });
  ok('the shipped table invents nothing the ledger does not hold', extra.length === 0,
    extra.slice(0, 4).join(' | '));

  const wrong = Object.keys(table).filter(function (k) {
    return fromLedger[k] && table[k].v !== fromLedger[k];
  });
  ok('verdicts agree between ledger and table', wrong.length === 0, wrong.slice(0, 4).join(' | '));

  /* A mundane judgment must NOT ship — it is recorded so the item is never re-scanned, not so it
     lands on a sheet. This is what makes the ledger bigger than the table. */
  const mundane = ledger.scans.filter(function (x) { return x.verdict === 'mundane'; });
  ok('ordinary items are recorded but not shipped',
    mundane.length > 0 && !mundane.some(function (x) { return table[norm(x.character) + '||' + norm(x.item)]; }),
    mundane.length + ' recorded ordinary');
}());

/* ------------------------------------------------------------------ REAL production data */
(function () {
  const real = path.join(process.env.HOME, 'Documents', 'Two_Snakes', 'two_snakes_data.json');
  if (!fs.existsSync(real)) {
    console.log('  (real two_snakes_data.json not present — fixture-only run)');
    return;
  }
  let blob;
  try { blob = JSON.parse(fs.readFileSync(real, 'utf8')); }
  catch (e) { ok('real data parses', false, e.message); return; }

  const roster = I.extractRoster(blob);
  ok('real roster is non-empty', roster.length > 0, 'found ' + roster.length);
  console.log('  real roster: ' + roster.length + ' characters — '
    + roster.map(function (r) { return r.name; }).join(', '));

  let derived = 0;
  roster.forEach(function (rec) {
    const ch = I.toCharacter(rec);
    ok(rec.name + ': name carried', !!ch.name);
    ok(rec.name + ': race forced Human', ch.race === 'Human');
    const st = (rec.charData || {}).stats || {};
    if (st.str) {
      const ard = function (k) { return (ch.arduin && ch.arduin.mods && ch.arduin.mods[k]) || 0; };
      ok(rec.name + ': ability scores imported', ch.abilities.base.str + ard('str') === st.str,
        'base str ' + ch.abilities.base.str + ' + arduin ' + ard('str') + ' vs pregame ' + st.str);
      ok(rec.name + ': chr mapped onto cha', ch.abilities.base.cha + ard('cha') === (st.chr !== undefined ? st.chr : st.cha));
    }
    ok(rec.name + ': every score is a sane number',
      ['str','dex','con','int','wis','cha'].every(function (k) {
        const v = ch.abilities.base[k];
        return typeof v === 'number' && isFinite(v) && v > 0 && v < 40;
      }), JSON.stringify(ch.abilities.base));
    ok(rec.name + ': spells are entries, not prose',
      Array.isArray(ch.spells.known));
    ok(rec.name + ': every skill rank is exactly 1',
      Object.keys(ch.skills).every(function (k) { return ch.skills[k].ranks === 1; }));
    ok(rec.name + ': all gear marked seized',
      ch.items.every(function (i) { return i.seized && / \(seized\)$/.test(i.name); })
      && ch.weapons.every(function (w) { return w.seized && !w.equipped; }));
    ok(rec.name + ': spells are name-only strings',
      ch.spells.known.every(function (x) { return typeof x === 'string'; }));
    /* whatever prose the pregame stored for this character's spells must not have come along */
    const descs = ((rec.charData || {}).sheet || {}).spellDescs || {};
    const leaked = Object.keys(descs).filter(function (k) {
      const text = String(descs[k] || '').slice(0, 40);
      return text.length > 20 && JSON.stringify(ch).indexOf(text) >= 0;
    });
    ok(rec.name + ': no pregame spell prose carried over', leaked.length === 0, leaked.join(', '));
    ok(rec.name + ': provenance recorded', !!ch.twoSnakes && !!ch.twoSnakes.importedAt);
    ok(rec.name + ': class mapped to a real PF1E class',
      ch.levels.length === 0 || !!D.CLASS_BY_NAME[ch.levels[0].cls],
      'got ' + JSON.stringify(ch.levels));
    /* Nothing may be LOST. There are now three destinations, not two — a magical object leaves
       the gear list for Magic Items (2026-09-10) — so the invariant counts all three. It caught
       the routing change the moment it shipped, which is what it is for. */
    const invCount = ((rec.charData || {}).inv || []).length;
    const landed = ch.weapons.length + ch.items.length + ch.magic.length;
    ok(rec.name + ': every inventory line survives',
      landed === invCount, invCount + ' in, ' + landed + ' out');
    let d;
    try { d = E.derive(ch); derived++; }
    catch (e) { ok(rec.name + ': derives without throwing', false, e.message); return; }
    ok(rec.name + ': AC is a number', typeof d.ac.total === 'number' && !isNaN(d.ac.total));
    ok(rec.name + ': HP is a positive number', d.hp.max > 0, 'hp ' + d.hp.max);
    /* A substring search over prose is the wrong instrument here: "Set-worshipping" contains
       "pin". Inspect the KEYS the import produced, and look for token-shaped VALUES, instead
       of grepping the whole blob as text. */
    const badKeys = [];
    (function walk(o, trail) {
      if (!o || typeof o !== 'object') return;
      Object.keys(o).forEach(function (k) {
        if (/^(pin|apikey|api_key|token|secret|password|auth)$/i.test(k)) badKeys.push(trail + k);
        walk(o[k], trail + k + '.');
      });
    })(ch, '');
    ok(rec.name + ': no credential-named field rode along', badKeys.length === 0, badKeys.join(', '));
    const tokenish = [];
    (function walk2(o) {
      if (typeof o === 'string') {
        if (/sk-ant-[A-Za-z0-9_-]{8,}/.test(o) || /^[A-Za-z0-9_-]{40,}$/.test(o)) tokenish.push('(value withheld)');
        return;
      }
      if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { walk2(o[k]); });
    })(ch);
    ok(rec.name + ': no token-shaped value rode along', tokenish.length === 0, tokenish.length + ' found');
  });
  ok('every real character derived', derived === roster.length, derived + ' of ' + roster.length);
})();

/* ---- pregame quantities (2026-12-23) ---- */
(function () {
  const rec = { status: 'captured', charData: { name: 'Testikles', cls: 'Alchemist', inv: [
    { name: 'glass vial', qty: 12 }, { name: 'loaf of bread' }, { name: 'belt dagger', qty: 2 },
    { name: 'carved wooden token', qty: 4 }, { name: 'pitch cake', qty: '3' }, { name: 'twine', qty: 0 }] } };
  const made = I.toCharacter(rec);
  const qty = function (n) { const i = made.items.filter(function (x) { return x.name === n + ' (seized)'; })[0]; return i && i.qty; };
  eq('item quantities carry across', [qty('glass vial'), qty('loaf of bread'), qty('pitch cake'), qty('twine')], [12, 1, 3, 1]);
  eq('so does a weapon quantity', made.weapons[0].qty, 2);
  eq('and it shows on the weapon line', / ×2$/.test(E.derive(made).weapons[0].name), true);
  ok('a magic item says how many', made.magic.some(function (m) { return m.name === 'carved wooden token ×4 (seized)'; }),
    JSON.stringify(made.magic.map(function (m) { return m.name; })));
})();

/* a Craft specialty stays on the skill */
(function () {
  const c = I.toCharacter({ charData: { name: 'S', cls: 'Alchemist', sheet: { skills: ['Craft (Alchemy)', 'Profession (Sailor)', 'Heal'] } } });
  eq('the specialty is kept', [c.skills.Craft.spec, c.skills.Profession.spec, c.skills.Heal.spec], ['Alchemy', 'Sailor', undefined]);
})();

/* weapons that used to arrive as gear (2026-12-23) */
(function () {
  const m = function (n) { return I.matchWeapon(n); };
  eq('"shortsword" is a short sword', m('shortsword'), 'Sword, short');
  eq('a leather sap is a sap', m('leather sap'), 'Sap');
  eq('a broad sword is a longsword', m('broad sword'), 'Longsword');
  eq('staffs are quarterstaffs', [m('iron-shod staff'), m('fighting staff')], ['Quarterstaff', 'Quarterstaff']);
  eq('a cudgel is a club', [m('hardwood cudgel'), m("hardwood cudgel (thief's)")], ['Club', 'Club']);
  eq('a recurve bow is a shortbow', [m('short recurve bow'), m('Turanian recurve bow')], ['Shortbow', 'Shortbow']);
  eq('a mace is a light mace', m('mace'), 'Mace, light');
  eq('a heavy mace stays heavy', m('heavy mace'), 'Mace, heavy');
  eq('a thing that only mentions one stays gear',
    [m('staff contract translation'), m('serpent-bow iron key'), m('vial of tree sap'), m('tree sap'), m('cudgel strap')],
    [null, null, null, null, null]);
  eq('vague blades stay gear', [m('stabbing sword'), m('woodsman axe'), m('stone hammer')], [null, null, null]);
})();

/* entries the story says they should not have (2026-12-23) */
(function () {
  const of = function (name, inv) { return I.toCharacter({ status: 'captured', charData: { name: name, cls: 'Fighter', inv: inv } }); };
  const all = function (c) { return c.magic.concat(c.items, c.weapons).map(function (x) { return x.name; }); };
  const stones = [{ name: 'marked shrine stone', qty: 4 }, { name: 'cold chisel' }];
  eq('the returned shrine stones are left out', all(of('Brock Brewerman', stones)), ['cold chisel (seized)']);
  eq('only for Brock', of('Gus', stones).magic.length + of('Gus', stones).items.length, 2);
  eq('one token is listed once', all(of('Testikles', [{ name: 'carved wooden token' }, { name: 'carved wooden token (sleeping figure)' }])),
    ['carved wooden token (seized)']);
})();

/* what the capture scene took, and a changed score (2026-12-23) */
(function () {
  const rec = { status: 'captured', charData: { name: 'Laaar', cls: 'Barbarian', stats: { str: 18, dex: 14, con: 15, int: 10, wis: 11, chr: 9 },
    inv: [{ name: 'dark sword scabbard' }] } };
  const c = I.toCharacter(rec);
  const names = c.magic.map(function (m) { return m.name; });
  eq('the seized sword and disc arrive', names, ['dark sword (seized)', 'copper disc (seized)']);
  ok('marked seized, with the story', c.magic.length === 2 && c.magic[0].seized && /priest/.test(c.magic[0].note), JSON.stringify(c.magic[0]));
  eq('nobody else gets them', I.toCharacter({ charData: { name: 'Gus', cls: 'Barbarian' } }).magic.length, 0);
  const again = I.toCharacter({ charData: { name: 'Laaar', cls: 'Barbarian', inv: [{ name: 'dark sword' }] } });
  eq('not listed twice if still held', again.magic.filter(function (m) { return /dark sword/.test(m.name); }).length, 0);

  const said = function (x) { return E.validate(x, E.derive(x)).filter(function (w) { return / on import, now /.test(w.msg); }).map(function (w) { return w.msg.split('.')[0]; }); };
  eq('a fresh import says nothing about scores', said(c), []);
  c.abilities.levelUp.str = 1;
  eq('nor does a level-up point', said(c), []);
  c.abilities.base.str = 20; c.abilities.base.cha = 8;
  eq('a changed score is flagged', said(c), ['STR was 18 on import, now 20', 'CHA was 9 on import, now 8']);
  const fresh = E.blankCharacter(); fresh.abilities.base.str = 20;
  eq('a character built from scratch is not', said(fresh), []);
})();

/* Arduin changes are already in the game's scores (2026-12-23) */
(function () {
  const made = I.toCharacter({ charData: { name: 'B', cls: 'Wizard', stats: { str: 14, dex: 13, con: 10, int: 19, wis: 14, chr: 13 },
    sheet: { arduin: { title: 'T', mods: { str: 2, int: 2, wis: -3, cha: 1 } } } } });
  const s = E.abilityScores(made), b = made.abilities.base;
  eq('the box holds the score without the Arduin change', [b.str, b.int, b.wis, b.cha, b.dex], [12, 17, 17, 12, 13]);
  eq('so the change counts once (STR also has the wheel +2)', [s.str, s.int, s.wis, s.cha, s.dex], [16, 19, 14, 13, 13]);
  const said = function (x) { return E.validate(x, E.derive(x)).filter(function (w) { return / on import, now /.test(w.msg); }).length; };
  eq('and nothing is flagged as changed', said(made), 0);
  made.abilities.base.int = 19;
  eq('until a box is edited', said(made), 1);
  const bare = I.toCharacter({ charData: { name: 'C', cls: 'Wizard', sheet: { arduin: { title: 'T', mods: { int: 2 } } } } });
  eq('with no score on record nothing is taken out', bare.abilities.base.int, 10);
})();

/* Luck: the pregame already rolled it, so it comes over */
(function () {
  const rec = function (luck) { return { charData: { name: 'L', cls: 'Thief', stats: { str: 10, luck: luck } } }; };
  const c = I.toCharacter(rec(14));
  eq('the pregame luck fills the box', c.luck, 14);
  eq('which is not build work, so a re-import still replaces quietly', E.hasBuildWork(c), false);
  c.luck = 9;
  eq('a changed luck is build work', E.hasBuildWork(c), true);
  eq('no luck on record leaves the box empty', I.toCharacter(rec(undefined)).luck, null);
})();

console.log('\nTwo Snakes import tests' + (MUT ? '  [MUTATION: ' + MUT + ']' : ''));
console.log('  pass ' + pass + '   fail ' + fail);
if (failures.length) {
  console.log('\nFailures:');
  failures.forEach(function (f, i) { console.log('  ' + (i + 1) + '. ' + f); });
}
process.exit(fail ? 1 : 0);
