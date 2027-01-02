/* Pathfinder 1E Character Builder — derivation engine.
   Pure functions: given a character object, produce every derived number plus a list of
   rules warnings. Nothing here writes to the DOM and nothing here blocks: illegal states
   are reported as warnings, never prevented (owner decision: warn, never block). */
(function () {
  const PF = (window.PF = window.PF || {});
  const D = PF.DATA;
  const E = (PF.ENGINE = {});

  const ABIL = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

  /* ------------------------------------------------------------------ basics */
  E.mod = function (score) { return Math.floor((score - 10) / 2); };
  E.sign = function (n) { return (n >= 0 ? '+' : '') + n; };

  E.blankCharacter = function () {
    return {
      v: 1, id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      name: '', player: '', race: 'Human', homeland: '', deity: '', gender: '',
      alignment: '', age: '', height: '', weight: '', eyes: '', hair: '',
      levels: [],                       /* [{cls:'Fighter', n:3}] one row per class */
      track: [],                        /* [{cls:'Fighter', hp:7}] one per level, in the order taken */
      history: [],                      /* snapshots taken by levelUp, newest last, for undo */
      choices: {},                      /* class choices by slot, {'Sorcerer|bloodline|1|0':'Arcane'} */
      classSkillPicks: {},              /* the class skill chosen for a trait that offers one, by its name */
      archetypes: {},                   /* {'Fighter': ['Two-Handed Fighter']} */
      archetypePicks: {},               /* the weapon an archetype asks the player to name, by archetype */
      abilities: {
        base: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
        racial: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
        house:  { str: 2, dex: 0, con: 2, int: 0, wis: 0, cha: 0 },  /* RIDDLE OF STEEL §2 */
        levelUp: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
        misc:   { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }
      },
      luck: null,                       /* RIDDLE OF STEEL: 3d6, typed by the player or carried from the pregame */
      hp: { rolls: [], maxFirst: true, favoredHp: 0, current: null, temp: 0, nonlethal: 0, misc: 0 },
      skills: {},                       /* {'Perception': {ranks:5, misc:0}} */
      favoredSkillRanks: 0,
      favoredAlt: [],                   /* human favored class bonuses taken instead, one each:
                                           {cls, opt, at: class level, pick} — see E.HUMAN_FAVORED */
      feats: [],                        /* [{name:'Power Attack', choice:''}] */
      specials: [],                     /* [{name, text}] free-form class/other abilities */
      active: {},                       /* what is switched on: {rage, mutagen:'str'|'dex'|'con', powerAttack, form} */
      forms: {},                        /* wild shape: by form key, {speed, other, attacks:[{name,dmg,count,secondary}]} */
      used: {},                         /* daily uses spent since the last new day, by pool key (E.pools) */
      companion: null,                  /* {type, name, abil, alt, feats:[], ranks:{}, acMisc, hpMax, hp, tricks} */
      eidolon: null,                    /* {name, form, small, evolutions:[{name, pick, more, extra, swap}],
                                           skills:[4], ranks:{}, feats:[], abil, acMisc, hpMax, hp} */
      arduin: null,                     /* {title, text, roll, chartKey, mods:{}} */
      arduinRolled: null,               /* the Builder's own roll, kept so clearing buys no second throw */
      traits: [],
      nativeLanguage: '',
      languages: [],
      armor: 'None', shield: 'None', armorEnh: 0, shieldEnh: 0,
      armorMw: false, shieldMw: false,
      weapons: [],                      /* [{name, enh, mw, equipped, hands, note}] */
      items: [],                        /* [{name, qty, w, c, note}] */
      magic: [],                        /* [{name, slot, note}] */
      spells: { known: [], prepared: {}, notes: '' },
      wealth: { pp: 0, gp: 0, sp: 0, cp: 0 },
      xp: 0,
      acMisc: { natural: 0, deflection: 0, dodge: 0, misc: 0 },
      saveMisc: { fort: 0, ref: 0, will: 0 },
      initMisc: 0, speedMisc: 0, babMisc: 0, cmbMisc: 0, cmdMisc: 0,
      overrides: {},                    /* {ac,touch,flatFooted,fort,ref,will,bab,init,speed,cmb,cmd,hpMax}
                                           a typed value wins over the computed one — see applyOverrides */
      notes: { background: '', appearance: '', personality: '', allies: '', goals: '', session: '' },
      twoSnakes: null                   /* provenance of an imported pregame character */
    };
  };

  /* A character nobody has touched yet. Used so a fresh device does not persist — or push
     to the server — an empty placeholder before the sync pull has had a chance to land. */
  E.isPristine = function (ch) {
    if (!ch) return true;
    if ((ch.name || '').trim()) return false;
    if ((ch.player || '').trim()) return false;
    if ((ch.levels || []).length) return false;
    if ((ch.feats || []).length || (ch.weapons || []).length) return false;
    if ((ch.items || []).length || (ch.magic || []).length || (ch.specials || []).length) return false;
    if (ch.arduin || ch.arduinRolled) return false;
    if (ch.twoSnakes) return false;
    if (ch.xp) return false;
    if (ch.luck) return false;
    if (Object.keys(ch.skills || {}).some(function (k) { return (ch.skills[k].ranks || 0) > 0; })) return false;
    if (Object.keys(ch.notes || {}).some(function (k) { return (ch.notes[k] || '').trim(); })) return false;
    if (ch.armor !== 'None' || ch.shield !== 'None') return false;
    const w = ch.wealth || {};
    if (w.pp || w.gp || w.sp || w.cp) return false;
    const b = (ch.abilities || {}).base || {};
    if (['str', 'dex', 'con', 'int', 'wis', 'cha'].some(function (k) { return b[k] !== 10; })) return false;
    return true;
  };

  /* Has anyone actually built on this character since it was imported? A freshly imported
     record carries one seeded class level and nothing else; anything beyond that is work a
     re-import would destroy. */
  E.hasBuildWork = function (ch) {
    if (!ch) return false;
    if ((ch.feats || []).length) return true;
    if (ch.arduinRolled) return true;
    if (ch.luck && ch.luck !== E.pregameLuck(ch)) return true;
    if ((ch.specials || []).length) return true;
    if (Object.keys(ch.choices || {}).length) return true;
    if (Object.keys(ch.archetypes || {}).some(function (k) { return ch.archetypes[k].length; })) return true;
    if (Object.keys(ch.forms || {}).length) return true;
    if (ch.companion && ch.companion.type) return true;
    if (ch.eidolon && (ch.eidolon.form || (ch.eidolon.name || '').trim())) return true;
    if (Object.keys((ch.spells || {}).prepared || {}).length) return true;
    if ((ch.magic || []).length) return true;
    if (Object.keys(ch.skills || {}).some(function (k) { return (ch.skills[k].ranks || 0) > 0; })) return true;
    if (E.totalLevel(ch) > 1) return true;
    if (ch.armor !== 'None' || ch.shield !== 'None') return true;
    if ((ch.notes || {}).session && ch.notes.session.trim()) return true;
    if ((ch.notes || {}).personality && ch.notes.personality.trim()) return true;
    if ((ch.notes || {}).appearance && ch.notes.appearance.trim()) return true;
    if ((ch.notes || {}).allies && ch.notes.allies.trim()) return true;
    return false;
  };

  /* The Luck the pregame rolled for an imported character, or null. */
  E.pregameLuck = function (ch) {
    const t = ch && ch.twoSnakes;
    const n = Number(t && t.pregameStats && t.pregameStats.luck);
    return n > 0 ? n : null;
  };

  /* Which pregame character a build came from. NOT the storage key alone: `ts_char:bill` is a
     SLOT, and holds whichever character Bill is playing now, so matching on it folded two
     different characters into one and deleted a build. Player plus name is the identity; it is
     also the same for the live slot and the archived copy of one run. */
  E.pregameId = function (ch) {
    const t = ch && ch.twoSnakes;
    if (!t || !t.key) return '';
    const name = String(t.charName || ch.name || '').trim().toLowerCase();
    return String(t.key).split(':')[1] + '|' + name;
  };

  /* ------------------------------------------------------------------ levels */
  E.totalLevel = function (ch) {
    return (ch.levels || []).reduce(function (s, l) { return s + (l.n || 0); }, 0);
  };

  E.babFor = function (prog, n) {
    if (prog === 'full') return n;
    if (prog === 'threeq') return Math.floor(n * 3 / 4);
    return Math.floor(n / 2);
  };

  E.saveFor = function (quality, n) {
    return quality === 'good' ? 2 + Math.floor(n / 2) : Math.floor(n / 3);
  };

  /* Full attack routine from a total BAB: +6/+1 etc. */
  E.attackSequence = function (bab) {
    if (bab < 1) return [0];
    const out = [];
    for (let b = bab; b > 0; b -= 5) out.push(b);
    return out;
  };

  /* ------------------------------------------------------------------ archetypes (APG)
     Whatever reads a class for one character goes through classDef(), so a feature an
     archetype replaces stops applying everywhere. The numbers an archetype adds are read
     from its entry in js/data/archetypes.js; anything situational stays as text. */
  E.archetypesFor = function (cls) {
    return (D.ARCHETYPES || []).filter(function (a) { return a.cls === cls; });
  };
  E.archetypesOf = function (ch, cls) {
    const names = ((ch && ch.archetypes) || {})[cls] || [];
    return E.archetypesFor(cls).filter(function (a) { return names.indexOf(a.name) >= 0; });
  };
  /* Two archetypes of one class cannot both replace or alter the same feature. */
  E.archetypeConflict = function (a, b) {
    const shares = function (x, y) { return x.some(function (v) { return y.indexOf(v) >= 0; }); };
    return shares(a.clash, b.clash) || shares(a.removes, b.removes);
  };
  E.archetypePick = function (ch, name) { return (ch.archetypePicks || {})[name] || ''; };

  E.classDef = function (ch, cls) {
    const base = D.CLASS_BY_NAME[cls];
    const list = base ? E.archetypesOf(ch, cls) : [];
    if (!list.length) return base;
    const def = Object.assign({}, base);
    const removes = [];
    list.forEach(function (a) { a.removes.forEach(function (r) { removes.push(new RegExp(r)); }); });
    const features = (base.features || []).filter(function (f) {
      return !removes.some(function (r) { return r.test(f.name); });
    });
    let skills = base.classSkills.slice(), weapons = base.prof.weapons.slice();
    let grants = (base.grants || []).filter(function (g) {
      return !(cls === 'Ranger' && removes.some(function (r) { return r.test(g[0]); }));
    });
    const monk = base.monk && Object.assign({}, base.monk);
    list.forEach(function (a) {
      a.features.forEach(function (f) { features.push(Object.assign({ archetype: a.name }, f)); });
      if (a.skillsSet) skills = a.skillsSet.slice();
      if (a.skillsRemove) skills = skills.filter(function (x) { return a.skillsRemove.indexOf(x) < 0; });
      (a.skillsAdd || []).forEach(function (x) { if (skills.indexOf(x) < 0) skills.push(x); });
      if (a.weaponsSet) weapons = a.weaponsSet.slice();
      if (a.weaponsAdd) weapons = weapons.concat(a.weaponsAdd);
      const picked = a.pick && a.pick.proficiency && E.archetypePick(ch, a.name);
      if (picked) weapons.push(picked);
      if (a.noSpells) def.casting = null;
      if (a.dropGrants) grants = grants.filter(function (g) { return a.dropGrants.indexOf(g[0]) < 0; });
      if (a.grants) grants = grants.concat(a.grants);
      if (monk && a.monkFeats) monk.bonusFeats = a.monkFeats;
      /* With a new 1st-level list the 6th-level one is new too; on its own it is added to. */
      if (monk && a.monkFeats6) monk.bonusFeats6 = a.monkFeats ? a.monkFeats6 : monk.bonusFeats6.concat(a.monkFeats6);
    });
    def.features = features.sort(function (x, y) { return x.lvl - y.lvl; });
    def.classSkills = skills;
    def.prof = { armor: base.prof.armor, weapons: weapons };
    def.grants = grants;
    if (monk) def.monk = monk;
    return def;
  };

  /* The features of one class that the character has reached and that match. */
  E.classFeatures = function (ch, cls, pattern) {
    const n = E.classLevel(ch, cls), c = n ? E.classDef(ch, cls) : null;
    return ((c && c.features) || []).filter(function (f) { return f.lvl <= n && pattern.test(f.name); });
  };
  const classHas = function (ch, cls, pattern) { return E.classFeatures(ch, cls, pattern).length > 0; };
  /* Fighter armor training steps reached: the count of those features still held. */
  const armorTraining = function (ch) { return E.classFeatures(ch, 'Fighter', /^Armor Training \d+$/).length; };

  /* Every chosen archetype of a class the character has levels in, with that level. */
  E.activeArchetypes = function (ch) {
    const out = [];
    Object.keys((ch && ch.archetypes) || {}).forEach(function (cls) {
      const L = E.classLevel(ch, cls);
      if (L) E.archetypesOf(ch, cls).forEach(function (a) { out.push({ a: a, cls: cls, L: L }); });
    });
    return out;
  };

  /* A number that steps with class level: base at `at`, +1 every `every` levels after
     `offset` (or `at`). `half` is half the level, minimum 1; `flat` never moves. */
  E.stepped = function (s, L) {
    if (s.at && L < s.at) return 0;
    if (s.half) return Math.max(1, Math.floor(L / 2));
    if (s.flat) return s.flat;
    const base = s.base === undefined ? 1 : s.base;
    if (!s.every) return base;
    return base + Math.floor((L - (s.offset === undefined ? s.at : s.offset)) / s.every);
  };

  /* Sum one kind of archetype number whose armor condition holds. 'unarmored' allows a
     shield; 'light' means no medium or heavy armor and a light load. */
  const archetypeSum = function (ch, key, loadLevel) {
    const armor = E.activeForm(ch) ? D.ARMOR[0] : E.armorDef(ch);
    return E.activeArchetypes(ch).reduce(function (sum, x) {
      return sum + [].concat(x.a[key] || []).reduce(function (n, s) {
        if (s.when === 'unarmored' && armor.type !== 'none') return n;
        if (s.when === 'light' && (armor.type === 'medium' || armor.type === 'heavy' || loadLevel !== 'light')) return n;
        return n + E.stepped(s, x.L);
      }, 0);
    }, 0);
  };

  /* ------------------------------------------------------------------ abilities */
  E.abilityScores = function (ch) {
    const a = ch.abilities, out = {};
    const itemBonus = E.enhancementBonuses(ch);
    ABIL.forEach(function (k) {
      out[k] = (a.base[k] || 0) + (a.racial[k] || 0) + (a.house[k] || 0) +
               (a.levelUp[k] || 0) + (a.misc[k] || 0) + (itemBonus[k] || 0) +
               (ch.arduin && ch.arduin.mods && ch.arduin.mods[k] ? ch.arduin.mods[k] : 0);
    });
    return out;
  };

  E.abilityMods = function (ch) {
    const s = E.abilityScores(ch), m = {};
    ABIL.forEach(function (k) { m[k] = E.mod(s[k]); });
    return m;
  };

  /* Transmutation school, physical enhancement (CRB): +1, and one more every five wizard levels. */
  E.schoolEnhancement = function (ch) {
    const picked = ch.choices || {}, lv = E.classLevel(ch, 'Wizard'), out = {};
    const key = { Strength: 'str', Dexterity: 'dex', Constitution: 'con' }[picked['Wizard|physical|1|0']];
    if (key && lv && E.schoolHasPower(ch, 'Physical Enhancement')) out[key] = 1 + Math.floor(lv / 5);
    return out;
  };
  /* Items and the school give the same kind of bonus, so only the higher counts. */
  E.enhancementBonuses = function (ch) {
    const out = E.magicAbilityBonuses(ch), school = E.schoolEnhancement(ch);
    Object.keys(school).forEach(function (k) { out[k] = Math.max(out[k] || 0, school[k]); });
    return out;
  };

  /* Enhancement bonuses from worn magic items — highest per ability, they do not stack. */
  E.magicAbilityBonuses = function (ch) {
    const best = {};
    (ch.magic || []).forEach(function (mi) {
      const def = D.MAGIC_ITEMS.find(function (x) { return x.name === mi.name; });
      if (!def || !def.eff) return;
      ABIL.forEach(function (k) {
        if (def.eff[k]) best[k] = Math.max(best[k] || 0, def.eff[k]);
      });
    });
    return best;
  };

  /* Number of +1 ability increases earned: one at every 4th character level. */
  E.abilityIncreasesEarned = function (ch) { return Math.floor(E.totalLevel(ch) / 4); };
  E.abilityIncreasesSpent = function (ch) {
    return ABIL.reduce(function (s, k) { return s + (ch.abilities.levelUp[k] || 0); }, 0);
  };

  /* ------------------------------------------------------------------ switched on
     Rage, mutagen and Power Attack are states, not part of the character. abilityScores stays the
     unraged, unmixed number: prerequisites, warnings, uses per day, skill ranks and spell slots
     are all worked from it. Only derive() adds these on top. */
  const MUTAGEN_PAIR = { str: 'int', dex: 'wis', con: 'cha' };
  E.MUTAGEN_PAIR = MUTAGEN_PAIR;

  /* Wild shape: beast shape I and II, elemental body I. Ability and natural armor bonuses, and
     what the size does to AC and attacks (the rest of the size numbers follow from that). */
  E.FORMS = [
    { key: 'small', label: 'Small animal', lvl: 4, size: 1, mod: { dex: 2 }, natural: 1 },
    { key: 'medium', label: 'Medium animal', lvl: 4, size: 0, mod: { str: 2 }, natural: 2 },
    { key: 'tiny', label: 'Tiny animal', lvl: 6, size: 2, mod: { dex: 4, str: -2 }, natural: 1 },
    { key: 'large', label: 'Large animal', lvl: 6, size: -1, mod: { str: 4, dex: -2 }, natural: 4 },
    { key: 'air', label: 'Small air elemental', lvl: 6, size: 1, mod: { dex: 2 }, natural: 2, fly: 8,
      gives: 'fly 60 ft. (perfect), darkvision 60 ft., whirlwind' },
    { key: 'earth', label: 'Small earth elemental', lvl: 6, size: 1, mod: { str: 2 }, natural: 4,
      gives: 'darkvision 60 ft., earth glide' },
    { key: 'fire', label: 'Small fire elemental', lvl: 6, size: 1, mod: { dex: 2 }, natural: 2,
      gives: 'darkvision 60 ft., resist fire 20, vulnerable to cold, burn' },
    { key: 'water', label: 'Small water elemental', lvl: 6, size: 1, mod: { con: 2 }, natural: 4,
      gives: 'swim 60 ft., darkvision 60 ft., vortex, breathes water' }
  ];
  /* The druid level wild shape goes by: an archetype may put it two or four behind. */
  E.wildShapeLevel = function (ch) {
    const off = E.archetypesOf(ch, 'Druid').reduce(function (n, a) { return n + (a.wildShape || 0); }, 0);
    return Math.max(0, E.classLevel(ch, 'Druid') + off);
  };
  E.formsAt = function (ch) {
    const lv = E.wildShapeLevel(ch);
    return E.FORMS.filter(function (f) { return lv >= f.lvl; });
  };
  E.activeForm = function (ch) {
    const key = (ch.active || {}).form;
    return E.formsAt(ch).filter(function (f) { return f.key === key; })[0] || null;
  };
  E.activeState = function (ch) {
    const a = ch.active || {};
    return {
      rage: !!a.rage && E.classLevel(ch, 'Barbarian') > 0,
      mutagen: MUTAGEN_PAIR[a.mutagen] && E.classLevel(ch, 'Alchemist') > 0 ? a.mutagen : '',
      powerAttack: !!a.powerAttack && E.hasFeat(ch, 'Power Attack'),
      form: (E.activeForm(ch) || {}).key || ''
    };
  };
  E.tempAbilities = function (ch) {
    const on = E.activeState(ch), out = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
    if (on.rage) {                                    /* morale; Raging Vitality adds 2 CON */
      out.str += 4;
      out.con += E.hasFeat(ch, 'Raging Vitality') ? 6 : 4;
    }
    if (on.mutagen) {                                 /* alchemical, so it stacks with rage */
      out[on.mutagen] += 4;
      out[MUTAGEN_PAIR[on.mutagen]] -= 2;
    }
    const form = E.activeForm(ch);                    /* size bonuses, so they stack with both */
    if (form) Object.keys(form.mod).forEach(function (k) { out[k] += form.mod[k]; });
    return out;
  };

  const featCount = function (ch, name) {
    return (ch.feats || []).filter(function (f) { return f.name === name; }).length;
  };

  /* Domain and bloodline powers up to level 7, read from their texts in js/data/choices.js:
     [name, level it starts, uses a day, unit, note]. No count means no daily limit. A count of
     'mod' is 3 + the ability modifier (Wisdom for a domain, Charisma for a bloodline), 'lv' the
     class level, 'lv3' 3 + the class level; a number or a function of the level is itself. A note
     carries what has to be worked out: a save DC, a maneuver total, the energy type, or a bonus.
     A sixth entry is an always-on bonus that derive() adds to the totals: `natural` armor or
     `init`, each a function of the class level. Powers from 8th level up are not listed. */
  const use = function (name, unit) { return [name, 1, 'mod', unit || 'uses']; };
  const has = function (name, level, note, adds) { return [name, level || 1, undefined, undefined, note, adds]; };
  const DOMAIN_POWERS = {
    Air: [use('Lightning Arc'), has('Electricity Resistance', 6)],
    Animal: [['Speak with Animals', 1, 'lv3', 'rounds'], has('Animal Companion', 4)],
    Artifice: [use('Artificer\'s Touch')], Chaos: [use('Touch of Chaos')], Charm: [use('Dazing Touch')],
    Community: [use('Calming Touch')], Darkness: [use('Touch of Darkness')], Death: [use('Bleeding Touch')],
    Destruction: [use('Destructive Smite')], Earth: [use('Acid Dart'), has('Acid Resistance', 6)],
    Evil: [use('Touch of Evil')], Fire: [use('Fire Bolt'), has('Fire Resistance', 6)],
    Glory: [use('Touch of Glory')], Good: [use('Touch of Good')],
    Healing: [use('Rebuke Death'), has('Healer\'s Blessing', 6)],
    Knowledge: [has('Lore Keeper', 1, function (o) { return 'result ' + (15 + o.lv + o.mod); }),
      ['Remote Viewing', 6, 'lv', 'rounds']],
    Law: [use('Touch of Law')], Liberation: [['Liberation', 1, 'lv', 'rounds']],
    Luck: [use('Bit of Luck'), ['Good Fortune', 6, 1, 'uses']], Madness: [use('Vision of Madness')],
    Magic: [use('Hand of the Acolyte')], Nobility: [use('Inspiring Word')],
    Plant: [use('Wooden Fist', 'rounds'), ['Bramble Armor', 6, 'lv', 'rounds']],
    Protection: [use('Resistant Touch')], Repose: [use('Gentle Rest')], Rune: [use('Blast Rune')],
    Strength: [use('Strength Surge')], Sun: [has('Sun\'s Blessing')], Travel: [use('Agile Feet')],
    Trickery: [use('Copycat')], War: [use('Battle Rage')],
    Water: [use('Icicle'), has('Cold Resistance', 6)], Weather: [use('Storm Burst')]
  };
  const energyNote = function (what, make) {
    return function (o) { return o.energy ? make(o.energy) : 'choose ' + what; };
  };
  const precognition = function (lv) { return lv >= 7 ? 2 : 1; };
  const BLOODLINE_POWERS = {
    Aberrant: [use('Acidic Ray'), has('Long Limbs', 3)],
    Abyssal: [use('Claws', 'rounds'), has('Demon Resistances', 3)],
    Aquatic: [use('Dehydrating Touch'), has('Aquatic Adaptation', 3)],
    Arcane: [['Arcane Bond', 1, 1, 'uses'],
      ['Metamagic Adept', 3, function (lv) { return 1 + Math.floor((lv - 3) / 4); }, 'uses']],
    Boreal: [use('Cold Steel'), has('Icewalker', 3)],
    Celestial: [use('Heavenly Fire'), has('Celestial Resistances', 3)],
    'Deep Earth': [['Tremor', 1, 'mod', 'uses', function (o) { return 'trip ' + E.sign(o.lv + o.mod); }],
      has('Rockseer', 3)],
    Destined: [use('Touch of Destiny'), has('Fated', 3, function (o) {
      return '+' + (o.lv >= 7 ? 2 : 1) + ' on saves and AC when surprised';
    })],
    Draconic: [use('Claws', 'rounds'), has('Dragon Resistances', 3, function (o) {
      return (o.energy ? 'resist ' + o.energy + ' 5' : 'choose a dragon type') + ' · +1 natural armor, counted in AC';
    }, { natural: function () { return 1; } })],
    Dreamspun: [['Lullaby', 1, 'mod', 'uses', function (o) { return 'Will DC ' + (10 + o.mod); }],
      has('Combat Precognition', 3, function (o) {
        return '+' + precognition(o.lv) + ' initiative, counted';
      }, { init: precognition })],
    Elemental: [['Elemental Ray', 1, 'mod', 'uses', energyNote('an element', function (e) { return e + ' damage'; })],
      has('Elemental Resistance', 3, energyNote('an element', function (e) { return 'resist ' + e + ' 10'; }))],
    Fey: [use('Laughing Touch'), has('Woodland Stride', 3)],
    Infernal: [use('Corrupting Touch'), has('Infernal Resistances', 3)],
    Protean: [['Protoplasm', 1, 'mod', 'uses', function () { return 'Reflex DC 15 or glued down'; }],
      has('Protean Resistances', 3)],
    Serpentine: [['Serpent\'s Fang', 1, 'mod', 'rounds', function (o) { return 'Fortitude DC ' + (10 + o.half + o.con); }],
      has('Serpentfriend', 3)],
    Shadow: [use('Shadowstrike'), has('Nighteye', 3)],
    Starsoul: [['Minute Meteors', 1, 'mod', 'uses', function (o) { return 'Reflex DC ' + (10 + o.half + o.mod); }],
      has('Voidwalker', 3)],
    Stormborn: [use('Thunderstaff'), has('Stormchild', 3)],
    Undead: [use('Grave Touch'), has('Death\'s Gift', 3)],
    Verdant: [['Tanglevine', 1, 'mod', 'uses', function (o) { return 'disarm, steal or trip ' + E.sign(o.lv + o.mod); }],
      has('Photosynthesis', 3)]
  };
  /* Every bloodline has an arcana from 1st level. */
  Object.keys(BLOODLINE_POWERS).forEach(function (k) { BLOODLINE_POWERS[k].unshift(has('Arcana')); });

  /* Wizard school powers up to level 7 (CRB, texts in js/data/choices.js), in the same shape. */
  const plus = function (n) { return '+' + n; };
  const halfMin = function (lv) { return Math.max(1, Math.floor(lv / 2)); };
  const smile = function (lv) { return 2 + Math.floor(lv / 5); };
  const SCHOOL_POWERS = {
    Abjuration: [has('Resistance', 1, function () { return 'resist 5, the type chosen when spells are prepared'; }),
      ['Protective Ward', 1, 'mod', 'uses', function (o) {
        return plus(1 + Math.floor(o.lv / 5)) + ' deflection AC within 10 ft. for ' + Math.max(0, o.mod) + ' rounds';
      }],
      ['Energy Absorption', 6, function (lv) { return 3 * lv; }, 'points']],
    Conjuration: [has('Summoner\'s Charm', 1, function (o) { return '+' + halfMin(o.lv) + ' rounds on summonings'; }),
      ['Acid Dart', 1, 'mod', 'uses', function (o) { return '1d6' + (o.half ? ' +' + o.half : '') + ' acid'; }]],
    Divination: [has('Forewarned', 1, function (o) { return '+' + halfMin(o.lv) + ' initiative, counted'; }, { init: halfMin }),
      ['Diviner\'s Fortune', 1, 'mod', 'uses', function (o) { return '+' + halfMin(o.lv) + ' insight for 1 round'; }]],
    Enchantment: [has('Enchanting Smile', 1, function (o) {
      return '+' + smile(o.lv) + ' Bluff, Diplomacy and Intimidate, counted';
    }, { 'skill:Bluff': smile, 'skill:Diplomacy': smile, 'skill:Intimidate': smile }), use('Dazing Touch')],
    Evocation: [has('Intense Spells', 1, function (o) { return '+' + halfMin(o.lv) + ' damage on evocations'; }),
      ['Force Missile', 1, 'mod', 'uses', function (o) { return '1d4 +' + halfMin(o.lv) + ' force'; }]],
    Illusion: [has('Extended Illusions', 1, function (o) { return '+' + halfMin(o.lv) + ' rounds'; }), use('Blinding Ray')],
    Necromancy: [['Power over Undead', 1, 'mod', 'uses', function (o) {
      return 'Command or Turn Undead, Will DC ' + (10 + o.half + o.cha);
    }], ['Grave Touch', 1, 'mod', 'uses', function (o) { return 'shaken ' + halfMin(o.lv) + ' rounds'; }]],
    Transmutation: [has('Physical Enhancement', 1, function (o) {
      return '+' + (1 + Math.floor(o.lv / 5)) + ' enhancement, counted';
    }), ['Telekinetic Fist', 1, 'mod', 'uses', function (o) { return '1d4' + (o.half ? ' +' + o.half : '') + ' bludgeoning'; }]],
    Universalist: [use('Hand of the Apprentice')]
  };

  /* APG subdomain powers open by 7th level. The one each replaces is dropped from its domain's list;
     a replacement that arrives at 8th is not listed here. */
  const upHalf = function (lv) { return Math.max(1, Math.floor(lv / 2)); };
  const saveNote = function (save) {
    return function (o) { return save + ' DC ' + (10 + o.half + o.mod); };
  };
  const noted = function (name, note, unit) { return [name, 1, 'mod', unit || 'uses', note]; };
  const blastRune = function (o) { return 'combat maneuver ' + E.sign(o.lv + o.mod); };
  const SUBDOMAIN_POWERS = {
    Arcane: [use('Arcane Beacon')], Azata: [use('Elysium\'s Call', 'rounds')], Curse: [use('Malign Eye')],
    Deception: [use('Sudden Shift')],
    Defense: [['Deflection Aura', 1, 1, 'uses', function (o) { return '+2 deflection AC and CMD for ' + o.lv + ' rounds'; }]],
    Demon: [noted('Fury of the Abyss', function (o) { return '+' + upHalf(o.lv) + ' for 1 round, \u22122 AC'; })],
    Devil: [noted('Hell\'s Corruption', function (o) { return '\u22122 on saves for ' + upHalf(o.lv) + ' rounds'; })],
    Divine: [use('Divine Vessel')], Exploration: [use('Door Sight')], Family: [use('Binding Ties')],
    Feather: [has('Eyes of the Hawk', 1, function (o) {
      return '+' + upHalf(o.lv) + ' Perception, counted \u00b7 +2 initiative in a surprise round you can act in';
    }, { 'skill:Perception': upHalf })],
    Ferocity: [noted('Ferocious Strike', function (o) { return '+' + upHalf(o.lv) + ' damage'; })],
    Freedom: [use('Liberty\'s Blessing')],
    Fur: [noted('Predator\'s Grace', function (o) { return '+' + (10 + 5 * Math.floor(o.lv / 5)) + ' ft. for 1 round'; })],
    Growth: [use('Enlarge')], Honor: [use('Honor Bound')], Inevitable: [noted('Command', saveNote('Will'))],
    Insanity: [use('Insane Focus')], Language: [has('Rune Shift', 6)],
    Leadership: [has('Inspiring Command', 1, function (o) { return (1 + Math.floor(o.lv / 3)) + ' allies, +2 for 1 round'; })],
    Light: [noted('Blinding Flash', saveNote('Fortitude'))], Love: [noted('Adoration', saveNote('Will'))],
    Memory: [use('Recall')], Metal: [use('Metal Fist')], Night: [use('Night Hunter')],
    Nightmare: [use('Fearful Touch')], Oceans: [noted('Surge', blastRune)], Restoration: [use('Restorative Touch')],
    Seasons: [use('Untouched by the Seasons')], Smoke: [use('Cloud of Smoke')], Souls: [use('Touch the Spirit World')],
    Storms: [['Gale Aura', 6, 'lv', 'rounds']], Tactics: [use('Seize the Initiative')],
    Trade: [noted('Silver-Tongued Haggler', function (o) { return '+' + upHalf(o.lv) + ' Bluff, Diplomacy or Sense Motive'; })],
    Undead: [use('Death\'s Kiss')], Wards: [['Warding Rune', 6, 1, 'uses']], Wind: [noted('Wind Blast', blastRune)]
  };

  /* APG elemental schools (own powers) and focused schools (what replaces the standard school's). */
  const supremacy = function (lv) { return 2 + Math.floor(lv / 5); };
  const blast = function (save, what) {
    return function (o) {
      return '1d6' + (o.half ? ' +' + o.half : '') + ' ' + what + ', ' + save + ' DC ' + (10 + o.half + o.mod);
    };
  };
  const ELEMENT_POWERS = {
    Air: [has('Air Supremacy', 1, function (o) {
      return '+' + supremacy(o.lv) + ' Fly, counted \u00b7 feather fall' + (o.lv >= 5 ? ' and levitate' : '') + ' at will';
    }, { 'skill:Fly': supremacy }), noted('Lightning Flash', blast('Reflex', 'electricity'))],
    Earth: [has('Earth Supremacy', 1, function (o) {
      return 'on the ground: +' + supremacy(o.lv) + ' CMD against bull rush, reposition, trip and overrun; '
        + '+1 melee attack and damage if the foe is too';
    }), noted('Acid Cloud', blast('Fortitude', 'acid'))],
    Fire: [has('Fire Supremacy', 1, function () { return 'resist fire 5'; }), noted('Fire Jet', blast('Reflex', 'fire'))],
    Water: [has('Water Supremacy', 1, function (o) {
      return '+' + supremacy(o.lv) + ' Swim, counted';
    }, { 'skill:Swim': supremacy }), noted('Cold Blast', blast('Reflex', 'cold'))]
  };
  const FOCUSED_POWERS = {
    Admixture: [use('Versatile Evocation')], Banishment: [use('Unstable Bonds')], Controller: [has('Force of Will')],
    Counterspell: [use('Disruption'),
      ['Counterspell Mastery', 6, function (lv) { return 1 + Math.floor((lv - 6) / 4); }, 'uses']],
    Creation: [use('Create Gear')], Enhancement: [use('Augment')], Foresight: [use('Prescience')],
    Generation: [has('Lingering Evocations', 1, function (o) { return '+' + upHalf(o.lv) + ' rounds'; }), use('Wind Servant')],
    Life: [has('Healing Grace'), noted('Share Essence', function (o) {
      return 'you take 1d6' + (o.half ? ' +' + o.half : '') + ' nonlethal';
    })],
    Manipulator: [noted('Beguiling Touch', saveNote('Will'))], Phantasm: [use('Terror')], Scryer: [use('Send Senses')],
    Shadow: [use('Binding Darkness')], Shapechange: [use('Battleshaping')],
    Teleportation: [noted('Shift', function (o) { return 'teleport ' + 5 * upHalf(o.lv) + ' ft.'; })],
    Undead: [use('Bolster')]
  };

  const schoolOption = function (name) {
    return ((D.CHOICES || {}).school || []).filter(function (o) { return o.name === name; })[0] || null;
  };
  /* The standard school a focused school belongs to; any other name is itself. */
  const baseSchool = function (name) { const o = schoolOption(name); return (o && o.of) || name; };
  const schoolPowers = function (name) {
    const o = schoolOption(name);
    if (o && o.element) return ELEMENT_POWERS[name] || [];
    if (!o || !o.of) return SCHOOL_POWERS[name] || [];
    return (SCHOOL_POWERS[o.of] || []).filter(function (x) { return o.replaces.indexOf(x[0]) < 0; })
      .concat(FOCUSED_POWERS[name] || []);
  };
  E.schoolHasPower = function (ch, power) {
    const name = (ch.choices || {})['Wizard|school|1|0'] || '';
    return !!E.classLevel(ch, 'Wizard') && schoolPowers(name).some(function (x) { return x[0] === power; });
  };
  /* Whether the school slot may take this spell. An elemental school has its own list. */
  E.schoolHolds = function (school, sp) {
    const o = schoolOption(school);
    if (!o || !o.element) return sp.school === baseSchool(school);
    return Object.keys(o.spells).some(function (lv) {
      return o.spells[lv].some(function (n) { return E.findSpell(n) === sp; });
    });
  };

  /* The powers the character has now, from each domain, school and bloodline, in the order they arrive.
     `uses` is null for a power with no daily limit. `d` supplies the current scores for a DC. */
  E.powers = function (ch, d) {
    const base = E.abilityMods(ch), now = (d && d.mods) || base, out = [];
    const slots = E.choiceSlots(ch);
    const energyOf = function (list) {
      const s = slots.filter(function (x) { return x.list === list; })[0];
      const m = s && s.option && /Energy type: (\w+)/.exec(s.option.text);
      return m ? m[1].toLowerCase() : '';
    };
    slots.forEach(function (s) {
      const blood = s.list === 'bloodline', school = s.list === 'school';
      const domain = s.list === 'domain' || s.list === 'natureBond';
      const sub = domain && s.option && s.option.sub;
      let list = blood ? BLOODLINE_POWERS[s.value] || [] : school ? schoolPowers(s.value)
        : (domain && DOMAIN_POWERS[(s.option && s.option.of) || s.value]) || [];
      if (sub) {
        list = list.filter(function (x) { return x[0] !== s.option.replaces; })
          .concat(SUBDOMAIN_POWERS[sub] || []).sort(function (a, b) { return a[1] - b[1]; });
      }
      if (!list.length) return;
      const lv = E.classLevel(ch, s.cls), ab = blood ? 'cha' : school ? 'int' : 'wis';
      const lines = String((s.option && s.option.text) || '').split('\n');
      const o = { lv: lv, half: Math.floor(lv / 2), mod: now[ab], con: now.con, cha: now.cha,
        energy: blood ? energyOf(s.value === 'Draconic' ? 'dragonType' : 'element') : '' };
      list.forEach(function (x) {
        if (lv < x[1]) return;
        /* a familiar has no once-a-day spell: that is the bonded object's */
        const familiarBond = x[0] === 'Arcane Bond' && (ch.choices || {})['Sorcerer|arcaneBond|1|0'] === 'Familiar';
        const n = familiarBond || x[2] === undefined ? null : x[2] === 'mod' ? 3 + base[ab] : x[2] === 'lv' ? lv
          : x[2] === 'lv3' ? 3 + lv : typeof x[2] === 'function' ? x[2](lv) : x[2];
        const text = lines.filter(function (l) { return l.indexOf(x[0] + ':') === 0; })[0] || '';
        out.push({ key: 'power|' + s.cls + '|' + x[0], name: x[0], level: x[1], cls: s.cls, classLevel: lv,
          uses: n === null ? null : Math.max(0, n), unit: x[3] || '', note: x[4] ? x[4](o) : '',
          text: text.slice(x[0].length + 1).trim(), from: s.value + (blood ? ' bloodline' : school ? ' school' : sub ? ' subdomain' : ' domain'),
          adds: Object.keys(x[5] || {}).reduce(function (a, k) { a[k] = x[5][k](lv); return a; }, {}) });
      });
    });
    return out;
  };

  /* The class table calls a sorcerer's powers only "first" and "second bloodline power". This says
     which they are for this character. `powers` is E.powers' list; `found` is empty when no
     bloodline is picked, or at the levels whose powers are not listed one by one. */
  E.featureShown = function (ch, f, powers) {
    if (f.name !== 'Bloodline Power') return { name: f.name, text: f.text, found: [] };
    const found = powers.filter(function (p) {
      return p.cls === 'Sorcerer' && p.level === f.lvl && p.name !== 'Arcana';
    });
    if (found.length) {
      return { name: f.name + ': ' + found.map(function (p) { return p.name; }).join(', '), text: f.text, found: found };
    }
    const picked = E.choiceSlots(ch).some(function (s) { return s.list === 'bloodline' && s.value; });
    return { name: f.name, found: found, text: f.text + (picked
      ? ' It is described in the bloodline\u2019s text under Class Choices.'
      : ' Pick a bloodline under Class Choices to see it.') };
  };

  const heldDiscovery = function (ch, name) {
    return E.choiceSlots(ch).some(function (s) { return s.list === 'discovery' && s.value === name; });
  };
  /* The bomb each discovery can make instead of the plain one (APG, checked on aonprd.com): its
     die and energy, or no damage at all, and what else it does. Only those open by 7th level. */
  const BOMB_KINDS = [
    ['Acid bomb', 6, 'acid', function () { return 'a direct hit takes 1d6 more acid 1 round later'; }],
    ['Concussive bomb', 4, 'sonic', function (o) { return 'a direct hit is deafened 1 minute (Fortitude DC ' + o.dc + ')'; }],
    ['Dispelling Bomb', 0, '', function (o) { return 'no damage; a direct hit suffers a targeted dispel magic, caster level ' + o.lv; }],
    ['Explosive bomb', 6, 'fire', function (o) { return 'splash radius 10 ft.; a direct hit burns for 1d6 a round (Reflex DC ' + o.dc + ' to put out)'; }],
    ['Frost bomb', 6, 'cold', function (o) { return 'a direct hit is staggered on its next turn (Fortitude DC ' + o.dc + ')'; }],
    ['Shock bomb', 6, 'electricity', function () { return 'a direct hit is dazzled 1d4 rounds'; }],
    ['Smoke bomb', 0, '', function (o) { return 'fog cloud, 10 ft. radius, ' + o.lv + ' round' + (o.lv === 1 ? '' : 's'); }],
    ['Stink bomb', 0, '', function () { return 'the smoke bomb\u2019s cloud as stinking cloud, for 1 round'; }]
  ];
  const bombKinds = function (ch, lv, intMod, plain) {
    const dice = Math.ceil(lv / 2), bonus = intMod ? ' ' + E.sign(intMod) : '';
    return BOMB_KINDS.filter(function (k) { return heldDiscovery(ch, k[0]); }).map(function (k) {
      return { name: k[0], damage: k[1] ? dice + 'd' + k[1] + bonus + ' ' + k[2] : '',
        splash: k[1] ? plain.splash : 0, note: k[3]({ dc: plain.dc, lv: lv }) };
    });
  };
  /* A bomb kind in one line, for the screen and the printed sheet. */
  E.bombLine = function (k) {
    return k.name + ': ' + (k.damage ? k.damage + ' · splash ' + k.splash + ' · ' : '') + k.note;
  };

  /* Each favored enemy with its bonus: +2, and at 5th one of them +2 more. */
  E.favoredEnemies = function (ch) {
    const slots = E.choiceSlots(ch);
    const boost = (slots.filter(function (s) { return s.list === 'favoredEnemyBoost'; })[0] || {}).value;
    return slots.filter(function (s) { return s.list === 'favoredEnemy' && s.value; }).map(function (s) {
      return { name: s.value, bonus: 2 + (s.value === boost ? 2 : 0) };
    });
  };

  /* Class numbers that are said in a line, for the screen and the printed sheet alike. */
  E.classNotes = function (ch, d) {
    const out = [];
    const foes = E.favoredEnemies(ch);
    if (foes.length) {
      out.push('Favored enemy: ' + foes.map(function (f) { return f.name + ' +' + f.bonus; }).join(', ')
        + ' on attack, damage, Bluff, Knowledge, Perception, Sense Motive and Survival against them (not in the totals).');
    }
    if (foes.length && chose2(E.choiceSlots(ch), 'Ranger', 'huntersBond', 'Companions')) {
      const rounds = Math.max(1, d.mods.wis);
      out.push('Hunter\u2019s bond: as a move action, allies within 30 ft. get ' + foes.map(function (f) {
        return '+' + Math.floor(f.bonus / 2) + ' against one ' + f.name + ' target';
      }).join(' or ') + ' for ' + rounds + ' round' + (rounds === 1 ? '' : 's') + '.');
    }
    const ground = E.choiceSlots(ch).filter(function (s) { return s.list === 'favoredTerrain' && s.value; })[0];
    if (ground) {
      out.push('Favored terrain (' + ground.value + '): +2 on initiative, Knowledge (geography), Perception, Stealth and '
        + 'Survival there (not in the totals).');
    }
    if (classHas(ch, 'Cavalier', /^Banner$/)) {
      const more = Math.floor(E.favoredCount(ch, 'banner') / 4);
      out.push('Banner: allies within 60 ft. who can see it get +' + (2 + more) + ' on saves against fear and +'
        + (1 + more) + ' to attack on a charge (not in the totals).');
    }
    const familiar = E.familiar(ch);
    if (familiar) {
      out.push('Familiar (' + familiar.name + '): ' + familiar.text + ' While it is within arm\u2019s reach you also have '
        + 'Alertness (+2 Perception and Sense Motive, not in the totals).');
    }
    return out.concat(E.favoredNotes(ch, d));
  };

  /* 1 at 1st level and one more every three: smite, challenge and judgement. */
  const thirds = function (lv) { return 1 + Math.floor((lv - 1) / 3); };
  const dice = function (n) { return n + 'd6'; };
  /* Class abilities with a number a day, each with the line that says what it does. A feature an
     archetype has replaced is not on the class, so it gives nothing here. */
  E.classDaily = function (ch, d) {
    const out = [], base = E.abilityMods(ch), cha = d.mods.cha;
    const add = function (key, name, max, unit, line) {
      out.push({ key: key, name: name, max: Math.max(0, max), unit: unit, line: line });
    };
    const at = function (cls, pattern) { return classHas(ch, cls, pattern) ? E.classLevel(ch, cls) : 0; };
    const many = function (n, what) { return n + ' ' + what + (n === 1 ? '' : 's'); };
    let n;

    if ((n = at('Alchemist', /^Mutagen$/))) {
      add('mutagen', 'Mutagen', 1, 'dose', 'Mutagen: one dose brewed at a time, ' + (10 * n) + ' minutes');
    }
    if ((n = at('Cleric', /^Channel Energy$/))) {
      const uses = Math.max(0, 3 + base.cha + 2 * featCount(ch, 'Extra Channel'));
      add('channel', 'Channel energy', uses, 'uses', 'Channel ' + (E.channelKind(ch) || 'energy').toLowerCase() + ' '
        + uses + ' a day · ' + dice(Math.ceil(n / 2)) + ' · Will DC ' + (10 + Math.floor(n / 2) + cha) + ' · 30 ft.');
    }
    if ((n = at('Paladin', /^Smite Evil/))) {
      add('smite', 'Smite evil', thirds(n), 'uses', 'Smite evil ' + thirds(n) + ' a day · +' + Math.max(0, cha)
        + ' attack · +' + n + ' damage · +' + Math.max(0, cha) + ' deflection AC against that target');
    }
    if ((n = at('Paladin', /^Lay on Hands$/))) {
      const uses = Math.max(0, Math.floor(n / 2) + base.cha + 2 * featCount(ch, 'Extra Lay On Hands'));
      add('layOnHands', 'Lay on hands', uses, 'uses', 'Lay on hands ' + uses + ' a day · heals ' + dice(Math.floor(n / 2))
        + (classHas(ch, 'Paladin', /^Channel Positive Energy$/)
          ? ' · two uses channel positive energy, ' + dice(Math.ceil(n / 2)) + ', Will DC ' + (10 + Math.floor(n / 2) + cha) : ''));
    }
    if ((n = at('Paladin', /^Divine Bond$/)) && ownBond(ch) && (ch.choices || {})['Paladin|divineBond|5|0'] === 'Weapon') {
      add('divineBond', 'Divine bond weapon', 1, 'uses', 'Divine bond: weapon, 1 a day · +1 enhancement for ' + n + ' minutes');
    }
    if ((n = at('Cavalier', /^Challenge/))) {
      add('challenge', 'Challenge', thirds(n), 'uses', 'Challenge ' + thirds(n) + ' a day · +' + n
        + ' damage against that target · −2 AC against everyone else');
    }
    if ((n = at('Cavalier', /^Tactician$/))) {
      const uses = 1 + Math.floor(n / 5), rounds = 3 + Math.floor(n / 2);
      add('tactician', 'Tactician', uses, 'uses', 'Tactician ' + uses + ' a day · allies within 30 ft. get your teamwork feat for '
        + rounds + ' rounds');
    }
    if ((n = at('Inquisitor', /^Judgement/))) {
      add('judgement', 'Judgement', thirds(n), 'uses', 'Judgement ' + thirds(n) + ' a day, until the combat ends');
    }
    if ((n = at('Inquisitor', /^Bane$/))) {
      add('bane', 'Bane', n, 'rounds', 'Bane ' + many(n, 'round') + ' a day');
    }
    if ((n = at('Inquisitor', /^Discern Lies$/))) {
      add('discernLies', 'Discern lies', n, 'rounds', 'Discern lies ' + many(n, 'round') + ' a day');
    }
    if ((n = E.classLevel(ch, 'Rogue'))) {
      [['Minor Magic', 3, 'minorMagic'], ['Major Magic', 2, 'majorMagic']].forEach(function (t) {
        const slot = E.choiceSlots(ch).filter(function (s) { return s.cls === 'Rogue' && s.value === t[0]; })[0];
        if (!slot) return;
        add(t[2], t[0], t[1], 'uses', t[0] + ': ' + (slot.detail || 'choose the spell') + ' ' + t[1]
          + ' a day · caster level ' + n);
      });
    }
    if ((n = at('Summoner', /^Summon Monster/))) {
      const uses = Math.max(0, 3 + base.cha);
      add('summonMonster', 'Summon monster', uses, 'uses', 'Summon monster ' + ['I', 'II', 'III', 'IV'][Math.floor((Math.min(n, 7) - 1) / 2)]
        + ' ' + uses + ' a day, ' + n + ' minutes each');
    }
    if (at('Wizard', /^Arcane Bond$/) && (ch.choices || {})['Wizard|arcaneBond|1|0'] === 'Bonded object') {
      add('bondedObject', 'Bonded object', 1, 'uses', 'Bonded object: once a day, cast any one spell in your spellbook');
    }
    return out;
  };

  /* What a character has so many of a day, or a number of its own, by class. */
  E.classUses = function (ch, d) {
    const out = {};
    const base = E.abilityMods(ch);
    const barb = E.classLevel(ch, 'Barbarian');
    if (barb) out.rageRounds = Math.max(0, 4 + base.con) + 2 * (barb - 1) + 6 * featCount(ch, 'Extra Rage');

    const bard = E.classLevel(ch, 'Bard');
    if (bard) {
      out.performanceRounds = Math.max(0, 4 + base.cha) + 2 * (bard - 1) + 6 * featCount(ch, 'Extra Performance');
    }
    out.powers = E.powers(ch, d);
    out.daily = E.classDaily(ch, d);

    const alch = E.classLevel(ch, 'Alchemist');
    if (alch) {
      const dice = Math.ceil(alch / 2), intMod = d.mods.int;
      const focus = (ch.feats || []).filter(function (f) {
        return /Weapon Focus$/.test(f.name) && /^\s*bombs?\s*$/i.test(f.choice || '');
      }).length;
      out.bombs = {
        perDay: Math.max(0, alch + base.int + 2 * featCount(ch, 'Extra Bombs')),
        /* a ranged touch attack; Throw Anything gives +1 with splash weapons */
        attack: d.babBase + d.mods.dex + d.attackPenalty + (E.hasFeat(ch, 'Throw Anything') ? 1 : 0) + focus,
        damage: dice + 'd6' + (intMod ? ' ' + E.sign(intMod) : ''),
        splash: Math.max(0, dice + intMod),
        dc: 10 + Math.floor(alch / 2) + intMod,
        range: 20
      };
      out.bombs.kinds = bombKinds(ch, alch, intMod, out.bombs);
      out.bombs.precise = heldDiscovery(ch, 'Precise bombs') ? Math.max(0, intMod) : 0;
      out.mutagenMinutes = 10 * alch;
    }

    const shape = E.wildShapeLevel(ch);
    if (shape >= 4) out.wildShape = { perDay: shape >= 6 ? 2 : 1, hours: shape };

    const monk = E.classLevel(ch, 'Monk'), level = E.totalLevel(ch);
    const ki = E.archetypesOf(ch, 'Monk').map(function (a) { return a.ki; }).filter(Boolean)[0];
    if (monk >= 4 || (ki && monk >= ki.early)) {
      const fromLevel = monk >= 4 ? Math.floor(monk / 2) + (ki ? ki.bonus : 0) : 0;
      out.ki = {
        points: Math.max(0, fromLevel + base.wis + 2 * featCount(ch, 'Extra Ki'))
          + Math.floor(E.favoredCount(ch, 'ki') / 4),
        strike: monk >= 7 ? 'magic, cold iron and silver' : (monk >= 4 ? 'magic' : '')
      };
    }
    /* A monk who traded Stunning Fist away counts like anyone else if they take the feat. */
    const fistLv = monk && (E.classDef(ch, 'Monk').grants || []).some(function (g) { return g[0] === 'Stunning Fist'; })
      ? monk : 0;
    if (fistLv || E.hasFeat(ch, 'Stunning Fist')) {
      out.stunningFist = {
        perDay: fistLv + Math.floor((level - fistLv) / 4),
        dc: 10 + Math.floor(level / 2) + d.mods.wis,
        fatigue: fistLv >= 4
      };
    }
    /* Druid and ranger each use their own level; neither text says the levels add. */
    out.wildEmpathy = ['Druid', 'Ranger'].filter(function (c) { return classHas(ch, c, /^Wild Empathy$/); })
      .map(function (c) { return { cls: c, total: E.classLevel(ch, c) + d.mods.cha }; });
    return out;
  };

  /* Everything counted by the day, as one list for the sheet and the printout: the class numbers
     above, domain and bloodline powers, and a spontaneous caster's slots at each level. `used` is
     never more than `max`, so a total that has dropped does not show as overspent. */
  E.pools = function (ch, d) {
    const u = d.uses, out = [], used = ch.used || {};
    const add = function (p) {
      if (!(p.max > 0)) return;
      p.used = Math.min(p.max, Math.max(0, Math.floor(Number(used[p.key]) || 0)));
      p.left = p.max - p.used;
      out.push(p);
    };
    const own = function (key, name, max, unit) { add({ key: key, name: name, max: max, unit: unit, group: 'class' }); };
    own('rage', 'Rage', u.rageRounds, 'rounds');
    own('performance', 'Bardic performance', u.performanceRounds, 'rounds');
    own('bombs', 'Bombs', u.bombs && u.bombs.perDay, 'bombs');
    own('wildShape', 'Wild shape', u.wildShape && u.wildShape.perDay, 'uses');
    own('ki', 'Ki pool', u.ki && u.ki.points, 'points');
    own('stunningFist', 'Stunning Fist', u.stunningFist && u.stunningFist.perDay, 'uses');
    (u.daily || []).forEach(function (x) { own(x.key, x.name, x.max, x.unit); });
    (u.powers || []).forEach(function (p) {
      add({ key: p.key, name: p.name, max: p.uses, unit: p.unit, group: 'power', cls: p.cls, from: p.from });
    });
    (d.casting || []).forEach(function (c) {
      if (c.type !== 'spontaneous') return;
      Object.keys(c.slots).map(Number).sort(function (a, b) { return a - b; }).forEach(function (L) {
        if (L > 0) add({ key: 'slot|' + c.cls + '|' + L, name: c.cls + ' level ' + L + ' slots', max: c.slots[L],
          unit: 'slots', group: 'slot', cls: c.cls, level: L });
      });
    });
    return out;
  };
  E.setUsed = function (ch, key, n) {
    ch.used = ch.used || {};
    if (n > 0) ch.used[key] = n; else delete ch.used[key];
  };

  /* Bonuses that count against some things only, so they are written beside the totals. */
  E.defenses = function (ch) {
    const out = { dr: 0, saves: [], ac: [] };
    const alch = E.classLevel(ch, 'Alchemist'), fighter = E.classLevel(ch, 'Fighter');
    const barb = E.classLevel(ch, 'Barbarian'), rogue = E.classLevel(ch, 'Rogue');
    if (alch >= 2) out.saves.push('+' + (alch >= 5 ? 4 : 2) + ' on saves against poison');
    const bravery = fighter ? E.classFeatures(ch, 'Fighter', /^Bravery/).length : 0;
    if (bravery) out.saves.push('+' + bravery + ' Will against fear');
    if (classHas(ch, 'Monk', /^Still Mind$/)) out.saves.push('+2 on saves against enchantment (Still Mind)');
    const fear = archetypeSum(ch, 'saves');
    if (fear) out.saves.push('+' + fear + ' on saves against fear');
    if (classHas(ch, 'Cavalier', /^Banner$/)) {
      out.saves.push('+' + (2 + Math.floor(E.favoredCount(ch, 'banner') / 4)) + ' on saves against fear (banner)');
    }
    const trap = (classHas(ch, 'Barbarian', /^Trap Sense/)
      ? Math.floor(barb / 3) + Math.floor(E.favoredCount(ch, 'trapSense') / 2) : 0) +      /* these stack */
      (classHas(ch, 'Rogue', /^Trap Sense/) ? Math.floor(rogue / 3) : 0) + archetypeSum(ch, 'trap');
    if (trap) {
      out.saves.push('+' + trap + ' Reflex against traps');
      out.ac.push('+' + trap + ' dodge AC against traps');
    }
    /* Uncanny dodge from a second class is improved uncanny dodge instead (CRB). The
       barbarian's own 5th level already lists that. */
    if (classHas(ch, 'Barbarian', /^Uncanny Dodge$/) && classHas(ch, 'Rogue', /^Uncanny Dodge$/)) {
      out.ac.push('cannot be flanked (improved uncanny dodge, from two classes)');
    }
    if (E.favoredCount(ch, 'superstitious') && hasSuperstition(ch)) {
      out.saves.push('+' + (2 + Math.floor(barb / 4) + Math.floor(E.favoredCount(ch, 'superstitious') / 3))
        + ' on saves against spells, supernatural and spell-like abilities while raging (Superstitious)');
    }
    const resists = E.favoredResists(ch);
    Object.keys(resists).forEach(function (t) { out.saves.push('resist ' + t.toLowerCase() + ' ' + resists[t]); });
    maneuverLines(ch).forEach(function (t) { out.ac.push(t); });
    if (classHas(ch, 'Barbarian', /^Damage Reduction/)) out.dr += 1;
    out.dr += archetypeSum(ch, 'dr');
    E.rageResistances(ch).forEach(function (r) {
      out.saves.push('resist ' + r.type + ' ' + r.amount + (E.activeState(ch).rage ? '' : ' while raging'));
    });
    if (E.activeState(ch).rage) {
      out.dr += Math.min(3, E.choiceSlots(ch).filter(function (s) { return s.value === 'Increased Damage Reduction'; }).length);
    }
    return out;
  };

  /* Skills a raging barbarian may still use among those keyed to CHA, DEX or INT. */
  const RAGE_SKILLS = ['Acrobatics', 'Fly', 'Intimidate', 'Ride'];

  /* ------------------------------------------------------------------ defence / offence */
  E.armorDef = function (ch) { return D.ARMOR.find(function (a) { return a.name === ch.armor; }) || D.ARMOR[0]; };
  E.shieldDef = function (ch) { return D.SHIELDS.find(function (s) { return s.name === ch.shield; }) || D.SHIELDS[0]; };

  /* A class that grants it, or the feat. */
  E.armorProficient = function (ch, def) {
    if (def.type === 'none') return true;
    const feat = 'Armor Proficiency, ' + def.type.charAt(0).toUpperCase() + def.type.slice(1);
    return E.hasFeat(ch, feat) || E.classProficiency(ch, feat);
  };
  E.shieldProficient = function (ch, def) {
    if (def.type === 'none') return true;
    const feat = def.name === 'Shield, tower' ? 'Tower Shield Proficiency' : 'Shield Proficiency';
    return E.hasFeat(ch, feat) || E.classProficiency(ch, feat);
  };

  /* What the worn gear takes off attack rolls: the check penalty of anything the character is not
     proficient with, and a tower shield's own -2, which applies to anyone. */
  E.gearAttackPenalty = function (ch) {
    const armor = E.armorDef(ch), shield = E.shieldDef(ch);
    let n = 0;
    if (!E.armorProficient(ch, armor)) n += Math.min(0, (armor.acp || 0) + (ch.armorMw ? 1 : 0));
    if (!E.shieldProficient(ch, shield)) n += Math.min(0, (shield.acp || 0) + (ch.shieldMw ? 1 : 0));
    if (shield.name === 'Shield, tower') n -= 2;
    return n;
  };

  E.magicEffectTotal = function (ch, key) {
    let best = 0;
    (ch.magic || []).forEach(function (mi) {
      const def = D.MAGIC_ITEMS.find(function (x) { return x.name === mi.name; });
      if (def && def.eff && def.eff[key]) best = Math.max(best, def.eff[key]);
    });
    return best;
  };

  E.derive = function (ch) {
    const d = {};
    const on = E.activeState(ch), temp = E.tempAbilities(ch), baseScores = E.abilityScores(ch);
    const scores = {}, mods = {};
    ABIL.forEach(function (k) { scores[k] = baseScores[k] + temp[k]; mods[k] = E.mod(scores[k]); });
    d.on = on; d.temp = temp; d.baseAbilities = baseScores;
    const lvl = E.totalLevel(ch);
    /* In wild shape the gear melds into the body: armor and shield do nothing at all. */
    const form = E.activeForm(ch);
    d.form = form;
    const worn = form ? Object.assign({}, ch, { armor: 'None', shield: 'None', armorEnh: 0, shieldEnh: 0,
      armorMw: false, shieldMw: false }) : ch;
    const size = form ? form.size : 0;                /* to AC and attacks: Small +1, Large -1 */
    const armor = E.armorDef(worn), shield = E.shieldDef(worn);
    d.abilities = scores; d.mods = mods; d.level = lvl;

    /* --- BAB and saves, summed per class --- */
    let bab = 0, fort = 0, ref = 0, will = 0;
    (ch.levels || []).forEach(function (entry) {
      const c = D.CLASS_BY_NAME[entry.cls];           /* no archetype changes BAB or saves */
      if (!c) return;
      bab += E.babFor(c.bab, entry.n);
      fort += E.saveFor(c.saves.fort, entry.n);
      ref  += E.saveFor(c.saves.ref, entry.n);
      will += E.saveFor(c.saves.will, entry.n);
    });
    d.babBase = bab + (ch.babMisc || 0);

    const featSave = { fort: 0, ref: 0, will: 0 };
    (ch.feats || []).forEach(function (f) {
      const def = D.FEAT_BY_NAME[f.name];
      if (def && def.eff) {
        if (def.eff.fort) featSave.fort += def.eff.fort;
        if (def.eff.ref) featSave.ref += def.eff.ref;
        if (def.eff.will) featSave.will += def.eff.will;
      }
    });
    const cloak = E.magicEffectTotal(ch, 'saveAll');
    d.saves = {
      fort: { base: fort, ability: mods.con, feat: featSave.fort, item: cloak, misc: ch.saveMisc.fort || 0 },
      ref:  { base: ref,  ability: mods.dex, feat: featSave.ref,  item: cloak, misc: ch.saveMisc.ref || 0 },
      will: { base: will, ability: mods.wis, feat: featSave.will, item: cloak, misc: ch.saveMisc.will || 0 }
    };
    const familiar = E.familiar(ch);
    ['fort', 'ref', 'will'].forEach(function (k) {
      const s = d.saves[k];
      s.temp = k === 'will' && on.rage ? 2 : 0;         /* rage: +2 morale on Will */
      /* Divine grace: the CHA bonus on every save. A familiar may add to one. */
      const grace = classHas(ch, 'Paladin', /^Divine Grace$/) ? Math.max(0, mods.cha) : 0;
      const pet = (familiar && familiar.gives.save && familiar.gives.save[k]) || 0;
      const ard = (ch.arduin && ch.arduin.mods && ch.arduin.mods[k]) || 0;
      s.cls = grace + pet + ard;
      s.clsNote = [grace ? 'divine grace +' + grace : '', pet ? 'familiar +' + pet : '',
        ard ? 'Arduin ' + (ard > 0 ? '+' : '') + ard : ''].filter(Boolean).join(' · ');
      s.total = s.base + s.ability + s.feat + s.item + s.misc + s.temp + s.cls;
    });

    /* --- encumbrance --- */
    const carryLight = D.CARRY_LIGHT[Math.min(30, Math.max(1, scores.str))] || 0;
    const load = E.totalWeight(ch);
    d.carry = { light: carryLight, medium: carryLight * 2, heavy: Math.round(carryLight * 3 / 5) * 5, current: load };   /* the table's maximum */
    d.loadLevel = load <= carryLight ? 'light' : (load <= carryLight * 2 ? 'medium' : 'heavy');
    const loadEff = D.LOAD_EFFECTS[d.loadLevel];

    /* --- AC --- */
    /* Fighter armor training: +1 max DEX and -1 check penalty at 3rd, and again every four levels. */
    const training = armorTraining(ch);
    const armorMaxDex = armor.mx === null ? 99 : armor.mx + training;
    const shieldMaxDex = shield.mx === null ? 99 : shield.mx;
    const loadMaxDex = loadEff.maxDex === null ? 99 : loadEff.maxDex;
    const maxDex = Math.min(armorMaxDex, shieldMaxDex, loadMaxDex);
    const dexToAc = Math.min(mods.dex, maxDex);

    const bracers = form ? 0 : E.magicEffectTotal(ch, 'armorBonus');
    const armorBonus = Math.max(armor.ac + (worn.armorEnh || 0), bracers);
    let shieldBonus = shield.ac + (worn.shieldEnh || 0);
    /* Shield Focus raises a shield's own bonus: nothing without one, and nothing against touch. */
    if (shield.ac) (ch.feats || []).forEach(function (f) {
      const def = D.FEAT_BY_NAME[f.name];
      if (def && def.eff && def.eff.shieldAc) shieldBonus += def.eff.shieldAc;
    });
    /* What the bloodline powers add to the totals. */
    const blood = E.powers(ch).reduce(function (sum, p) {
      Object.keys(p.adds || {}).forEach(function (k) { sum[k] = (sum[k] || 0) + p.adds[k]; });
      return sum;
    }, {});
    /* The natural armor of a form, a mutagen and a bloodline are the same kind of bonus: the
       highest one. */
    const otherNatural = Math.max(on.mutagen ? 2 : 0, form ? form.natural : 0);
    d.bloodNatural = (blood.natural || 0) > otherNatural ? blood.natural : 0;
    d.bloodInit = blood.init || 0;
    const natural = (ch.acMisc.natural || 0) + E.magicEffectTotal(ch, 'natural') +
      Math.max(otherNatural, d.bloodNatural) + archetypeSum(ch, 'natural', d.loadLevel);
    const rageAc = on.rage ? -2 : 0;                  /* a penalty to AC is a penalty to CMD too */
    const deflect = (ch.acMisc.deflection || 0) + E.magicEffectTotal(ch, 'deflect');
    let dodge = (ch.acMisc.dodge || 0) + archetypeSum(ch, 'dodge', d.loadLevel);
    (ch.feats || []).forEach(function (f) {
      const def = D.FEAT_BY_NAME[f.name];
      if (def && def.eff && def.eff.ac) dodge += def.eff.ac;
    });
    /* Monk AC bonus (WIS + level scaling) applies only when unarmored and unencumbered. */
    let monkAc = 0;
    const monkLv = E.classLevel(ch, 'Monk');
    /* Armor, a shield or a medium load take away the AC bonus, fast movement and flurry. */
    d.monkFree = !!monkLv && worn.armor === 'None' && worn.shield === 'None' && d.loadLevel === 'light';
    if (d.monkFree) {
      monkAc = Math.max(0, mods.wis) + (monkLv >= 4 ? Math.floor(monkLv / 4) : 0);
    }
    d.ac = {
      base: 10, armor: armorBonus, shield: shieldBonus, dex: dexToAc, size: size,
      natural: natural, deflection: deflect, dodge: dodge, monk: monkAc, rage: rageAc,
      misc: ch.acMisc.misc || 0, maxDex: maxDex === 99 ? null : maxDex
    };
    d.ac.total = 10 + armorBonus + shieldBonus + dexToAc + natural + deflect + dodge + monkAc + rageAc + size + (ch.acMisc.misc || 0);
    d.ac.touch = 10 + dexToAc + deflect + dodge + monkAc + rageAc + size + (ch.acMisc.misc || 0);
    /* Flat-footed loses a Dexterity bonus, never a Dexterity penalty (CRB p.567). */
    d.ac.flatFooted = 10 + armorBonus + shieldBonus + Math.min(0, dexToAc) + natural + deflect + monkAc + rageAc + size + (ch.acMisc.misc || 0);
    /* Uncanny dodge keeps the Dexterity bonus, and dodge bonuses are lost only along with it. */
    d.uncanny = E.uncannyDodge(ch);
    if (d.uncanny) d.ac.flatFooted = d.ac.total;

    /* --- armor check penalty & arcane spell failure --- */
    /* Armor and shield check penalties stack with each other. Encumbrance does NOT stack
       with armor — you apply whichever is worse (CRB p.171). */
    /* Armor training eases the armor only, never a shield or a load. */
    const armorAcp = Math.min(0, (armor.acp || 0) + (worn.armorMw ? 1 : 0) + training);
    const shieldAcp = Math.min(0, (shield.acp || 0) + (worn.shieldMw ? 1 : 0));
    d.acp = Math.min(armorAcp + shieldAcp, loadEff.acp, 0);
    d.asf = (armor.asf || 0) + (shield.asf || 0);
    d.acpNoArmor = Math.min(shieldAcp, loadEff.acp, 0);   /* for an Acrobat in light armor */

    /* --- initiative --- */
    let init = mods.dex + (ch.initMisc || 0);
    (ch.feats || []).forEach(function (f) {
      const def = D.FEAT_BY_NAME[f.name];
      if (def && def.eff && def.eff.init) init += def.eff.init;
    });
    if (E.classLevel(ch, 'Inquisitor') >= 2) init += mods.wis;   /* Cunning Initiative */
    d.init = init + archetypeSum(ch, 'init') + d.bloodInit;

    /* --- speed --- */
    let speed = 30;
    /* A trained Fighter is not slowed by medium armor from 3rd, or by heavy from 7th. */
    if ((armor.type === 'medium' && training < 1) || (armor.type === 'heavy' && training < 2)) speed = 20;
    if (d.loadLevel !== 'light') speed = Math.min(speed, 20);
    if (classHas(ch, 'Barbarian', /^Fast Movement$/) && armor.type !== 'heavy' && d.loadLevel !== 'heavy') speed += 10;
    /* A monk's fast movement is an enhancement bonus, as an item's speed is: the higher one. */
    const monkFast = monkLv >= 3 && d.monkFree ? (monkLv >= 6 ? 20 : 10) : 0;
    (ch.feats || []).forEach(function (f) {
      const def = D.FEAT_BY_NAME[f.name];
      if (!def || !def.eff || !def.eff.speed) return;
      /* Fleet: no or light armor, and not slowed by a load. */
      if (def.eff.lightOnly && !((armor.type === 'none' || armor.type === 'light') && d.loadLevel === 'light')) return;
      speed += def.eff.speed;
    });
    const enhance = Math.max(monkFast, E.magicEffectTotal(ch, 'speed'));
    speed += enhance + (ch.speedMisc || 0);
    /* Swift Foot is an enhancement bonus: it does not add to one an item already gives. */
    const swift = Math.max(0, E.swiftFoot(ch) - enhance);
    d.speedNote = '';
    if (swift) {
      if (E.activeState(ch).rage) speed += swift;
      d.speedNote = 'Swift Foot +' + swift + ' ft.' + (E.activeState(ch).rage ? ' counted' : ' while raging');
    }
    /* A form has its own speed, which the player types; left blank, the character's shows. */
    const formSpeed = form && ((ch.forms || {})[form.key] || {}).speed;
    if (formSpeed !== undefined && formSpeed !== null && formSpeed !== '') speed = Number(formSpeed) || 0;
    d.speed = speed;
    d.speedRun = speed * 4;

    /* --- CMB / CMD --- */
    const agile = E.hasFeat(ch, 'Agile Maneuvers');
    const cmbAbility = agile || size >= 2 ? mods.dex : mods.str;     /* Tiny uses DEX */
    d.attackPenalty = E.gearAttackPenalty(worn);   /* a combat maneuver is an attack roll too */
    /* Power Attack: -1 on melee attacks and maneuvers, one more for every +4 base attack. */
    d.powerAttack = on.powerAttack && d.babBase >= 1 ? 1 + Math.floor(d.babBase / 4) : 0;
    /* Maneuver Training: from 3rd, monk level stands for the monk's base attack in CMB only. */
    d.maneuverTraining = classHas(ch, 'Monk', /^Maneuver Training$/) ? monkLv - E.babFor('threeq', monkLv) : 0;
    d.cmb = d.babBase + d.maneuverTraining + cmbAbility + d.attackPenalty - d.powerAttack - size + (ch.cmbMisc || 0);
    d.cmd = 10 + d.babBase + mods.str + mods.dex + deflect + dodge + monkAc + rageAc - size + (ch.cmdMisc || 0);

    /* --- hit points --- */
    d.hp = E.hitPoints(ch, mods.con);

    /* --- attack routine --- */
    d.attackSeq = E.attackSequence(d.babBase);
    d.melee = d.babBase + mods.str + d.attackPenalty - d.powerAttack + size;
    d.ranged = d.babBase + mods.dex + d.attackPenalty + size;

    /* --- weapons --- */
    d.weapons = (ch.weapons || []).map(function (w) { return E.weaponLine(ch, w, d); });
    d.natural = form ? E.naturalAttacks(ch, d) : E.ownAttacks(ch, d);
    /* A monk's fist is always there, listed as a weapon or not. */
    d.unarmed = monkLv && !form ? E.weaponLine(ch, { name: 'Unarmed strike' }, d) : null;

    /* --- skills --- */
    d.skills = E.skillTable(ch, d);
    d.uses = E.classUses(ch, d);
    d.defense = E.defenses(ch);
    d.companion = E.companion(ch);
    d.eidolon = E.eidolon(ch);
    d.skillRanks = E.skillRankBudget(ch);

    /* --- spellcasting --- */
    d.casting = E.castingSummary(ch, mods);

    /* --- money & weight --- */
    d.wealthGp = E.wealthInGp(ch);
    d.gearValueGp = E.gearValue(ch);

    /* --- manual overrides -------------------------------------------------------------
       Added 2026-09-10 (owner: "I would like the ability to edit every field"). Everything
       above is DERIVED; this is the one place a person's typed number beats the derivation.

       It runs LAST, on purpose. Anything earlier would feed an overridden value back into
       further math — an overridden BAB would silently change CMB, CMD and the whole attack
       sequence, so a single typed number would rewrite half the sheet. Overriding a total
       means "print this number here", nothing more.

       `d.overridden` names which totals are a person's word rather than the sheet's, so the UI
       can mark them and validate() can say so out loud. The computed value is kept in
       `d.computed` so the reset button has something to go back to and the player can see what
       the sheet thinks it should be. */
    d.overridden = {}; d.computed = {};
    E.applyOverrides(ch, d);

    /* Warnings judge the character, not the moment: nothing switched on counts for them. */
    d.warnings = on.rage || on.mutagen || on.powerAttack || on.form
      ? E.derive(Object.assign({}, ch, { active: {} })).warnings
      : E.validate(ch, d);
    return d;
  };

  /* The override map: where each key writes, and what it is called on screen. Adding a stat to
     this table is all that is needed to make it overridable. */
  E.OVERRIDABLE = [
    { key: 'ac',         label: 'AC',              get: function (d) { return d.ac.total; },      set: function (d, v) { d.ac.total = v; } },
    { key: 'touch',      label: 'Touch AC',        get: function (d) { return d.ac.touch; },      set: function (d, v) { d.ac.touch = v; } },
    { key: 'flatFooted', label: 'Flat-footed AC',  get: function (d) { return d.ac.flatFooted; }, set: function (d, v) { d.ac.flatFooted = v; } },
    { key: 'fort',       label: 'Fortitude',       get: function (d) { return d.saves.fort.total; }, set: function (d, v) { d.saves.fort.total = v; } },
    { key: 'ref',        label: 'Reflex',          get: function (d) { return d.saves.ref.total; },  set: function (d, v) { d.saves.ref.total = v; } },
    { key: 'will',       label: 'Will',            get: function (d) { return d.saves.will.total; }, set: function (d, v) { d.saves.will.total = v; } },
    { key: 'bab',        label: 'Base attack',     get: function (d) { return d.babBase; },       set: function (d, v) { d.babBase = v; } },
    { key: 'init',       label: 'Initiative',      get: function (d) { return d.init; },          set: function (d, v) { d.init = v; } },
    { key: 'speed',      label: 'Speed',           get: function (d) { return d.speed; },         set: function (d, v) { d.speed = v; d.speedRun = v * 4; } },
    { key: 'cmb',        label: 'CMB',             get: function (d) { return d.cmb; },           set: function (d, v) { d.cmb = v; } },
    { key: 'cmd',        label: 'CMD',             get: function (d) { return d.cmd; },           set: function (d, v) { d.cmd = v; } },
    { key: 'hpMax',      label: 'Max HP',          get: function (d) { return d.hp.max; },        set: function (d, v) { d.hp.max = v; } }
  ];

  E.applyOverrides = function (ch, d) {
    const ov = (ch && ch.overrides) || {};
    E.OVERRIDABLE.forEach(function (o) {
      const raw = ov[o.key];
      /* An override is a number someone typed. null, '' and undefined all mean "not set" —
         distinguishing them matters, because 0 is a legitimate override (a BAB of 0, a speed of
         0 for someone who cannot move) and `if (!raw)` would throw it away. */
      if (raw === undefined || raw === null || raw === '') return;
      const n = Number(raw);
      if (!isFinite(n)) return;
      d.computed[o.key] = o.get(d);
      o.set(d, n);
      d.overridden[o.key] = true;
    });
    return d;
  };

  /* The party has to share a tongue (owner): every character speaks Nemedian for nothing. Worked
     out rather than stored, so it also reaches characters saved before the rule, and cannot be
     removed by hand. */
  E.freeLanguages = function (ch) {
    const native = E.nativeLanguage(ch), home = E.homelandLanguage(ch), out = [];
    if (home && home !== native) out.push({ name: home, from: 'homeland' });
    if (native !== 'Nemedian' && home !== 'Nemedian') out.push({ name: 'Nemedian', from: 'free' });
    return out;
  };

  /* Everyone speaks the language of their homeland for nothing (owner). It is the native one unless
     the box says otherwise, and then it is free beside it. Worked out, not stored, so it follows a
     change of homeland and reaches characters saved before the rule. */
  E.homelandLanguage = function (ch) { return D.HOMELAND_LANGUAGE[ch.homeland] || ''; };
  E.nativeLanguage = function (ch) { return ch.nativeLanguage || E.homelandLanguage(ch); };

  /* The learned languages without "Common" (no such tongue here) or a repeat of one already had,
     native or free. An empty entry is a row still waiting for a choice, so it stays. */
  E.cleanLanguages = function (ch) {
    const had = ['common'].concat(E.nativeLanguage(ch) || [])
      .concat(E.freeLanguages(ch).map(function (f) { return f.name; }))
      .map(function (n) { return n.toLowerCase(); });
    return (ch.languages || []).filter(function (l) {
      return had.indexOf(String(l || '').trim().toLowerCase()) < 0;
    });
  };

  /* How many languages may be learned on top of the native, free and class ones: one per point of
     INT modifier and per rank in Linguistics (CRB), two for Cosmopolitan, and two or four for the
     rogue talent Guileful Polyglot (APG). `used` counts the rows that name a language. */
  E.languageBudget = function (ch) {
    const from = [], add = function (label, n) { if (n > 0) from.push({ label: label, n: n }); };
    const ranks = Number(((ch.skills || {}).Linguistics || {}).ranks) || 0;
    add('INT', E.abilityMods(ch).int);
    add('Linguistics', ranks);
    add('Cosmopolitan', E.hasFeat(ch, 'Cosmopolitan') ? 2 : 0);
    const polyglot = E.choiceSlots(ch).some(function (s) { return s.value === 'Guileful Polyglot'; });
    add('Guileful Polyglot', polyglot ? (ranks ? 4 : 2) : 0);
    const total = from.reduce(function (s, f) { return s + f.n; }, 0);
    const used = E.cleanLanguages(ch).filter(function (l) { return String(l || '').trim(); }).length;
    return { total: total, used: used, left: total - used, from: from };
  };

  /* Extra traits the Arduin result hands out. The number typed in its dialog wins; where none was
     ever set, a result whose text says a trait is gained counts one (the Mage chart's Paranoid). */
  /* The Arduin roll, for a character who has none. The charts belong to the game and are read
     from it (import_twosnakes.js); the chart for each class and the "roll again" rule are the
     game's own. One roll per character: once thrown, the same entry comes back. */
  E.ARDUIN_CHART_NAMES = { Warrior: 'Warrior', Mage: 'Mage', HolyMan: 'Holy Man', SneakyType: 'Sneaky Type' };
  E.ARDUIN_CHART_FOR = { Sorcerer: 'Mage', Wizard: 'Mage', Alchemist: 'Mage', Barbarian: 'Warrior',
    Fighter: 'Warrior', Ranger: 'Warrior', Monk: 'Warrior', Rogue: 'SneakyType', Bard: 'SneakyType',
    Cleric: 'HolyMan', Druid: 'HolyMan', Paladin: 'HolyMan' };
  E.rollArduin = function (ch, charts, chartKey, rng) {
    const copy = function (o) { return JSON.parse(JSON.stringify(o)); };
    if (ch.arduinRolled) { ch.arduin = copy(ch.arduinRolled); return true; }
    const entries = charts && charts[chartKey] && charts[chartKey].entries;
    if (!entries) return false;
    for (let tries = 0; tries < 25; tries++) {
      const n = 1 + Math.floor((rng || Math.random)() * 100);
      const e = entries.filter(function (x) { return n >= x.lo && n <= x.hi; })[0];
      if (!e || e.reroll) continue;
      ch.arduinRolled = { title: e.title, text: e.text || '', roll: n, chartKey: chartKey,
        mods: copy(e.mods || {}), needsDM: !!e.needsDM };
      ch.arduin = copy(ch.arduinRolled);
      return true;
    }
    return false;
  };

  E.arduinTraits = function (a) {
    if (!a) return 0;
    if (typeof a.traits === 'number') return Math.max(0, Math.floor(a.traits) || 0);
    return /\bgains?\b[^.]*\btraits?\b/i.test(a.text || '') ? 1 : 0;
  };

  /* How many traits a character may have: two, two more for the Additional Traits feat, and
     whatever Arduin grants. `used` counts the rows that name a trait, the DM's own included. */
  E.traitBudget = function (ch) {
    const from = [], add = function (label, n) { if (n > 0) from.push({ label: label, n: n }); };
    add('Additional Traits', E.hasFeat(ch, 'Additional Traits') ? 2 : 0);
    add('Arduin', E.arduinTraits(ch.arduin));
    const total = from.reduce(function (s, f) { return s + f.n; }, 2);
    const used = (ch.traits || []).filter(function (t) { return String(t || '').trim(); }).length;
    return { total: total, used: used, left: total - used, from: from };
  };

  /* Languages a class teaches, on top of the ones picked. */
  E.classLanguages = function (ch) {
    return E.classLevel(ch, 'Druid') ? [{ name: 'Druidic', from: 'Druid' }] : [];
  };

  E.classLevel = function (ch, name) {
    let n = 0;
    (ch.levels || []).forEach(function (l) { if (l.cls === name) n += l.n || 0; });
    return n;
  };

  /* Every feat handed out free: by a class, or by a rogue talent. */
  const TALENT_FEATS = { 'Finesse Rogue': 'Weapon Finesse', 'Combat Swipe': 'Improved Steal' };
  E.freeFeats = function (ch) {
    const out = [];
    const add = function (name, cls, text) {
      if (!out.some(function (x) { return x.name === name; })) out.push({ name: name, cls: cls, text: text });
    };
    (ch.levels || []).forEach(function (l) {
      const c = E.classDef(ch, l.cls);
      ((c && c.grants) || []).forEach(function (g) { if (g[1] <= l.n) add(g[0], c.name, g[2]); });
    });
    if (E.classLevel(ch, 'Rogue')) {
      E.choiceSlots(ch).forEach(function (s) {
        if (s.cls === 'Rogue' && TALENT_FEATS[s.value]) add(TALENT_FEATS[s.value], s.cls);
      });
    }
    if (E.schoolHasPower(ch, 'Counterspell Mastery') && E.classLevel(ch, 'Wizard') >= 6) {
      add('Improved Counterspell', 'Wizard', 'Counterspell Mastery');
    }
    return out;
  };

  /* The class that hands this feat out free at the character's level, or ''. */
  E.grantedBy = function (ch, name) {
    const got = E.freeFeats(ch).filter(function (x) { return x.name === name; })[0];
    return got ? got.cls : '';
  };

  /* A weapon typed beside a feat: case, spacing and punctuation do not matter, and
     "short sword" or "shortsword" is the table's "Sword, short". */
  E.sameWeapon = function (choice, name) {
    const squash = function (s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ''); };
    const want = squash(choice), parts = String(name || '').split(',');
    if (!want) return false;
    return want === squash(name) || (parts.length === 2 && want === squash(parts[1] + parts[0]));
  };

  const WEAPON_FEATS = ['Weapon Focus', 'Greater Weapon Focus', 'Weapon Specialization',
    'Greater Weapon Specialization', 'Improved Critical', 'Martial Weapon Proficiency', 'Exotic Weapon Proficiency'];
  /* Says why a weapon feat is adding nothing, or '' when its weapon is one the sheet knows. */
  E.featChoiceProblem = function (ch, f) {
    if (f.name === 'Skill Focus') {
      const typed = String(f.choice || '').trim();
      if (!typed) return 'no skill typed in its box, so it adds nothing.';
      return E.skillNamed(typed) ? '' : 'no skill is called "' + typed + '", so it adds nothing.';
    }
    if (WEAPON_FEATS.indexOf(f.name) < 0) return '';
    const choice = String(f.choice || '').trim();
    if (!choice) return 'no weapon typed in its box, so it adds nothing.';
    if (/Weapon Focus$/.test(f.name) && /^(ray|grapple)s?$/i.test(choice)) return '';
    if (/Weapon Focus$/.test(f.name) && /^bombs?$/i.test(choice) && E.classLevel(ch, 'Alchemist')) return '';
    if (E.hasFeralMutagen(ch) && /^(claw|bite)s?$/i.test(choice)) return '';
    const known = D.WEAPONS.concat(ch.weapons || []).some(function (w) { return E.sameWeapon(choice, w.name); }) ||
      Object.keys(ch.forms || {}).some(function (k) {
        return (ch.forms[k].attacks || []).some(function (a) { return E.sameNatural(choice, a.name); });
      });
    return known ? '' : 'no weapon is called "' + choice + '", so it adds nothing.';
  };

  /* 6: a class that grants a proficiency meets a feat that asks for it. */
  E.classProficiency = function (ch, feat) {
    const armor = /^Armor Proficiency, (Light|Medium|Heavy)$/.exec(feat);
    return (ch.levels || []).some(function (l) {
      const c = E.classDef(ch, l.cls);
      const al = (c && c.prof && c.prof.armor) || [], wl = (c && c.prof && c.prof.weapons) || [];
      if (feat === 'Shield Proficiency') return al.some(function (x) { return x.indexOf('shields') === 0; });
      if (feat === 'Tower Shield Proficiency') return al.indexOf('shields (incl. tower)') >= 0;
      if (feat === 'Simple Weapon Proficiency') return wl.indexOf('simple') >= 0;
      if (!armor) return false;
      const type = armor[1].toLowerCase();
      return al.indexOf('all') >= 0 || al.some(function (x) { return x.indexOf(type) === 0; });
    });
  };

  E.hasFeat = function (ch, name) {
    return (ch.feats || []).some(function (f) { return f.name === name; }) || !!E.grantedBy(ch, name);
  };

  /* A typed current HP is damage taken, so it moves with the maximum whatever moved it: a
     level, a CON item, an edited score. currentOf is the maximum it was last measured against.
     A blank current follows the maximum by itself. */
  E.followMaxHp = function (ch, max) {
    const hp = ch.hp;
    if (hp.current === null || hp.current === undefined) { delete hp.currentOf; return false; }
    const moved = typeof hp.currentOf === 'number' ? max - hp.currentOf : 0;
    hp.current += moved;
    hp.currentOf = max;
    return moved !== 0;
  };

  /* Hit points: level 1 is the class's full hit die by default, later levels use entered
     rolls (or the PF average, rounded up, when a roll is blank). */
  E.hitPoints = function (ch, conMod) {
    const track = E.trackView(ch);
    const perLevel = track.map(function (t) { return t.cls; });
    let total = 0; const detail = [];
    perLevel.forEach(function (cls, i) {
      const c = D.CLASS_BY_NAME[cls];
      const hd = c ? c.hd : 8;
      let roll;
      if (i === 0 && ch.hp.maxFirst) roll = hd;
      else if (track[i].hp !== undefined && track[i].hp !== null && track[i].hp !== '') roll = Number(track[i].hp);
      else roll = Math.floor(hd / 2) + 1;              /* PF average, rounded up */
      const line = roll + conMod;
      total += line;
      detail.push({ level: i + 1, cls: cls, hd: hd, roll: roll, con: conMod, total: line });
    });
    let toughness = 0;
    if (E.hasFeat(ch, 'Toughness')) toughness = Math.max(3, perLevel.length);
    const favored = ch.hp.favoredHp || 0;
    const misc = ch.hp.misc || 0;
    const pet = E.familiar(ch);
    const familiar = (pet && pet.gives.hp) || 0;
    const arduin = (ch.arduin && ch.arduin.mods && ch.arduin.mods.maxHp) || 0;
    const max = Math.max(perLevel.length, total + toughness + favored + misc + familiar + arduin);
    return {
      detail: detail, fromLevels: total, toughness: toughness, favored: favored, misc: misc, familiar: familiar,
      arduin: arduin, max: max,
      current: ch.hp.current === null || ch.hp.current === undefined ? max : ch.hp.current,
      temp: ch.hp.temp || 0, nonlethal: ch.hp.nonlethal || 0
    };
  };

  /* THE ORDER LEVELS WERE TAKEN IN. `levels` holds one count per class, which cannot say
     whether the third level was Fighter or Wizard. Hit point rolls used to be indexed by
     position in the grouped list, so adding a level to an earlier class row moved every later
     roll onto a different level. Each level now carries its own roll in `track`.

     Reconciles `track` with the class counts without mutating: levels removed come off the
     END of that class, new ones go on the end of the whole list. A record with no track is an
     old one, so its rolls are read from hp.rolls in the grouped order they were typed in. */
  E.trackView = function (ch) {
    const want = {}, order = [];
    (ch.levels || []).forEach(function (l) {
      if (want[l.cls] === undefined) { want[l.cls] = 0; order.push(l.cls); }
      want[l.cls] += l.n || 0;
    });
    const out = [], have = {};
    const had = ch.track || [];
    had.forEach(function (t) {
      have[t.cls] = (have[t.cls] || 0) + 1;
      if (have[t.cls] <= (want[t.cls] || 0)) out.push({ cls: t.cls, hp: t.hp });
      else have[t.cls]--;
    });
    const rolls = had.length ? [] : ((ch.hp && ch.hp.rolls) || []);
    order.forEach(function (cls) {
      for (let i = have[cls] || 0; i < want[cls]; i++) out.push({ cls: cls, hp: rolls[out.length] });
    });
    return out;
  };

  /* Write the reconciled track back, and fold two rows of one class into one — saves and BAB
     are computed per row, so "Fighter 1" twice is not the same as "Fighter 2". */
  E.syncTrack = function (ch) {
    ch.track = E.trackView(ch);
    if (ch.hp && ch.track.length) ch.hp.rolls = [];
    const rows = [], by = {};
    (ch.levels || []).forEach(function (l) {
      if (by[l.cls]) by[l.cls].n += l.n || 0;
      else { by[l.cls] = l; rows.push(l); }
    });
    if (rows.length !== (ch.levels || []).length) ch.levels = rows;
    return ch;
  };

  /* Changing a row's class keeps each of its levels in place in the order, with its roll. */
  E.changeClass = function (ch, index, cls) {
    E.syncTrack(ch);
    const old = ch.levels[index].cls;
    ch.levels[index].cls = cls;
    ch.track.forEach(function (t) { if (t.cls === old) t.cls = cls; });
    E.syncTrack(ch);
  };

  E.levelSequence = function (ch) {
    return E.trackView(ch).map(function (t) { return t.cls; });
  };

  /* ------------------------------------------------------------------ levelling up */
  E.MAX_LEVEL = 7;                      /* the class tables stop here */

  function clone(v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); }

  /* What a level changes, and therefore what undo puts back. Gear, notes, coin and the rest
     are left alone: undoing a level must not throw away an evening's shopping. */
  const LEVEL_FIELDS = ['levels', 'track', 'hp', 'favoredSkillRanks', 'feats', 'skills', 'spells', 'choices'];

  /* Levels of the favored class (the 1st level's class) whose bonus has not been taken. */
  E.favoredOwed = function (ch) {
    const first = E.levelSequence(ch)[0];
    if (!first) return 0;
    const alt = (ch.favoredAlt || []).filter(function (a) { return a && a.cls === first; }).length;
    return Math.max(0, E.classLevel(ch, first) - (ch.hp.favoredHp || 0) - (ch.favoredSkillRanks || 0) - alt);
  };

  /* `what` is 'hp', 'rank' or 'alt:<id>'. An alternate bonus records the class level it was taken
     at, which limits the spell it may give. */
  E.takeFavored = function (ch, what, at) {
    if (what === 'hp') ch.hp.favoredHp = (ch.hp.favoredHp || 0) + 1;
    if (what === 'rank') ch.favoredSkillRanks = (ch.favoredSkillRanks || 0) + 1;
    if (String(what).indexOf('alt:') !== 0) return false;
    const cls = E.levelSequence(ch)[0], def = E.favoredDef(ch, cls, String(what).slice(4));
    if (!def) return false;
    ch.favoredAlt = (ch.favoredAlt || []).concat([{ cls: cls, opt: def.id, at: at || E.classLevel(ch, cls), pick: '' }]);
    return true;
  };

  /* ------------------------------------------------- human favored class bonuses (APG) */
  /* Instead of the hit point or skill rank, a human may take the bonus for the favored class.
     Read from the Advanced Player's Guide (PSRD-Data, Humans > Favored Class Options). They
     stack with themselves; a fraction is rounded down. `kind` is what each one asks for. */
  const alt = function (id, name, kind) { return { id: id, name: name, kind: kind || '' }; };
  const known = function () { return [alt('spell', '+1 spell known', 'spell')]; };
  E.HUMAN_FAVORED = {
    Alchemist: [alt('formula', '+1 formula in your formula book', 'spell')],
    Barbarian: [alt('trapSense', '+1/2 to trap sense'), alt('superstitious', '+1/3 to the Superstitious rage power')],
    Bard: known(),
    Cavalier: [alt('banner', '+1/4 to your banner bonus')],
    Cleric: [alt('outsiders', '+1 on caster level checks against an outsider\u2019s spell resistance')],
    Druid: [alt('attitude', '+1/2 on Diplomacy and Intimidate to change an attitude')],
    Fighter: [alt('cmd', '+1 CMD against two combat maneuvers', 'maneuvers')],
    Inquisitor: known(),
    Monk: [alt('ki', '+1/4 ki point')],
    Oracle: known(),
    Paladin: [alt('energy', '+1 resistance to one kind of energy', 'energy')],
    Ranger: [alt('compHp', '+1 hit point for your animal companion'), alt('compRank', '+1 skill rank for your animal companion')],
    Rogue: [alt('talent', '+1/6 of a rogue talent')],
    Sorcerer: known(),
    Summoner: [alt('eidHp', '+1 hit point for your eidolon'), alt('eidRank', '+1 skill rank for your eidolon')],
    Witch: [alt('familiarSpell', '+1 spell for your familiar', 'spell')],
    Wizard: [alt('bookSpell', '+1 spell in your spellbook', 'spell')]
  };
  E.MANEUVERS = ['Bull rush', 'Dirty trick', 'Disarm', 'Drag', 'Grapple', 'Overrun', 'Reposition', 'Steal', 'Sunder', 'Trip'];
  E.favoredDef = function (ch, cls, id) {
    if (ch.race !== 'Human') return null;
    return (E.HUMAN_FAVORED[cls] || []).filter(function (a) { return a.id === id; })[0] || null;
  };

  /* The alternate bonuses that count: those of the favored class. */
  E.favoredAlts = function (ch) {
    const first = E.levelSequence(ch)[0];
    return (ch.favoredAlt || []).filter(function (a) { return a && a.cls === first && E.favoredDef(ch, first, a.opt); });
  };
  E.favoredCount = function (ch, opt) {
    return E.favoredAlts(ch).filter(function (a) { return a.opt === opt; }).length;
  };

  /* A bonus spell is at least one level below the highest the class can cast, at the class level the
     bonus was taken. A wizard's spellbook and a witch's familiar hold every cantrip already, and an
     alchemist has no 0-level formulae. {min, max}; max below min when nothing qualifies yet. */
  E.favoredSpellRange = function (ch, cls, at) {
    const def = E.classDef(ch, cls), cast = def && def.casting;
    const min = cls === 'Wizard' || cls === 'Witch' || cls === 'Alchemist' ? 1 : 0;
    if (!cast) return { min: min, max: -1 };
    const top = Object.keys(cast.spd[at] || {}).map(Number).reduce(function (a, b) { return Math.max(a, b); }, -1);
    const can = Math.min(top, (E.abilityScores(ch)[cast.ability] || 0) - 10);
    return { min: min, max: can - 1 };
  };

  /* Why a spell may not be the pick of this bonus; '' when it may. */
  E.favoredSpellProblem = function (ch, entry, name) {
    const sp = D.SPELL_BY_NAME[name], key = D.CLASS_SPELL_KEY[entry.cls];
    if (!sp || sp.lv[key] === undefined) return name + ' is not on the ' + entry.cls + ' spell list.';
    const range = E.favoredSpellRange(ch, entry.cls, entry.at);
    if (sp.lv[key] < range.min || sp.lv[key] > range.max) {
      return name + ' is too high: it must be at least one level below the highest ' + entry.cls
        + ' level ' + entry.at + ' could cast.';
    }
    if (E.isBanned(name)) return name + ' is not allowed for players in this adventure.';
    return '';
  };

  /* The spells this bonus may still be: legal by level, and not already had another way. */
  E.favoredSpellOptions = function (ch, entry) {
    const key = D.CLASS_SPELL_KEY[entry.cls], range = E.favoredSpellRange(ch, entry.cls, entry.at);
    const had = {};
    ((ch.spells && ch.spells.known) || []).forEach(function (n) { had[n] = true; });
    E.classBonusSpells(ch, entry.cls, 9).forEach(function (b) { had[b.name] = true; });
    delete had[entry.pick];
    return D.SPELLS.filter(function (s) {
      return s.lv[key] !== undefined && s.lv[key] >= range.min && s.lv[key] <= range.max && !had[s.name];
    }).map(function (s) { return { name: s.name, level: s.lv[key] }; })
      .sort(function (a, b) { return a.level - b.level || a.name.localeCompare(b.name); });
  };

  /* What a level in `cls`, taking it to class level `at`, may choose: [[value, label]]. A spell is
     offered only once there is a level it can come from. */
  E.favoredChoices = function (ch, cls, at) {
    const out = [['hp', '+1 hit point'], ['rank', '+1 skill rank']];
    if (ch.race !== 'Human') return out;
    (E.HUMAN_FAVORED[cls] || []).forEach(function (a) {
      if (a.kind === 'spell') {
        const range = E.favoredSpellRange(ch, cls, at);
        if (range.max < range.min) return;
      }
      out.push(['alt:' + a.id, 'Human: ' + a.name]);
    });
    return out;
  };

  /* What is still to be chosen, or wrong, about one bonus taken; '' when nothing is. */
  E.favoredPickProblem = function (ch, entry) {
    const def = E.favoredDef(ch, entry.cls, entry.opt);
    if (!def) return '';
    if (def.kind === 'spell') {
      return entry.pick ? E.favoredSpellProblem(ch, entry, entry.pick) : 'choose the spell.';
    }
    if (def.kind === 'energy') return E.ENERGY_TYPES.indexOf(entry.pick) < 0 ? 'choose the kind of energy.' : '';
    if (def.kind === 'maneuvers') {
      const two = (Array.isArray(entry.pick) ? entry.pick : []).filter(function (m) { return E.MANEUVERS.indexOf(m) >= 0; });
      return two.length === 2 && two[0] !== two[1] ? '' : 'choose two different maneuvers.';
    }
    return '';
  };

  /* Paladin: {Fire: 2, ...}, each at most 10. */
  E.favoredResists = function (ch) {
    const out = {};
    E.favoredAlts(ch).forEach(function (a) {
      if (a.opt === 'energy' && E.ENERGY_TYPES.indexOf(a.pick) >= 0) out[a.pick] = Math.min(10, (out[a.pick] || 0) + 1);
    });
    return out;
  };
  /* Fighter: {Trip: 2, ...}, the CMD added against each. */
  E.favoredManeuvers = function (ch) {
    const out = {};
    E.favoredAlts(ch).forEach(function (a) {
      if (a.opt !== 'cmd' || !Array.isArray(a.pick)) return;
      a.pick.forEach(function (m, i) {
        if (E.MANEUVERS.indexOf(m) >= 0 && a.pick.indexOf(m) === i) out[m] = (out[m] || 0) + 1;
      });
    });
    return out;
  };
  const maneuverLines = function (ch) {
    const by = E.favoredManeuvers(ch), groups = {};
    Object.keys(by).sort().forEach(function (m) { (groups[by[m]] = groups[by[m]] || []).push(m.toLowerCase()); });
    return Object.keys(groups).map(Number).sort(function (a, b) { return b - a; }).map(function (n) {
      return '+' + n + ' CMD against ' + groups[n].join(', ');
    });
  };

  const hasSuperstition = function (ch) {
    return E.choiceSlots(ch).some(function (s) { return s.list === 'ragePower' && s.value === 'Superstitious'; });
  };
  /* Each bonus taken, in words: what it adds now, or what it is waiting for. */
  E.favoredNotes = function (ch, d) {
    const n = function (id) { return E.favoredCount(ch, id); };
    const out = [];
    const line = function (id, text) {
      if (n(id)) out.push('Favored class (human, taken ' + n(id) + (n(id) === 1 ? ' time' : ' times') + '): ' + text);
    };
    const part = function (id, per) { return Math.floor(n(id) / per); };
    const plural = function (k, word) { return '+' + k + ' ' + word + (k === 1 ? '' : 's'); };
    line('trapSense', '+' + part('trapSense', 2) + ' to trap sense'
      + (classHas(ch, 'Barbarian', /^Trap Sense/) ? ', counted in the trap bonus.' : ', once you have trap sense.'));
    line('superstitious', '+' + part('superstitious', 3) + ' to Superstitious'
      + (hasSuperstition(ch) ? '.' : ', once you take that rage power.'));
    line('banner', '+' + part('banner', 4) + ' to your banner bonus'
      + (classHas(ch, 'Cavalier', /^Banner$/) ? '.' : ', once you have the banner.'));
    line('outsiders', '+' + n('outsiders') + ' on caster level checks to overcome an outsider\u2019s spell resistance.');
    line('attitude', '+' + part('attitude', 2) + ' on Diplomacy and Intimidate checks to change a creature\u2019s '
      + 'attitude (not in the totals).');
    line('ki', plural(part('ki', 4), 'ki point') + (d.uses && d.uses.ki ? ', counted in the pool.' : ', once you have a ki pool.'));
    line('cmd', maneuverLines(ch).join('; ') || 'choose the maneuvers under Class Choices.');
    const resists = E.favoredResists(ch);
    line('energy', Object.keys(resists).length ? Object.keys(resists).map(function (t) {
      return t.toLowerCase() + ' resistance +' + resists[t];
    }).join(', ') + '.' : 'choose the kind of energy under Class Choices.');
    const pet = function (id, what, who, animal, typed) {
      line(id, '+' + n(id) + ' ' + what + ' for your ' + who
        + (!animal ? ', once you have one.' : typed ? '. Its hit points are typed in, so add this yourself.' : ', counted above.'));
    };
    const comp = d.companion && d.companion.sources.some(function (s) { return s.cls === 'Ranger'; }) ? d.companion : null;
    pet('compHp', n('compHp') === 1 ? 'hit point' : 'hit points', 'animal companion', comp, comp && comp.typedHp);
    pet('compRank', n('compRank') === 1 ? 'skill rank' : 'skill ranks', 'animal companion', comp, false);
    const eid = d.eidolon && d.eidolon.form ? d.eidolon : null;
    pet('eidHp', n('eidHp') === 1 ? 'hit point' : 'hit points', 'eidolon', eid, eid && eid.typedHp);
    pet('eidRank', n('eidRank') === 1 ? 'skill rank' : 'skill ranks', 'eidolon', eid, false);
    const talents = part('talent', 6);
    line('talent', talents ? talents + ' extra rogue talent, chosen under Class Choices.'
      : n('talent') + ' of the 6 needed for an extra rogue talent.');
    return out;
  };

  /* opts: {cls, hp, favored: 'hp'|'rank'|'', ability: 'str'..., first: 'hp'|'rank'} — `first` is a
     bonus still owed from an earlier level, so it is taken before the snapshot and undo keeps it. */
  E.levelUp = function (ch, opts) {
    E.syncTrack(ch);
    if (!opts || !D.CLASS_BY_NAME[opts.cls]) return false;
    if (E.totalLevel(ch) >= E.MAX_LEVEL) return false;
    if (opts.first && E.favoredOwed(ch) > 0) E.takeFavored(ch, opts.first);
    E.followMaxHp(ch, E.derive(ch).hp.max);   /* so that undo restores a measured total */
    /* Only a level in the favored class (the 1st level's) earns the bonus. */
    const favoredClass = E.levelSequence(ch)[0];
    const favored = !favoredClass || opts.cls === favoredClass ? opts.favored || '' : '';
    const snap = { levelUp: clone(ch.abilities.levelUp), took: favored };
    LEVEL_FIELDS.forEach(function (k) { snap[k] = clone(ch[k]); });
    ch.history = (ch.history || []).concat([snap]);

    const row = ch.levels.filter(function (l) { return l.cls === opts.cls; })[0];
    if (row) row.n += 1; else ch.levels.push({ cls: opts.cls, n: 1 });
    const hp = opts.hp === '' || opts.hp === undefined || opts.hp === null ? undefined : Number(opts.hp);
    ch.track.push({ cls: opts.cls, hp: hp });
    /* what was really taken, so that undo removes no more than that */
    if (!E.takeFavored(ch, favored) && String(favored).indexOf('alt:') === 0) snap.took = '';
    if (opts.ability && E.totalLevel(ch) % 4 === 0) {
      ch.abilities.levelUp[opts.ability] = (ch.abilities.levelUp[opts.ability] || 0) + 1;
    }
    E.followMaxHp(ch, E.derive(ch).hp.max);
    return true;
  };

  /* Takes the last level off. A choice made since that still fits one level lower stays, whenever
     it was made; only what no longer fits goes back, newest first. */
  E.undoLevel = function (ch) {
    const snap = (ch.history || []).slice(-1)[0];
    if (!snap) return false;
    ch.history = ch.history.slice(0, -1);
    E.followMaxHp(ch, E.derive(ch).hp.max);

    ch.levels = clone(snap.levels);
    const track = clone(snap.track);
    track.forEach(function (t, i) {
      const now = (ch.track || [])[i];
      if (now && now.cls === t.cls) t.hp = now.hp;      /* a roll corrected since stays corrected */
    });
    ch.track = track;

    /* Damage, temporary and nonlethal points happened in play, so ch.hp stays. */
    if (snap.took === undefined) {                      /* a snapshot from before `took` was kept */
      ch.hp.favoredHp = snap.hp.favoredHp;
      ch.favoredSkillRanks = snap.favoredSkillRanks;
    } else {
      if (snap.took === 'hp') ch.hp.favoredHp = Math.max(0, (ch.hp.favoredHp || 0) - 1);
      if (snap.took === 'rank') ch.favoredSkillRanks = Math.max(0, (ch.favoredSkillRanks || 0) - 1);
      if (String(snap.took).indexOf('alt:') === 0) {
        const at = (ch.favoredAlt || []).map(function (a) { return a && a.opt; }).lastIndexOf(snap.took.slice(4));
        if (at >= 0) ch.favoredAlt = ch.favoredAlt.filter(function (a, i) { return i !== at; });
      }
    }
    ch.hp.rolls = clone(snap.hp.rolls);

    if (E.abilityIncreasesSpent(ch) > E.abilityIncreasesEarned(ch)) ch.abilities.levelUp = clone(snap.levelUp);

    trimFeats(ch, snap);

    /* Class choices: those whose slot is still there. One that now needs a higher level goes
       back to what it was. */
    const picked = ch.choices || {}, kept = {};
    E.choiceSlots(ch).forEach(function (slot) {
      let v = picked[slot.key];
      if (slot.option && slot.option.lvl && slot.classLevel < slot.option.lvl) v = (snap.choices || {})[slot.key];
      if (v) kept[slot.key] = v;
    });
    ch.choices = kept;

    trimSkills(ch, snap);
    trimSpells(ch, snap);
    E.followMaxHp(ch, E.derive(ch).hp.max);
    return true;
  };

  /* Which entries of `list` were not in `before`, by position, matching one for one. */
  function addedSince(list, before, key) {
    const have = {};
    (before || []).forEach(function (x) { have[key(x)] = (have[key(x)] || 0) + 1; });
    const out = [];
    (list || []).forEach(function (x, i) {
      if (have[key(x)] > 0) have[key(x)]--; else out.push(i);
    });
    return out;
  }
  const featKey = function (f) { return f.name + '|' + (f.choice || ''); };

  function trimFeats(ch, snap) {
    while ((ch.feats || []).length > E.featsEarned(ch)) {
      const added = addedSince(ch.feats, snap.feats, featKey);
      if (!added.length) return;
      const d = E.derive(ch);
      const unmet = added.filter(function (i) {
        return E.featPrereqProblems(ch, d, ch.feats[i]).some(function (p) { return p.indexOf('check by hand') < 0; });
      });
      ch.feats.splice((unmet.length ? unmet : added).slice(-1)[0], 1);
    }
  }

  function trimSkills(ch, snap) {
    const lvl = E.totalLevel(ch), before = snap.skills || {};
    const was = function (k) { return Number((before[k] || {}).ranks) || 0; };
    Object.keys(ch.skills || {}).forEach(function (k) {
      const s = ch.skills[k];
      if ((Number(s.ranks) || 0) > lvl) s.ranks = Math.max(Math.min(was(k), s.ranks), lvl);
    });
    const budget = E.skillRankBudget(ch);
    let over = budget.spent - budget.total;
    Object.keys(ch.skills || {}).reverse().forEach(function (k) {
      const s = ch.skills[k];
      const take = Math.min(over, (Number(s.ranks) || 0) - was(k));
      if (take > 0) { s.ranks -= take; over -= take; }
    });
  }

  /* Spells added since that the lower level cannot cast, or past its spells known. */
  function trimSpells(ch, snap) {
    const list = ch.spells && ch.spells.known;
    if (!list) return;
    const before = (snap.spells && snap.spells.known) || [];
    const same = function (x) { return x; };
    const casting = E.castingSummary(ch, E.abilityMods(ch));
    const added = addedSince(list, before, same);
    for (let j = added.length - 1; j >= 0; j--) {
      const sp = D.SPELL_BY_NAME[list[added[j]]];
      if (!sp) continue;
      const can = casting.filter(function (c) { return sp.lv[c.listKey] !== undefined; });
      const castable = can.some(function (c) { return sp.lv[c.listKey] <= Math.max(0, c.maxSpellLevel); });
      const over = E.spellsKnownOver(ch, casting).some(function (o) {
        return can.some(function (c) { return c.cls === o.cls && sp.lv[c.listKey] === o.level; });
      });
      if (!castable || over) list.splice(added[j], 1);
    }
  }

  /* What an undo would take back, in words, for the confirm box. */
  E.undoPreview = function (ch) {
    const after = clone(ch);
    if (!E.undoLevel(after)) return null;
    const out = [];
    const gone = function (a, b, key) { return addedSince(a, b, key).map(function (i) { return a[i]; }); };
    gone(ch.favoredAlt || [], after.favoredAlt || [], function (a) { return JSON.stringify(a); }).forEach(function (a) {
      const def = E.favoredDef(ch, a.cls, a.opt);
      const pick = [].concat(a.pick || []).filter(Boolean).join(' and ');
      if (def) out.push('Favored class bonus: ' + def.name + (pick ? ' (' + pick + ')' : ''));
    });
    const feats = gone(ch.feats || [], after.feats || [], featKey);
    if (feats.length) out.push('Feats: ' + feats.map(function (f) { return f.name + (f.choice ? ' (' + f.choice + ')' : ''); }).join(', '));
    const picks = E.choiceSlots(ch).filter(function (s) { return s.value && (after.choices || {})[s.key] !== s.value; });
    if (picks.length) out.push('Class choices: ' + picks.map(function (s) { return s.value + ' (' + s.label + ')'; }).join(', '));
    const ranks = [];
    Object.keys(ch.skills || {}).forEach(function (k) {
      const lost = (Number(ch.skills[k].ranks) || 0) - (Number(((after.skills || {})[k] || {}).ranks) || 0);
      if (lost > 0) ranks.push(E.skillLabel(ch, k) + ' ' + lost);
    });
    if (ranks.length) out.push('Skill ranks: ' + ranks.join(', '));
    const spells = gone((ch.spells && ch.spells.known) || [], (after.spells && after.spells.known) || [], function (x) { return x; });
    if (spells.length) out.push('Spells: ' + spells.join(', '));
    ABIL.forEach(function (k) {
      const lost = (ch.abilities.levelUp[k] || 0) - (after.abilities.levelUp[k] || 0);
      if (lost > 0) out.push('Ability increase: +' + lost + ' ' + k.toUpperCase());
    });
    return out;
  };

  /* ------------------------------------------------------------------ class choices */
  /* [class, list, label, class levels that each grant one, how many at once] */
  const CHOICE_RULES = [
    ['Alchemist', 'discovery', 'Discovery', [2, 4, 6]],
    ['Barbarian', 'ragePower', 'Rage power', [2, 4, 6]],
    ['Bard', 'versatilePerformance', 'Versatile performance', [2, 6]],
    ['Cavalier', 'order', 'Order', [1]],
    ['Cleric', 'domain', 'Domain', [1], 2],
    ['Cleric', 'channel', 'Channel energy', [1]],
    ['Druid', 'natureBond', 'Nature bond', [1]],
    ['Fighter', 'weaponTraining', 'Weapon training group', [5]],
    ['Inquisitor', 'domain', 'Domain', [1]],
    ['Oracle', 'mystery', 'Mystery', [1]],
    ['Oracle', 'curse', 'Curse', [1]],
    ['Oracle', 'healing', 'Cure or inflict spells', [1]],
    ['Oracle', 'revelation', 'Revelation', [1, 3, 7]],
    ['Paladin', 'mercy', 'Mercy', [3, 6]],
    ['Paladin', 'divineBond', 'Divine bond', [5]],
    ['Ranger', 'favoredEnemy', 'Favored enemy', [1, 5]],
    ['Ranger', 'combatStyle', 'Combat style', [2]],
    ['Ranger', 'favoredTerrain', 'Favored terrain', [3]],
    ['Ranger', 'huntersBond', 'Hunter\u2019s bond', [4]],
    ['Ranger', 'favoredEnemyBoost', 'Favored enemy that gains +2 more', [5]],
    ['Rogue', 'rogueTalent', 'Rogue talent', [2, 4, 6]],
    ['Sorcerer', 'bloodline', 'Bloodline', [1]],
    ['Sorcerer', 'dragonType', 'Dragon type', [1]],
    ['Sorcerer', 'element', 'Element', [1]],
    ['Sorcerer', 'arcaneBond', 'Arcane bond', [1]],
    ['Witch', 'patron', 'Patron', [1]],
    ['Witch', 'hex', 'Hex', [1, 2, 4, 6]],
    ['Wizard', 'school', 'Arcane school', [1]],
    ['Wizard', 'opposition', 'Opposition school', [1], 2],
    ['Wizard', 'arcaneBond', 'Arcane bond', [1]],
    ['Wizard', 'physical', 'Physical enhancement', [1]],
    ['Witch', 'familiar', 'Familiar', [1]],
    ['Wizard', 'familiar', 'Familiar', [1]],
    ['Sorcerer', 'familiar', 'Familiar', [1]]
  ];

  /* Draconic bloodline, CRB. Kept here because js/data/choices.js is generated. */
  const DRAGON_TYPES = [
    ['Black', 'Acid', '60-foot line'], ['Blue', 'Electricity', '60-foot line'], ['Green', 'Acid', '30-foot cone'],
    ['Red', 'Fire', '30-foot cone'], ['White', 'Cold', '30-foot cone'], ['Brass', 'Fire', '60-foot line'],
    ['Bronze', 'Electricity', '60-foot line'], ['Copper', 'Acid', '60-foot line'], ['Gold', 'Fire', '30-foot cone'],
    ['Silver', 'Cold', '30-foot cone']
  ].map(function (t) {
    return { name: t[0], src: 'CRB', text: 'Energy type: ' + t[1] + '. Breath weapon: ' + t[2] + '.' };
  });

  /* Elemental bloodline, CRB. */
  const ELEMENTS = [
    ['Air', 'Electricity', 'Fly 60 feet (average)'], ['Earth', 'Acid', 'Burrow 30 feet'],
    ['Fire', 'Fire', '+30 feet base speed'], ['Water', 'Cold', 'Swim 60 feet']
  ].map(function (t) {
    return { name: t[0], src: 'CRB', text: 'Energy type: ' + t[1] + '. Movement, from 15th level: ' + t[2] + '.' };
  });

  /* Ranger 4th, CRB. */
  const HUNTERS_BOND = [
    { name: 'Companions', src: 'CRB', text: 'As a move action, allies within 30 feet who can see or hear you get half your favored enemy bonus against one target, for rounds equal to your WIS modifier (at least 1). It does not stack with their own.' },
    { name: 'Animal companion', src: 'CRB', text: 'A companion as a druid\u2019s, at your ranger level \u2212 3.' }
  ];

  const named = function (rows) {
    return rows.map(function (r) { return { name: r[0], src: 'CRB', text: r[1] }; });
  };
  const CHANNEL_KINDS = named([['Positive energy', 'Heals the living or harms undead; spontaneous casting gives cure spells.'],
    ['Negative energy', 'Harms the living or heals undead; spontaneous casting gives inflict spells.']]);
  const HEALING = named([['Cure', 'The cure spells are added to spells known, free, as each level can be cast.'],
    ['Inflict', 'The inflict spells are added to spells known, free, as each level can be cast.']]);
  const PHYSICAL = named([['Strength', '+1 enhancement bonus, +2 from 5th.'], ['Dexterity', '+1 enhancement bonus, +2 from 5th.'],
    ['Constitution', '+1 enhancement bonus, +2 from 5th.']]);
  /* What each Core familiar gives its master (CRB; checked on aonprd.com). */
  const FAMILIARS = [
    ['Bat', '+3 on Fly checks.', { skill: { Fly: 3 } }], ['Cat', '+3 on Stealth checks.', { skill: { Stealth: 3 } }],
    ['Hawk', '+3 on sight-based Perception checks in bright light.', {}],
    ['Lizard', '+3 on Climb checks.', { skill: { Climb: 3 } }],
    ['Monkey', '+3 on Acrobatics checks.', { skill: { Acrobatics: 3 } }],
    ['Owl', '+3 on sight-based Perception checks in shadow or darkness.', {}],
    ['Rat', '+2 on Fortitude saves.', { save: { fort: 2 } }], ['Raven', '+3 on Appraise checks.', { skill: { Appraise: 3 } }],
    ['Toad', '+3 hit points.', { hp: 3 }], ['Viper', '+3 on Bluff checks.', { skill: { Bluff: 3 } }],
    ['Weasel', '+2 on Reflex saves.', { save: { ref: 2 } }]
  ].map(function (t) { return { name: t[0], src: 'CRB', text: t[1], gives: t[2] }; });
  E.FAMILIARS = FAMILIARS;
  E.familiar = function (ch) {
    const slot = E.choiceSlots(ch).filter(function (s) { return s.list === 'familiar' && s.option; })[0];
    return slot ? slot.option : null;
  };
  /* Which class asks for the familiar: one per character, and a witch's rules come first. */
  const familiarClass = function (ch) {
    const picked = ch.choices || {};
    if (E.classLevel(ch, 'Witch')) return 'Witch';
    if (E.classLevel(ch, 'Wizard') && picked['Wizard|arcaneBond|1|0'] === 'Familiar') return 'Wizard';
    return picked['Sorcerer|bloodline|1|0'] === 'Arcane' && picked['Sorcerer|arcaneBond|1|0'] === 'Familiar' ? 'Sorcerer' : '';
  };
  /* A good cleric channels positive energy and an evil one negative; only the rest choose. */
  const alignedChannel = function (ch) {
    const a = String(ch.alignment || '');
    return / Good$/.test(a) ? 'Positive energy' : (/ Evil$/.test(a) ? 'Negative energy' : '');
  };
  E.channelKind = function (ch) {
    return alignedChannel(ch) || (ch.choices || {})['Cleric|channel|1|0'] || '';
  };
  const DIVINE_BONDS = named([['Weapon', 'Once a day, +1 enhancement on a weapon for 1 minute a paladin level.'],
    ['Mount', 'A mount that serves as a druid\u2019s animal companion, at your paladin level.']]);
  const FIXED_OPTIONS = { divineBond: DIVINE_BONDS, huntersBond: HUNTERS_BOND, channel: CHANNEL_KINDS, healing: HEALING, physical: PHYSICAL, familiar: FAMILIARS };

  /* The follow-up a bloodline asks for, and the bloodline that asks it. */
  const BLOODLINE_EXTRA = {
    dragonType: { bloodline: 'Draconic', options: DRAGON_TYPES },
    element: { bloodline: 'Elemental', options: ELEMENTS },
    arcaneBond: { bloodline: 'Arcane' }                /* the Wizard's two options */
  };

  /* Picks that may be taken more than once, by list: the most times, or 0 for no set number.
     Every other pick is once only. */
  const REPEATABLE = {
    ragePower: { 'Swift Foot': 3, 'Increased Damage Reduction': 3, 'Energy Resistance': 0 }
  };

  /* A pick that needs another from the same list first. Kept here because js/data/choices.js is
     generated, and says this only in prose. */
  const NEEDS = {
    ragePower: {
      'Beast Totem': 'Beast Totem, Lesser', 'Beast Totem, Greater': 'Beast Totem',
      'Brawler, Greater': 'Brawler',
      'Chaos Totem': 'Chaos Totem, Lesser', 'Chaos Totem, Greater': 'Chaos Totem',
      'Disruptive': 'Superstition',
      'Elemental Rage': 'Elemental Rage, Lesser', 'Elemental Rage, Greater': 'Elemental Rage',
      'Energy Absorption': 'Energy Resistance, Greater', 'Energy Resistance, Greater': 'Energy Resistance',
      'Ferocious Mount, Greater': 'Ferocious Mount', 'Ferocious Trample': 'Ferocious Mount',
      'Ferocious Trample, Greater': 'Ferocious Trample',
      'Fiend Totem': 'Fiend Totem, Lesser', 'Fiend Totem, Greater': 'Fiend Totem',
      'Hurling': 'Hurling, Lesser', 'Hurling Charge': 'Hurling, Lesser', 'Hurling, Greater': 'Hurling',
      'Inspire Ferocity': 'Reckless Abandon', 'Night Vision': 'Low-Light Vision',
      'Overbearing Onslaught': 'Overbearing Advance', 'Spellbreaker': 'Disruptive',
      'Spirit Steed': 'Ferocious Mount',
      'Spirit Totem': 'Spirit Totem, Lesser', 'Spirit Totem, Greater': 'Spirit Totem',
      'Terrifying Howl': 'Intimidating Glare', 'Witch Hunter': 'Superstition'
    },
    rogueTalent: { 'Major Magic': 'Minor Magic' },
    discovery: {
      'Eternal potion': 'Extend potion', 'Grand mutagen': 'Greater mutagen', 'Inferno bomb': 'Smoke bomb',
      'Poison bomb': 'Smoke bomb', 'Stink bomb': 'Smoke bomb'
    },
    mercy: { Exhausted: 'Fatigued', Frightened: 'Shaken', Nauseated: 'Sickened' }
  };
  const NEEDS_ABILITY = { rogueTalent: { 'Minor Magic': ['int', 10], 'Major Magic': ['int', 11] } };
  /* A cleric or inquisitor takes an alignment domain only when their own alignment has that part. */
  const DOMAIN_ALIGNMENT = { Good: 'Good', Evil: 'Evil', Law: 'Lawful', Chaos: 'Chaotic' };
  E.CHOICE_NEEDS = NEEDS;
  E.CHOICE_REPEATABLE = REPEATABLE;

  /* [feat, class, list, class level the list opens at]: each copy of the feat adds one pick. */
  const FEAT_CHOICES = [
    ['Extra Discovery', 'Alchemist', 'discovery', 2],
    ['Extra Rage Power', 'Barbarian', 'ragePower', 2],
    ['Extra Rogue Talent', 'Rogue', 'rogueTalent', 2],
    ['Extra Hex', 'Witch', 'hex', 1],
    ['Extra Revelation', 'Oracle', 'revelation', 1],
    ['Extra Mercy', 'Paladin', 'mercy', 3]
  ];

  /* Choices that go when an archetype replaces the feature that asks for them. */
  const CHOICE_FEATURE = {
    versatilePerformance: ['Bard', /^Versatile Performance$/],
    favoredEnemy: ['Ranger', /^Favored Enemy$/], favoredTerrain: ['Ranger', /^Favored Terrain$/],
    favoredEnemyBoost: ['Ranger', /^Favored Enemy$/], huntersBond: ['Ranger', /^Hunter.s Bond$/],
    mercy: ['Paladin', /^Mercy$/], weaponTraining: ['Fighter', /^Weapon Training \d+$/]
  };
  /* The paladin's own divine bond, not an archetype's bond of the same name. */
  const ownBond = function (ch) {
    return E.classFeatures(ch, 'Paladin', /^Divine Bond$/).some(function (f) { return !f.archetype; });
  };
  const replaced = function (ch, list) {
    if (list === 'divineBond') return E.classLevel(ch, 'Paladin') >= 5 && !ownBond(ch);
    const need = CHOICE_FEATURE[list];
    if (!need || !E.archetypesOf(ch, need[0]).length) return false;
    return !E.classDef(ch, need[0]).features.some(function (f) { return need[1].test(f.name); });
  };

  /* Energy Resistance is taken for one energy type, kept beside the pick in ch.choiceDetails
     (APG, checked on aonprd.com). */
  E.ENERGY_TYPES = ['Acid', 'Cold', 'Electricity', 'Fire', 'Sonic'];
  const MAGIC_TALENT = { 'Minor Magic': 0, 'Major Magic': 1 };
  const energyDetail = function (ch, slot) {
    const energy = slot.value === 'Energy Resistance', level = MAGIC_TALENT[slot.value];
    if (!energy && level === undefined) return slot;
    const held = (ch.choiceDetails || {})[slot.key];
    slot.detailLabel = energy ? 'energy type' : (level ? '1st-level spell' : 'cantrip');
    slot.detailOptions = energy ? E.ENERGY_TYPES : D.SPELLS.filter(function (s) { return s.lv.W === level; })   // W is the sorcerer/wizard list
      .map(function (s) { return s.name; }).sort();
    slot.detail = slot.detailOptions.indexOf(held) >= 0 ? held : '';
    return slot;
  };
  /* What the rage powers resist while raging: each type once, however often it was picked. */
  E.rageResistances = function (ch) {
    const types = E.choiceSlots(ch).map(function (s) { return s.value === 'Energy Resistance' ? s.detail : ''; })
      .filter(function (t, i, all) { return t && all.indexOf(t) === i; });
    const amount = Math.max(1, Math.floor(E.classLevel(ch, 'Barbarian') / 2));
    return types.map(function (t) { return { type: t.toLowerCase(), amount: amount }; });
  };
  /* Swift Foot: 5 ft. a time it is taken, three times at most. */
  E.swiftFoot = function (ch) {
    return 5 * Math.min(3, E.choiceSlots(ch).filter(function (s) { return s.value === 'Swift Foot'; }).length);
  };

  /* Every choice this character's class levels entitle them to, filled or not. */
  E.choiceSlots = function (ch) {
    const lists = D.CHOICES || {}, out = [], picked = ch.choices || {};
    CHOICE_RULES.forEach(function (r) {
      const n = E.classLevel(ch, r[0]);
      if (replaced(ch, r[1])) return;
      const schoolPick = picked['Wizard|school|1|0'];
      if (r[1] === 'opposition' && (schoolPick === 'Universalist' || (schoolOption(schoolPick) || {}).element)) return;
      if (r[1] === 'channel' && alignedChannel(ch)) return;
      if (r[1] === 'physical' && !E.schoolHasPower(ch, 'Physical Enhancement')) return;
      if (r[1] === 'familiar' && familiarClass(ch) !== r[0]) return;
      /* by class: a Wizard's arcane bond asks no bloodline */
      const extra = r[0] === 'Sorcerer' && BLOODLINE_EXTRA[r[1]];
      if (extra && picked['Sorcerer|bloodline|1|0'] !== extra.bloodline) return;
      r[3].forEach(function (lv) {
        if (lv > n) return;
        for (let i = 0; i < (r[4] || 1); i++) {
          let list = r[1];
          if (list === 'revelation') list = 'revelation:' + (picked['Oracle|mystery|1|0'] || '');
          const key = r[0] + '|' + r[1] + '|' + lv + '|' + i;
          const value = picked[key] || '';
          const options = extra && extra.options ? extra.options
            : list === 'versatilePerformance' ? D.PERFORM_TYPES
              : FIXED_OPTIONS[list] ? FIXED_OPTIONS[list]
                : list === 'favoredEnemyBoost' ? ['1', '5'].map(function (at) { return picked['Ranger|favoredEnemy|' + at + '|0']; })
                  .filter(Boolean).map(function (n) { return { name: n, text: 'The bonus against these becomes +4.' }; })
                  : lists[list] || [];
          /* nothing to choose between until both enemies are named */
          if (list === 'favoredEnemyBoost' && options.length < 2) continue;
          out.push(energyDetail(ch, {
            key: key, cls: r[0], classLevel: n, level: lv, list: list, value: value,
            label: r[2], options: options,
            option: options.filter(function (o) { return o.name === value; })[0] || null
          }));
        }
      });
    });
    FEAT_CHOICES.forEach(function (r) {
      const n = E.classLevel(ch, r[1]);
      if (n < r[3] || replaced(ch, r[2])) return;
      const list = r[2] === 'revelation' ? 'revelation:' + (picked['Oracle|mystery|1|0'] || '') : r[2];
      const options = lists[list] || [];
      (ch.feats || []).filter(function (f) { return f.name === r[0]; }).forEach(function (f, i) {
        const key = r[1] + '|' + r[2] + '|feat|' + i;
        const value = picked[key] || '';
        out.push(energyDetail(ch, {
          key: key, cls: r[1], classLevel: n, level: n, list: list, value: value,
          label: r[0], options: options,
          option: options.filter(function (o) { return o.name === value; })[0] || null
        }));
      });
    });
    /* Six of a human rogue's favored class bonuses make one more talent. */
    const rogue = E.classLevel(ch, 'Rogue');
    for (let i = 0; i < Math.floor(E.favoredCount(ch, 'talent') / 6) && !replaced(ch, 'rogueTalent'); i++) {
      const key = 'Rogue|rogueTalent|favored|' + i, value = picked[key] || '';
      const options = lists.rogueTalent || [];
      out.push(energyDetail(ch, {
        key: key, cls: 'Rogue', classLevel: rogue, level: rogue, list: 'rogueTalent', value: value,
        label: 'Extra rogue talent (favored class)', options: options,
        option: options.filter(function (o) { return o.name === value; })[0] || null
      }));
    }
    return out;
  };

  /* ------------------------------------------------------------------ what may be picked */
  /* Rules a pick breaks against the rest of the sheet, apart from repeats, level and prior picks. */
  const clashes = function (ch, slot, name, others) {
    const out = [];
    const need = (NEEDS_ABILITY[slot.list] || {})[name];
    if (need && (E.abilityScores(ch)[need[0]] || 0) < need[1]) {
      out.push(name + ' needs ' + need[0].toUpperCase() + ' ' + need[1] + '.');
    }
    if (slot.list === 'ragePower') {
      const totem = /(\w+) Totem/.exec(name);
      const other = totem && others.filter(function (o) {
        const t = o.list === 'ragePower' && /(\w+) Totem/.exec(o.value);
        return t && t[1] !== totem[1];
      })[0];
      if (other) out.push('Only one kind of totem: ' + name + ' cannot go with ' + other.value + '.');
    }
    if (slot.list === 'domain') {
      const mine = slot.options.filter(function (o) { return o.name === name; })[0] || {};
      const parent = mine.of || name;
      if (DOMAIN_ALIGNMENT[parent] && String(ch.alignment || '').indexOf(DOMAIN_ALIGNMENT[parent]) < 0) {
        out.push('The ' + parent + ' domain needs a ' + DOMAIN_ALIGNMENT[parent].toLowerCase() + ' alignment.');
      }
      /* a subdomain replaces its domain, and a two-domain subdomain is taken once */
      others.forEach(function (o) {
        if (o.list !== 'domain' || o.cls !== slot.cls || !o.option || o.value === name) return;
        if (!mine.sub && !o.option.sub) return;
        if (mine.sub && o.option.sub === mine.sub) out.push(mine.sub + ' can be taken for one domain only.');
        else if ((o.option.of || o.value) === parent) {
          out.push(name + ' cannot go with ' + o.value + ': both are the ' + parent + ' domain.');
        }
      });
    }
    const has = function (list, value) {
      return others.some(function (o) { return o.list === list && o.value === value; });
    };
    const opposed = slot.list === 'opposition'
      && others.some(function (o) { return o.list === 'school' && baseSchool(o.value) === name; });
    if (opposed || (slot.list === 'school' && has('opposition', baseSchool(name)))) {
      out.push(baseSchool(name) + ' cannot be both your school and an opposition school.');
    }
    if ((slot.list === 'curse' && name === 'Lame' && others.some(function (o) { return o.value === 'Cinder Dance'; }))
        || (name === 'Cinder Dance' && has('curse', 'Lame'))) {
      out.push('Cinder Dance and the lame curse cannot be taken together.');
    }
    return out;
  };

  /* The earlier pick a choice still lacks, or ''. A feat's extra pick has no level of its own. */
  const lacks = function (slot, name, others) {
    const needs = (NEEDS[slot.list] || {})[name];
    if (!needs) return '';
    const fromFeat = function (o) { return o.key.indexOf('|feat|') >= 0; };
    return others.some(function (o) {
      return o.list === slot.list && o.value === needs && (fromFeat(o) || o.level <= slot.level);
    }) ? '' : needs;
  };

  /* A pick's text with banned bonus spells replaced where it lists the spells it gives. */
  E.choiceText = function (slot) {
    const text = (slot.option && slot.option.text) || '';
    return text.split('\n').map(function (line) {
      if (!/Bonus spells:|\d(?:st|nd|rd|th)\s*\u2014/.test(line)) return line;
      return Object.keys(E.BONUS_SUBSTITUTES).reduce(function (t, name) {
        const re = new RegExp('([:,\u2014]\\s*)' + name + '(?=\\s*[(,.]|$)', 'gi');
        return t.replace(re, '$1' + E.BONUS_SUBSTITUTES[name].toLowerCase() + ' (in place of ' + name.toLowerCase() + ')');
      }, line);
    }).join('\n');
  };

  /* Why `name` may not go in `slot`, as the rest of the sheet stands; '' when it may. */
  E.choiceProblem = function (ch, slot, name, slots) {
    if (!name) return '';
    const others = (slots || E.choiceSlots(ch)).filter(function (o) { return o.key !== slot.key; });
    const option = slot.options.filter(function (o) { return o.name === name; })[0];
    if (!option) return name + ' is not on the list for this character.';
    const same = others.filter(function (o) {
      return o.cls === slot.cls && o.list === slot.list && o.value === name;
    }).length;
    const limit = (REPEATABLE[slot.list] || {})[name];
    if (limit === undefined && same) return 'Already chosen.';
    if (limit && same >= limit) return name + ' can be taken ' + limit + ' times at most.';
    if (option.lvl && slot.level < option.lvl) {
      return 'Needs ' + slot.cls + ' level ' + option.lvl + '; this is the level ' + slot.level + ' pick.';
    }
    const needs = lacks(slot, name, others);
    if (needs) return 'Needs ' + needs + ' first.';
    return clashes(ch, slot, name, others)[0] || '';
  };

  /* Why a feat may not be added: already held, or a prerequisite the sheet can prove unmet. One it
     cannot judge does not block. */
  E.featBlock = function (ch, d, name) {
    const def = D.FEAT_BY_NAME[name] || {};
    if (!def.multi && !def.stacks && (ch.feats || []).some(function (f) { return f.name === name; })) {
      return 'Already taken.';
    }
    return E.featPrereqProblems(ch, d, { name: name, choice: '' })
      .filter(function (p) { return p.indexOf('check by hand') !== 0; })[0] || '';
  };

  /* Why a trait may not be added: the book allows one from each list. */
  E.traitBlock = function (ch, name) {
    const t = E.traitByName(name);
    const held = t && (ch.traits || []).map(E.traitByName).filter(function (h) {
      return h && h.type === t.type;
    })[0];
    return held ? 'You already have a ' + t.type.toLowerCase() + ' trait (' + held.name + ').' : '';
  };

  /* Why an animal may not be the companion: not on the one granting class's list. */
  E.companionProblem = function (ch, name) {
    const sources = E.companionSources(ch);
    const list = sources.length === 1 && D.COMPANION_LISTS[sources[0].cls];
    return name && list && list.indexOf(name) < 0 ? name + ' is not on the ' + sources[0].cls + '\u2019s list.' : '';
  };

  /* ------------------------------------------------------------------ weapons */
  /* A monk's unarmed die by level. */
  E.unarmedDie = function (lv) {
    const table = D.CLASS_BY_NAME.Monk.monk.unarmed;
    return Object.keys(table).map(Number).filter(function (k) { return k <= lv; })
      .reduce(function (die, k) { return table[k]; }, '');
  };

  E.weaponLine = function (ch, w, d) {
    let def = D.WEAPON_BY_NAME[w.name] || {
      name: w.name, cat: 'custom', hand: w.hands || 'one', dmg: w.dmg || '—',
      cr: 20, cm: 2, rng: 0, t: w.t || '—', sp: [], w: 0, c: 0
    };
    const monkLv = E.classLevel(ch, 'Monk');
    const fist = def.name === 'Unarmed strike' && monkLv > 0;
    if (fist) def = Object.assign({}, def, { dmg: E.unarmedDie(monkLv), sp: ['lethal or nonlethal'] });
    const mods = d.mods;
    const ranged = def.hand === 'ranged';
    const finesseable = (def.sp || []).indexOf('finesse') >= 0 || def.hand === 'light';
    const useDex = ranged || (E.hasFeat(ch, 'Weapon Finesse') && finesseable && w.useFinesse !== false);
    /* Zen Archery: WIS for DEX on a bow from 3rd, when it is the better. */
    const zen = monkLv >= 3 && (D.WEAPON_GROUPS.Bows || []).indexOf(def.name) >= 0 && mods.wis > mods.dex &&
      E.archetypesOf(ch, 'Monk').some(function (a) { return a.zenArchery; });

    let atk = d.babBase + (zen ? mods.wis : (useDex ? mods.dex : mods.str));
    const enh = Math.max(w.enh || 0, 0);
    atk += enh;
    if (!enh && w.mw) atk += 1;                      /* masterwork does not stack with enhancement */

    /* Weapon Focus on this weapon */
    let focus = 0;
    (ch.feats || []).forEach(function (f) {
      if ((f.name === 'Weapon Focus' || f.name === 'Greater Weapon Focus') && E.sameWeapon(f.choice, w.name)) focus += 1;
    });
    atk += focus;

    /* Fighter weapon training: the chosen group, +1 at 5th and one more every four levels. */
    const trained = E.weaponTrainingBonus(ch, w.name);
    atk += trained;

    /* A two-handed melee weapon takes two hands, unless the Arduin gives Jotungrip (Titan
       Mauler): then one hand or the off hand, at -2, with STR as for a one-handed weapon. */
    const twoHander = !ranged && def.hand === 'two';
    const asked = twoHander && (w.hands === 'one' || !!w.offHand);
    const jotun = asked && E.hasJotungrip(ch);
    if (jotun) atk -= 2;

    /* Power Attack: +2 damage per -1, half again with two hands, half as much in the off hand.
       A light weapon gains nothing from the second hand. */
    const pa = ranged ? 0 : (d.powerAttack || 0);
    atk -= pa;

    /* Proficiency */
    const prof = E.isProficient(ch, def, w);
    if (!prof) atk -= 4;
    atk += d.attackPenalty || 0;

    /* Damage. strPart is the Strength share, which a flurry replaces with the whole bonus. */
    let dmgBonus = enh + trained, strPart = 0;
    if (ranged) {
      if (/composite|sling/i.test(def.name)) strPart = mods.str;
      else if (def.dmg !== '—' && (D.WEAPON_GROUPS.Thrown || []).indexOf(def.name) >= 0) {
        strPart = w.offHand && mods.str > 0 ? Math.floor(mods.str / 2) : mods.str;
      }
    } else if (fist) {
      strPart = mods.str;                             /* never halved, never half again */
    } else if (w.hands === 'two' || (twoHander && !jotun)) {
      strPart = Math.floor(mods.str * 1.5);
    } else if (w.offHand) {
      strPart = Math.floor(mods.str / 2);
    } else {
      strPart = mods.str;
    }
    dmgBonus += strPart;
    if (pa) {
      const twoHands = (w.hands === 'two' && def.hand !== 'light') || (twoHander && !jotun);
      dmgBonus += twoHands ? 3 * pa : (w.offHand ? pa : 2 * pa);
    }
    (ch.feats || []).forEach(function (f) {
      const fd = D.FEAT_BY_NAME[f.name];
      if (fd && fd.eff && fd.eff.weaponDamage && E.sameWeapon(f.choice, w.name)) dmgBonus += fd.eff.weaponDamage;
    });

    /* Threat range, doubled by Improved Critical / keen */
    let low = def.cr;
    const impCrit = (ch.feats || []).some(function (f) { return f.name === 'Improved Critical' && E.sameWeapon(f.choice, w.name); });
    if (impCrit || w.keen) low = 20 - ((20 - def.cr) + 1) * 2 + 1;
    const threat = low >= 20 ? '20' : low + '-20';

    /* Flurry of blows: monk level as the monk's base attack, -2, one more attack at the top.
       Power Attack goes by that base attack too. */
    let flurry = null;
    const flurried = E.archetypesOf(ch, 'Monk').map(function (a) { return a.flurry; }).filter(Boolean)[0]
      || D.WEAPON_GROUPS.Monk || [];
    if (d.monkFree && !d.form && flurried.indexOf(def.name) >= 0) {
      const flurryBab = d.babBase - E.babFor('threeq', monkLv) + monkLv;
      const paNow = pa ? 1 + Math.floor(flurryBab / 4) : 0;
      const top = atk - d.babBase + pa + flurryBab - 2 - paNow - (jotun ? -2 : 0);
      const seq = E.attackSequence(flurryBab).map(function (b) { return top - (flurryBab - b); });
      let dmg = ranged ? dmgBonus : dmgBonus - strPart + mods.str;   /* a bow keeps its own STR rule */
      if (pa) dmg += (paNow - pa) * ((w.hands === 'two' && def.hand !== 'light') || (twoHander && !jotun) ? 3 : 2);
      flurry = { seq: [seq[0]].concat(seq), damage: def.dmg + (dmg ? ' ' + E.sign(dmg) : '') };
    }

    return {
      flurry: flurry,
      name: w.name + (enh ? ' +' + enh : (w.mw ? ' (mw)' : '')) + (w.qty > 1 ? ' ×' + w.qty : ''),
      baseName: w.name,
      equipped: !!w.equipped,
      attack: atk,
      attackSeq: E.attackSequence(d.babBase).map(function (b, i) {
        return atk - (d.babBase - b);
      }),
      damage: def.dmg + (dmgBonus ? ' ' + E.sign(dmgBonus) : ''),
      damageBonus: dmgBonus,
      threat: threat, crit: 'x' + def.cm,
      type: def.t, range: def.rng ? def.rng + ' ft.' : '—',
      hand: def.hand, cat: def.cat, special: (def.sp || []).join(', ') || '—',
      ranged: ranged, seized: !!w.seized, jotun: jotun, gripIgnored: asked && !jotun,
      weight: def.w, proficient: prof, usesDex: useDex, note: w.note || ''
    };
  };

  /* A form's natural attacks, as the player typed them. Primary: full attack bonus and Strength;
     a sole one does half again. Secondary: -5 (-2 with Multiattack) and half Strength. */
  E.naturalAttacks = function (ch, d, given) {
    const list = given || (((ch.forms || {})[d.form.key]) || {}).attacks || [];
    const size = d.form ? d.form.size : 0;
    const count = function (a) { return Math.max(1, Math.floor(Number(a.count)) || 1); };
    const sole = list.length === 1 && count(list[0]) === 1 && !list[0].secondary;
    const str = d.mods.str;
    const finesse = E.hasFeat(ch, 'Weapon Finesse') && d.mods.dex > str;
    const pa = d.powerAttack || 0;
    const fists = (ch.magic || []).reduce(function (best, mi) {      /* works on natural attacks */
      const m = /^Amulet of Mighty Fists \+(\d)/.exec(mi.name || '');
      return m ? Math.max(best, Number(m[1])) : best;
    }, 0);
    return list.map(function (a) {
      const name = String(a.name || '').trim();
      const feat = function (kind) {
        return (ch.feats || []).some(function (f) { return f.name === kind && E.sameNatural(f.choice, name); });
      };
      const focus = (feat('Weapon Focus') ? 1 : 0) + (feat('Greater Weapon Focus') ? 1 : 0);
      const second = a.secondary ? (E.hasFeat(ch, 'Multiattack') ? 2 : 5) : 0;
      let bonus = a.secondary ? (str > 0 ? Math.floor(str / 2) : str) : (sole && str > 0 ? Math.floor(str * 1.5) : str);
      if (pa) bonus += a.secondary ? pa : (sole ? 3 * pa : 2 * pa);
      if (feat('Weapon Specialization')) bonus += 2;
      bonus += fists;
      return {
        name: name || '(unnamed)', count: count(a), secondary: !!a.secondary,
        attack: d.babBase + (finesse ? d.mods.dex : str) + size + focus + fists - second - pa + d.attackPenalty,
        damage: (String(a.dmg || '').trim() || '—') + (bonus ? ' ' + E.sign(bonus) : '')
      };
    });
  };
  /* Feral mutagen (APG, checked on aonprd.com): two claws and a bite while a mutagen is in
     effect, primary. Used with a weapon attack, every natural attack is secondary (CRB p.182), so
     both figures are given. Every character here is Medium. In wild shape the form's own
     attacks stand instead of all of these. */
  const FERAL = [{ name: 'claw', count: 2, dmg: '1d6' }, { name: 'bite', count: 1, dmg: '1d8' }];
  E.hasFeralMutagen = function (ch) { return heldDiscovery(ch, 'Feral mutagen'); };
  /* Every natural attack the character has in their own shape now: a mutagen's, a raging
     barbarian's and a sorcerer's claws. There are two hands and one mouth, so of two claws or two
     bites only the better stands: the larger die, and a primary bite over a secondary one. */
  const die = function (a) { return Number(a.dmg.split('d')[1]) || 0; };
  const naturalSources = function (ch, d) {
    const out = [];
    const add = function (list, from, note) {
      list.forEach(function (a) { out.push(Object.assign({}, a, { from: from, note: note })); });
    };
    if (d.on.mutagen && E.hasFeralMutagen(ch)) add(FERAL, 'Feral mutagen', '');
    if (d.on.rage && E.classLevel(ch, 'Barbarian')) {
      const held = E.choiceSlots(ch).map(function (s) { return s.value; });
      if (held.indexOf('Beast Totem, Lesser') >= 0) add([{ name: 'claw', count: 2, dmg: '1d6' }], 'Beast Totem', 'while raging');
      if (held.indexOf('Animal Fury') >= 0) add([{ name: 'bite', count: 1, dmg: '1d4', secondary: true }], 'Animal Fury', 'while raging');
    }
    const claws = E.powers(ch, d).filter(function (p) { return p.cls === 'Sorcerer' && p.name === 'Claws'; })[0];
    if (claws) {
      add([{ name: 'claw', count: 2, dmg: claws.classLevel >= 7 ? '1d6' : '1d4' }], claws.from,
        'while the claws are out, ' + claws.uses + ' rounds a day' + (claws.classLevel >= 5 ? ', magic' : ''));
    }
    return out;
  };
  E.ownAttacks = function (ch, d) {
    if (d.form) return [];
    const best = {};
    naturalSources(ch, d).forEach(function (a) {
      const held = best[a.name];
      if (!held || (held.secondary && !a.secondary) || (!!held.secondary === !!a.secondary && die(a) > die(held))) {
        best[a.name] = a;
      }
    });
    const list = ['claw', 'bite'].map(function (k) { return best[k]; }).filter(Boolean);
    if (!list.length) return [];
    const alone = E.naturalAttacks(ch, d, list);
    const withWeapons = E.naturalAttacks(ch, d, list.map(function (a) {
      return Object.assign({}, a, { secondary: true });
    }));
    return alone.map(function (a, i) {
      const src = list[i], w = withWeapons[i];
      const notes = [src.from === 'Feral mutagen' ? '' : src.from + (src.note ? ', ' + src.note : ''),
        'with a weapon attack: ' + E.sign(w.attack) + ' · ' + w.damage + ' (secondary)'];
      return Object.assign(a, { threat: '20', crit: 'x2', type: a.name === 'claw' ? 'B/S' : 'B/P/S',
        from: src.from, note: notes.filter(Boolean).join(' · ') });
    });
  };
  E.FERAL_HINT = 'Feral mutagen: while a mutagen is in effect, two claws (1d6) and a bite (1d8), plus Strength. '
    + 'A hand holding a weapon cannot claw.';
  /* "claw" in the feat's box is "Claws" in the form, and the other way round. */
  E.sameNatural = function (choice, name) {
    const one = function (s) { return String(s || '').toLowerCase().replace(/[^a-z]+/g, '').replace(/s$/, ''); };
    return !!one(choice) && one(choice) === one(name);
  };

  E.hasJotungrip = function (ch) {
    return !!ch.arduin && /jotungrip/i.test((ch.arduin.title || '') + ' ' + (ch.arduin.text || ''));
  };

  /* Weapon training, or the bonus an archetype gives in its place. */
  E.weaponTrainingBonus = function (ch, name) {
    let n = 0;
    const lv = E.classLevel(ch, 'Fighter');
    const twoOnly = E.archetypesOf(ch, 'Fighter').some(function (a) { return a.twoHanded; });
    const fits = !twoOnly || (D.WEAPON_BY_NAME[name] || {}).hand === 'two';
    if (lv >= 5 && fits && E.choiceSlots(ch).some(function (s) {
      return s.list === 'weaponTraining' && (D.WEAPON_GROUPS[s.value] || []).indexOf(name) >= 0;
    })) n += Math.floor((lv - 1) / 4);
    E.activeArchetypes(ch).forEach(function (x) {
      const w = x.a.weapon;
      if (!w) return;
      const hit = w.pick ? E.sameWeapon(E.archetypePick(ch, x.a.name), name)
        : w.groups.some(function (g) { return (D.WEAPON_GROUPS[g] || []).indexOf(name) >= 0; });
      if (hit) n += E.stepped(w, x.L);
    });
    return n;
  };

  /* A class's weapon list names a weapon, not a piece of a name: "short sword" is "Sword, short",
     and "club" is not the Greatclub. A composite bow counts as its plain bow. */
  E.classNamesWeapon = function (entry, name) {
    const both = /^(\w+) \((\w+)\/(\w+)\)$/.exec(entry);       /* "crossbow (light/heavy)" */
    if (both) return E.sameWeapon(both[2] + ' ' + both[1], name) || E.sameWeapon(both[3] + ' ' + both[1], name);
    if (entry === 'repeating crossbow') return /^Crossbow, repeating/.test(name);
    return E.sameWeapon(entry, name) || E.sameWeapon(entry, name.replace(/, composite$/, ''));
  };

  E.isProficient = function (ch, def, w) {
    if (def.cat === 'custom' || def.cat === 'unarmed') return true;
    /* A bastard sword or dwarven waraxe held in two hands is a martial weapon. */
    const inTwo = !!w && w.hands === 'two' && (def.sp || []).indexOf('martial if two-handed') >= 0;
    const cat = inTwo ? 'martial' : def.cat;
    const classes = (ch.levels || []).map(function (l) { return E.classDef(ch, l.cls); }).filter(Boolean);
    for (const c of classes) {
      const wl = (c.prof && c.prof.weapons) || [];
      if (wl.indexOf('martial') >= 0 && (cat === 'simple' || cat === 'martial')) return true;
      if (wl.indexOf('simple') >= 0 && cat === 'simple') return true;
      if (wl.some(function (entry) { return E.classNamesWeapon(entry, def.name); })) return true;
    }
    if (def.cat === 'simple' && E.hasFeat(ch, 'Simple Weapon Proficiency')) return true;
    const named = (ch.feats || []).some(function (f) {
      return (f.name === 'Martial Weapon Proficiency' || f.name === 'Exotic Weapon Proficiency')
        && E.sameWeapon(f.choice, def.name);
    });
    return named;
  };

  /* ------------------------------------------------------------------ eidolon */
  /* Rules of each evolution that its text only says in words. `many`: may be taken more than once.
     `pick`: what has to be named with it. Every evolution not marked `many` is taken once. */
  const EVOLUTIONS = {
    'Bite': {}, 'Claws': { many: true }, 'Climb': { many: true }, 'Gills': {},
    'Improved Damage': { many: true, pick: 'attack' }, 'Improved Natural Armor': { many: true }, 'Magic Attacks': {},
    'Mount': { forms: ['quadruped', 'serpentine'] }, 'Pincers': { many: true, swap: true },
    'Pounce': { forms: ['quadruped'] }, 'Pull': { many: true, pick: 'attack' }, 'Push': { many: true, pick: 'attack' },
    'Reach': { pick: 'attack' }, 'Resistance': { many: true, pick: 'energy' }, 'Scent': {},
    'Skilled': { many: true, pick: 'skill' }, 'Slam': { many: true, swap: true }, 'Sting': { many: true },
    'Swim': { many: true }, 'Tail': { many: true }, 'Tail Slap': { many: true }, 'Tentacle': { many: true },
    'Wing Buffet': {}, 'Ability Increase': { many: true, pick: 'ability' }, 'Constrict': { forms: ['serpentine'] },
    'Energy Attacks': { pick: 'element' }, 'Flight': { more: 'magical flight, perfect (2 more)', extra: '+20 ft. (1 each)' },
    'Gore': {}, 'Grab': { pick: 'grab' }, 'Immunity': { many: true, pick: 'energy' }, 'Limbs': { many: true, pick: 'limbs' },
    'Poison': { pick: 'poison', more: 'Con damage (2 more)' }, 'Rake': { forms: ['quadruped'] }, 'Rend': {},
    'Trample': { forms: ['biped', 'quadruped'] }, 'Tremorsense': {}, 'Trip': {},
    'Weapon Training': { more: 'martial weapons too (2 more)' }, 'Web': {}
  };
  E.EVOLUTION_RULES = EVOLUTIONS;
  /* [die, how many, secondary]. Rake is used only on a grappled foe and counts once to the limit. */
  const NATURAL = {
    'Bite': ['1d6', 1, false], 'Claws': ['1d4', 2, false], 'Gore': ['1d6', 1, false], 'Sting': ['1d4', 1, false],
    'Slam': ['1d8', 1, false], 'Pincers': ['1d6', 2, true], 'Tail Slap': ['1d6', 1, true], 'Tentacle': ['1d4', 1, true],
    'Wing Buffet': ['1d4', 2, true], 'Rake': ['1d4', 2, false]
  };
  const GRABS = ['bite', 'claws', 'pincers', 'slam', 'tail slap', 'tentacle'];
  const DICE = ['1d2', '1d3', '1d4', '1d6', '1d8', '2d6', '2d8'];
  const evolutionDef = function (name) {
    return ((D.CHOICES || {}).evolution || []).filter(function (o) { return o.name === name; })[0] || null;
  };
  const formOf = function (key) {
    return (D.EIDOLON_FORMS || []).filter(function (f) { return f.key === key; })[0] || null;
  };
  E.eidolonLevel = function (ch) { return Math.min(E.classLevel(ch, 'Summoner'), 7); };
  E.evolutionCost = function (e) {
    const def = evolutionDef(e.name);
    if (!def) return 0;
    return def.cost + (e.more && (EVOLUTIONS[e.name] || {}).more ? 2 : 0) + (e.name === 'Flight' ? Number(e.extra) || 0 : 0);
  };
  /* The base form's free evolutions, then the ones bought. */
  const allEvolutions = function (pick) {
    const form = formOf(pick.form);
    return (form ? form.free.map(function (e) { return Object.assign({ free: true }, e); }) : [])
      .concat((pick.evolutions || []).filter(function (e) { return e && e.name; }));
  };
  const countOf = function (list, name, what) {
    return list.filter(function (e) { return e.name === name && (what === undefined || e.pick === what); }).length;
  };
  /* The natural attack forms the eidolon has, by evolution name in lower case. */
  E.eidolonAttackNames = function (ch) {
    return allEvolutions(ch.eidolon || {}).filter(function (e) { return NATURAL[e.name]; })
      .map(function (e) { return e.name.toLowerCase(); })
      .filter(function (n, i, all) { return all.indexOf(n) === i; });
  };
  /* The values an evolution's pick may take. */
  E.evolutionPicks = function (ch, name) {
    const kind = (EVOLUTIONS[name] || {}).pick;
    if (!kind) return [];
    if (kind === 'attack') return E.eidolonAttackNames(ch);
    if (kind === 'grab') return E.eidolonAttackNames(ch).filter(function (n) { return GRABS.indexOf(n) >= 0; });
    if (kind === 'poison') return E.eidolonAttackNames(ch).filter(function (n) { return n === 'bite' || n === 'sting'; });
    if (kind === 'energy') return E.ENERGY_TYPES.map(function (t) { return t.toLowerCase(); });
    if (kind === 'element') return ['acid', 'cold', 'electricity', 'fire'];
    if (kind === 'skill') return D.SKILLS.map(function (s) { return s.name; });
    if (kind === 'limbs') return ['arms', 'legs'];
    return ['str', 'dex', 'con', 'int', 'wis', 'cha'];
  };

  /* Why the evolution `name` may not stand at row `at` of the bought list (-1 for a new one), as the
     other rows are; '' when it may. `value` is its pick, where that matters. */
  E.evolutionProblem = function (ch, name, at, value) {
    const pick = ch.eidolon || {}, rule = EVOLUTIONS[name], def = evolutionDef(name), lv = E.eidolonLevel(ch);
    if (!rule || !def) return name + ' is not an evolution open by 7th level.';
    const rows = (pick.evolutions || []).filter(function (e, i) { return i !== at && e && e.name; });
    const all = allEvolutions(Object.assign({}, pick, { evolutions: rows }));
    const form = formOf(pick.form);
    if (lv < def.lvl) return 'Needs summoner level ' + def.lvl + '.';
    if (rule.forms && (!form || rule.forms.indexOf(form.key) < 0)) return 'Only for the ' + rule.forms.join(' or ') + ' form.';
    const bought = countOf(rows, name), held = countOf(all, name);
    /* a bite the form already has may be bought once more, for one and a half times Strength */
    if (!rule.many && (name === 'Bite' ? bought : held)) return 'Already has it.';
    if (name === 'Improved Natural Armor' && held >= 1 + Math.floor(lv / 5)) {
      return 'Once for every five summoner levels, and once at 1st.';
    }
    const arms = countOf(all, 'Limbs', 'arms'), legs = countOf(all, 'Limbs', 'legs'), tails = countOf(all, 'Tail');
    if (name === 'Claws' && held >= arms + Math.min(1, legs)) return 'Needs another pair of limbs.';
    if ((name === 'Pincers' || name === 'Slam') && held >= arms) return 'Needs a pair of arms for each.';
    if ((name === 'Sting' || name === 'Tail Slap') && held >= tails) return 'Needs a tail for each.';
    if (name === 'Rend' && !countOf(all, 'Claws')) return 'Needs claws.';
    if (name === 'Trip' && !countOf(all, 'Bite')) return 'Needs a bite.';
    if (name === 'Web' && !countOf(all, 'Climb')) return 'Needs the climb evolution.';
    if (name === 'Wing Buffet' && !all.some(function (e) { return e.name === 'Flight' && !e.more; })) {
      return 'Needs flight with wings.';
    }
    if (name === 'Pull' && !countOf(all, 'Reach')) return 'Needs a reach of 10 ft.';
    if (value) {
      if (name === 'Ability Increase') {
        const most = 1 + Math.floor(lv / 6);
        if (countOf(all, name, value) >= most) return value.toUpperCase() + ' can be increased ' + most + ' time' + (most > 1 ? 's' : '') + '.';
      } else if (name !== 'Limbs' && countOf(all, name, value)) return 'Already chosen for ' + value + '.';
    }
    return '';
  };

  const stepDie = function (die, by) {
    const i = DICE.indexOf(die);
    return i < 0 ? die : DICE[Math.max(0, Math.min(DICE.length - 1, i + by))];
  };

  /* The eidolon's numbers at this summoner level. null with no summoner level; `form` is '' until a
     base form is chosen, and then only the points and limits are given. */
  E.eidolon = function (ch) {
    const lv = E.eidolonLevel(ch);
    if (!lv || !D.EIDOLON_TABLE) return null;
    const pick = ch.eidolon || {}, row = D.EIDOLON_TABLE[lv], form = formOf(pick.form);
    const bought = (pick.evolutions || []).filter(function (e) { return e && e.name; });
    const pool = row.pool + featCount(ch, 'Extra Evolution');
    const spent = bought.reduce(function (a, e) { return a + E.evolutionCost(e); }, 0);
    const out = { level: lv, hd: row.hd, pool: pool, spent: spent, maxAttacks: row.attacks, form: '', warnings: [] };
    if (!form) return out;

    const all = allEvolutions(pick), has = function (name) { return countOf(all, name) > 0; };
    const small = !!pick.small, size = small ? 1 : 0;
    const feats = (pick.feats || []).filter(Boolean);
    const feat = function (name) { return feats.indexOf(name) >= 0; };
    const ab = {};
    ABIL.forEach(function (k) {
      ab[k] = form.ab[k] + (k === 'str' || k === 'dex' ? row.strdex : 0) + 2 * countOf(all, 'Ability Increase', k)
        + (lv >= 5 && pick.abil === k ? 1 : 0);
    });
    if (small) { ab.dex += 2; ab.str -= 4; ab.con -= 2; }
    const mod = {};
    ABIL.forEach(function (k) { mod[k] = E.mod(ab[k]); });
    const half = Math.floor(row.hd / 2);

    const natural = form.na + 2 * countOf(all, 'Improved Natural Armor') + (feat('Improved Natural Armor') ? 1 : 0);
    const dodge = feat('Dodge') ? 1 : 0, misc = Number(pick.acMisc) || 0;
    const hpComputed = Math.max(row.hd, Math.floor(row.hd * 5.5) + row.hd * mod.con)
      + (feat('Toughness') ? Math.max(3, row.hd) : 0) + E.favoredCount(ch, 'eidHp');
    const typed = pick.hpMax !== undefined && pick.hpMax !== '' && pick.hpMax !== null;
    const save = function (k, ability, featName) {
      return (form.good.indexOf(k) >= 0 ? row.good : row.bad) + mod[ability] + (feat(featName) ? 2 : 0);
    };

    /* --- natural attacks --- */
    const counts = {};
    all.forEach(function (e) { if (NATURAL[e.name]) counts[e.name] = (counts[e.name] || 0) + NATURAL[e.name][1]; });
    /* pincers or a slam may take the place of the form's own claws */
    if (counts.Claws && bought.some(function (e) { return e.swap && (EVOLUTIONS[e.name] || {}).swap; })) {
      counts.Claws -= 2;
      if (!counts.Claws) delete counts.Claws;
    }
    const strongBite = countOf(all, 'Bite') > 1;
    if (counts.Bite) counts.Bite = 1;                   /* a second bite evolution is not a second bite */
    const total = Object.keys(counts).reduce(function (a, n) { return a + (n === 'Rake' ? 1 : counts[n]); }, 0);
    const finesse = feat('Weapon Finesse') && mod.dex > mod.str;
    const attacks = Object.keys(NATURAL).filter(function (n) { return counts[n]; }).map(function (name) {
      const key = name.toLowerCase(), sole = total === 1;
      const secondary = NATURAL[name][2] && !sole;
      const die = stepDie(stepDie(NATURAL[name][0], small ? -1 : 0), countOf(all, 'Improved Damage', key) ? 1 : 0);
      const oneAndHalf = sole || (name === 'Bite' && strongBite);
      const bonus = mod.str <= 0 ? mod.str : oneAndHalf ? Math.floor(mod.str * 1.5)
        : secondary ? Math.floor(mod.str / 2) : mod.str;
      const penalty = secondary ? (feat('Multiattack') ? 2 : 5) : 0;
      const extra = [];
      all.forEach(function (e) {
        if (e.name === 'Energy Attacks' && e.pick) extra.push('1d6 ' + e.pick);
        if (e.name === 'Poison' && e.pick === key) {
          extra.push('poison (Fortitude DC ' + (10 + half + mod.con) + ', 1d4 ' + (e.more ? 'Con' : 'Str') + ')');
        }
        if (['Grab', 'Pull', 'Push'].indexOf(e.name) >= 0 && e.pick === key) extra.push(e.name.toLowerCase());
        if (e.name === 'Trip' && key === 'bite') extra.push('trip');
        if (e.name === 'Reach' && e.pick === key) extra.push('reach 10 ft.');
      });
      return {
        name: key, count: counts[name], secondary: secondary, grappled: name === 'Rake',
        attack: row.bab + (finesse ? mod.dex : mod.str) + size + (feat('Weapon Focus (' + key + ')') ? 1 : 0) - penalty,
        damage: die + (bonus ? ' ' + E.sign(bonus) : '') + (extra.length ? ' plus ' + extra.join(', ') : '')
      };
    });

    /* --- movement --- */
    const speed = form.speed + 10 * bought.filter(function (e) { return e.name === 'Limbs' && e.pick === 'legs'; }).length;
    const climbs = countOf(all, 'Climb'), swims = countOf(all, 'Swim');
    const flight = all.filter(function (e) { return e.name === 'Flight'; })[0];
    const moves = [
      climbs ? 'climb ' + (speed + 20 * (climbs - 1)) + ' ft.' : '',
      swims ? 'swim ' + (speed + 20 * (swims - 1)) + ' ft.' : '',
      flight ? 'fly ' + (speed + 20 * (Number(flight.extra) || 0)) + ' ft. (' + (flight.more ? 'perfect, magical' : 'good') + ')' : ''
    ].filter(Boolean).join(', ');

    /* --- skills --- */
    const chosen = (pick.skills || []).filter(Boolean);
    const classSkills = D.EIDOLON_CLASS_SKILLS.concat(chosen, flight ? ['Fly'] : []);
    const plus2 = { Acrobatic: ['Acrobatics', 'Fly'], Athletic: ['Climb', 'Swim'], Stealthy: ['Escape Artist', 'Stealth'] };
    let ranksSpent = 0;
    const skills = D.SKILLS.map(function (s) {
      const ranks = Number((pick.ranks || {})[s.name]) || 0;
      const isClass = classSkills.indexOf(s.name) >= 0;
      ranksSpent += ranks;
      let racial = countOf(all, 'Skilled', s.name) ? 8 : 0;
      if (s.name === 'Climb' && climbs) racial += 8;
      if (s.name === 'Swim' && swims) racial += 8;
      let total2 = ranks + mod[s.ab] + (isClass && ranks > 0 ? 3 : 0) + racial;
      if (s.name === 'Stealth') total2 += 4 * size;
      if (s.name === 'Fly') total2 += 2 * size + (flight ? (flight.more ? 8 : 4) : 0);
      feats.forEach(function (f) { if (plus2[f] && plus2[f].indexOf(s.name) >= 0) total2 += 2; });
      return { name: s.name, ab: s.ab, ranks: ranks, total: total2, classSkill: isClass, racial: racial,
        untrained: s.tr && !ranks };
    });
    const rankTotal = Math.max(1, 6 + mod.int) * row.hd + E.favoredCount(ch, 'eidRank');

    /* --- defenses and senses --- */
    const resist = lv >= 10 ? 15 : lv >= 5 ? 10 : 5;
    const defenses = all.filter(function (e) { return (e.name === 'Resistance' || e.name === 'Immunity') && e.pick; })
      .map(function (e) { return e.name === 'Immunity' ? 'immune to ' + e.pick : 'resist ' + e.pick + ' ' + resist; });
    const special = ['darkvision 60 ft.', 'link', 'share spells'];
    if (lv >= 2) special.push('evasion');
    if (lv >= 6) special.push('devotion (+4 Will against enchantment)');
    if (has('Scent')) special.push('scent');
    if (has('Tremorsense')) special.push('tremorsense 30 ft.');
    if (has('Gills')) special.push('gills');
    if (has('Magic Attacks')) special.push('natural attacks count as magic');
    if (has('Pounce')) special.push('pounce');
    if (has('Mount')) special.push('mount');
    if (has('Rend')) special.push('rend (two claw hits: 1d4 more claw damage and 1\u00bd STR)');
    if (has('Constrict')) special.push('constrict');
    if (has('Trample')) special.push('trample (1d6 + 1\u00bd STR, Reflex DC ' + (10 + half + mod.str) + ')');
    if (has('Web')) special.push('web 8/day (DC ' + (10 + half + mod.con) + ')');
    if (has('Grab')) special.push('+4 CMB to grapple');
    if (has('Weapon Training')) {
      special.push('Simple Weapon Proficiency' + (all.some(function (e) {
        return e.name === 'Weapon Training' && e.more;
      }) ? ' and all martial weapons' : ''));
    }

    const warnings = out.warnings;
    if (spent > pool) warnings.push('Spent ' + spent + ' evolution points of ' + pool + '.');
    else if (spent < pool) warnings.push((pool - spent) + ' evolution points unspent; all must be spent.');
    if (total > row.attacks) warnings.push(total + ' natural attacks; the most at this level is ' + row.attacks + '.');
    const onArms = countOf(all, 'Claws') + countOf(all, 'Pincers') + countOf(all, 'Slam')
      - (bought.some(function (e) { return e.swap && (EVOLUTIONS[e.name] || {}).swap; }) && countOf(form.free, 'Claws') ? 1 : 0);
    if (onArms > countOf(all, 'Limbs', 'arms') + Math.min(1, countOf(all, 'Limbs', 'legs'))) {
      warnings.push('More claws, pincers and slams than there are limbs to carry them.');
    }
    (pick.evolutions || []).forEach(function (e, i) {
      if (!e || !e.name) return;
      const why = E.evolutionProblem(ch, e.name, i, e.pick);
      if (why) warnings.push(e.name + ': ' + why);
      if ((EVOLUTIONS[e.name] || {}).pick && E.evolutionPicks(ch, e.name).indexOf(e.pick) < 0) {
        warnings.push(e.name + ': choose what it applies to.');
      }
    });
    if (ranksSpent > rankTotal) warnings.push('Spent ' + ranksSpent + ' skill ranks of ' + rankTotal + '.');
    skills.forEach(function (s) {
      if (s.ranks > row.hd) warnings.push(s.name + ' has ' + s.ranks + ' ranks; the cap is its ' + row.hd + ' Hit Dice.');
    });
    if (feats.length > row.feats) warnings.push('Has ' + feats.length + ' feats but gets ' + row.feats + '.');

    return Object.assign(out, {
      form: form.key, formName: form.name, sizeName: small ? 'Small' : 'Medium', size: size, abilities: ab, mods: mod,
      hp: typed ? Number(pick.hpMax) || 0 : hpComputed, hpComputed: hpComputed, typedHp: typed,
      ac: 10 + mod.dex + row.armor + natural + size + dodge + misc, touch: 10 + mod.dex + size + dodge + misc,
      flatFooted: 10 + row.armor + natural + size + misc + Math.min(0, mod.dex), armor: row.armor, natural: natural,
      bab: row.bab,
      fort: save('fort', 'con', 'Great Fortitude'), ref: save('ref', 'dex', 'Lightning Reflexes'),
      will: save('will', 'wis', 'Iron Will'),
      init: mod.dex + (feat('Improved Initiative') ? 4 : 0),
      cmb: row.bab + (feat('Agile Maneuvers') ? mod.dex : mod.str) - size,
      cmd: 10 + row.bab + mod.str + mod.dex + dodge - size,
      speed: speed, otherSpeed: moves, attacks: attacks, attackCount: total, defenses: defenses, special: special,
      feats: row.feats, skills: skills, skillRanks: { spent: ranksSpent, total: rankTotal },
      increaseDue: lv >= 5, classSkillsDue: 4 - chosen.length
    });
  };

  /* ------------------------------------------------------------------ animal companion */
  /* Who entitles the character to one, at what effective druid level. The levels stack. */
  const chose2 = function (slots, cls, list, value) {
    return slots.some(function (s) { return s.cls === cls && s.list === list && s.value === value; });
  };
  E.companionSources = function (ch) {
    const out = [];
    const add = function (cls, level, what) {
      if (level > 0 && !E.archetypesOf(ch, cls).some(function (a) { return a.noCompanion; })) {
        out.push({ cls: cls, level: level, what: what });
      }
    };
    const slots = E.choiceSlots(ch);
    const chose = function (cls, value) {
      return slots.some(function (s) {
        return s.cls === cls && (s.list === 'natureBond' || s.list === 'domain')
          && ((s.option && s.option.of) || s.value) === value;
      });
    };
    const druid = E.classLevel(ch, 'Druid'), cleric = E.classLevel(ch, 'Cleric');
    if (chose('Druid', 'Animal companion')) add('Druid', druid, 'nature bond');
    if (chose('Druid', 'Animal') && druid >= 4) add('Druid', druid - 3, 'Animal domain');
    if (chose('Cleric', 'Animal') && cleric >= 4) add('Cleric', cleric - 3, 'Animal domain');
    const ranger = E.classLevel(ch, 'Ranger');
    /* not where the bond is with the party instead; unchosen still shows, as it always did */
    if (ranger >= 4 && !chose2(slots, 'Ranger', 'huntersBond', 'Companions')) add('Ranger', ranger - 3, 'hunter\u2019s bond');
    add('Cavalier', E.classLevel(ch, 'Cavalier'), 'mount');
    const pal = E.classLevel(ch, 'Paladin');
    if (pal >= 5 && !chose2(slots, 'Paladin', 'divineBond', 'Weapon')) add('Paladin', pal, 'divine bond mount');
    E.activeArchetypes(ch).forEach(function (x) {
      if (x.a.mount && x.L >= x.a.mount.at) add(x.cls, x.L + x.a.mount.offset, 'bestial mount');
    });
    return out;
  };
  E.companionLevel = function (ch) {
    const n = E.companionSources(ch).reduce(function (a, s) { return a + s.level; }, 0);
    return Math.min(n, D.COMPANION_TABLE.length - 1);
  };

  /* The chosen animal's numbers. Hit points are the average of its d8s, rounded down, as the
     Bestiary prints them. null until an animal is picked. */
  E.companion = function (ch) {
    const pick = ch.companion || {};
    const kind = (D.COMPANIONS || []).filter(function (c) { return c.name === pick.type; })[0];
    const level = kind ? E.companionLevel(ch) : 0;
    if (!level) return null;
    const row = D.COMPANION_TABLE[level], sources = E.companionSources(ch);
    const reached = level >= kind.adv.at;
    const alt = reached && !!pick.alt;                 /* +2 DEX and CON instead of the advancement */
    const adv = reached && !alt ? kind.adv : {};
    const increase = level >= 4 && pick.abil ? pick.abil : '';
    const ab = {};
    ABIL.forEach(function (k) {
      ab[k] = kind.ab[k] + (adv[k] || 0) + (alt && (k === 'dex' || k === 'con') ? 2 : 0) +
        (k === 'str' || k === 'dex' ? row.strdex : 0) + (increase === k ? 1 : 0);
    });
    const mounted = sources.some(function (s) { return s.cls === 'Cavalier'; });
    const paladin = sources.some(function (s) { return s.cls === 'Paladin'; });
    if (paladin) ab.int = Math.max(ab.int, 6);
    const mod = {};
    ABIL.forEach(function (k) { mod[k] = E.mod(ab[k]); });

    const feats = (pick.feats || []).filter(Boolean);
    const has = function (name) { return feats.indexOf(name) >= 0; };
    const size = adv.size !== undefined ? adv.size : kind.size;
    const natural = kind.na + (adv.na || 0) + row.na + (has('Improved Natural Armor') ? 1 : 0);
    const dodge = has('Dodge') ? 1 : 0;
    const misc = Number(pick.acMisc) || 0;
    const ac = 10 + mod.dex + natural + size + dodge + misc;
    const cmbAbility = has('Agile Maneuvers') ? mod.dex : mod.str;
    const ranger = sources.some(function (s) { return s.cls === 'Ranger'; });   /* its favored class bonus */
    const hp = Math.floor(row.hd * 4.5) + row.hd * mod.con + (has('Toughness') ? Math.max(3, row.hd) : 0)
      + (ranger ? E.favoredCount(ch, 'compHp') : 0);
    const rankTotal = row.skills + (ranger ? E.favoredCount(ch, 'compRank') : 0);
    const typed = pick.hpMax !== undefined && pick.hpMax !== '' && pick.hpMax !== null;

    const trained = mounted || !!adv.trained;
    const list = (adv.attacks || kind.attacks).map(function (a) {
      return { name: a[0], dmg: a[1], count: a[2], secondary: !!a[3] && !(kind.hooves && trained) };
    });
    const sole = list.length === 1 && list[0].count === 1 && !list[0].secondary;
    const finesse = has('Weapon Finesse') && mod.dex > mod.str;
    const attacks = list.map(function (a) {
      const focus = has('Weapon Focus (' + a.name + ')') ? 1 : 0;
      const bonus = a.secondary ? (mod.str > 0 ? Math.floor(mod.str / 2) : mod.str)
        : (sole && mod.str > 0 ? Math.floor(mod.str * 1.5) : mod.str);
      return {
        name: a.name, count: a.count, secondary: a.secondary,
        attack: row.bab + (finesse ? mod.dex : mod.str) + size + focus - (a.secondary ? 5 : 0),
        damage: a.dmg + (bonus ? ' ' + E.sign(bonus) : '') + (kind.poison ? ' plus poison' : '')
      };
    });

    const fly = !!kind.fly;
    const plus2 = { Acrobatic: ['Acrobatics', 'Fly'], Athletic: ['Climb', 'Swim'], Stealthy: ['Escape Artist', 'Stealth'] };
    let spent = 0;
    const skills = D.COMPANION_SKILLS.filter(function (s) { return s[0] !== 'Fly' || fly; }).map(function (s) {
      const name = s[0], ranks = Number((pick.ranks || {})[name]) || 0;
      spent += ranks;
      let total = ranks + mod[s[1]] + (s[2] && ranks > 0 ? 3 : 0);
      if (name === 'Stealth') total += 4 * size;
      if (name === 'Fly') total += 2 * size;
      if (name === 'Climb' && kind.climb) total += 8;    /* a climb or swim speed */
      if (name === 'Swim' && kind.swim) total += 8;
      feats.forEach(function (f) { if (plus2[f] && plus2[f].indexOf(name) >= 0) total += 2; });
      return { name: name, ab: s[1], ranks: ranks, total: total };
    });

    const special = ['Link'];
    if (!mounted) special.push('share spells');
    if (level >= 3) special.push('evasion');
    if (level >= 6) special.push('devotion (+4 Will against enchantment)');
    if (mounted) special.push('combat trained, Light Armor Proficiency (mount)');
    if (paladin) special.push('Intelligence 6 or better (paladin mount)');

    const warnings = [];
    sources.forEach(function (s) {
      const list2 = D.COMPANION_LISTS[s.cls];
      if (list2 && sources.length === 1 && list2.indexOf(kind.name) < 0) {
        warnings.push(kind.name + ' is not on the ' + s.cls + '\u2019s list.');
      }
    });
    if (feats.length > row.feats) warnings.push('Has ' + feats.length + ' feats but gets ' + row.feats + '.');
    if (spent > rankTotal) warnings.push('Spent ' + spent + ' skill ranks of ' + rankTotal + '.');
    skills.forEach(function (s) {
      if (s.ranks > row.hd) warnings.push(s.name + ' has ' + s.ranks + ' ranks; the cap is its ' + row.hd + ' Hit Dice.');
    });

    return {
      type: kind.name, level: level, sources: sources, hd: row.hd, abilities: ab, mods: mod, size: size,
      sizeName: size > 0 ? 'Small' : (size < 0 ? 'Large' : 'Medium'),
      hp: typed ? Number(pick.hpMax) || 0 : hp, hpComputed: hp, typedHp: typed,
      ac: ac, touch: 10 + mod.dex + size + dodge + misc,
      flatFooted: 10 + natural + size + misc + Math.min(0, mod.dex), natural: natural,
      bab: row.bab,
      fort: row.good + mod.con + (has('Great Fortitude') ? 2 : 0),
      ref: row.good + mod.dex + (has('Lightning Reflexes') ? 2 : 0),
      will: row.will + mod.wis + (has('Iron Will') ? 2 : 0),
      init: mod.dex + (has('Improved Initiative') ? 4 : 0),
      cmb: row.bab + cmbAbility - size, cmd: 10 + row.bab + mod.str + mod.dex + dodge - size,
      speed: kind.speed, otherSpeed: [kind.climb ? 'climb ' + kind.climb + ' ft.' : '',
        kind.other || '', kind.swim && !kind.other ? 'swim ' + kind.swim + ' ft.' : ''].filter(Boolean).join(', '),
      attacks: attacks, skills: skills, skillRanks: { total: rankTotal, spent: spent },
      feats: row.feats, tricks: row.tricks, special: special,
      qualities: adv.replace ? adv.qualities : [kind.qualities, adv.qualities].filter(Boolean).join('; '),
      advancesAt: kind.adv.at, reached: reached, increaseDue: level >= 4,
      warnings: warnings
    };
  };

  /* ------------------------------------------------------------------ skills */
  /* Class skills handed out by something other than the class itself. Kept here because the
     trait and domain files are generated. Traits of the first kind name one skill; the second
     kind let the player pick one. */
  const TRAIT_SKILL = {
    'Caretaker': 'Heal', 'Ease of Faith': 'Diplomacy', 'Classically Schooled': 'Spellcraft',
    'Dangerously Curious': 'Use Magic Device', 'Bully': 'Intimidate',
    'Child of the Streets': 'Sleight of Hand', 'Fast-Talker': 'Bluff', 'Poverty-Stricken': 'Survival',
    'Suspicious': 'Sense Motive', 'Highlander': 'Stealth', 'River Rat': 'Swim',
    'Eyes and Ears of the City': 'Perception'
  };
  const TRAIT_SKILL_PICK = {
    'Child of the Temple': ['Knowledge (nobility)', 'Knowledge (religion)'],
    'Devotee of the Green': ['Knowledge (geography)', 'Knowledge (nature)'],
    'Scholar of the Great Beyond': ['Knowledge (history)', 'Knowledge (planes)'],
    'Scholar of Ruins': ['Knowledge (geography)', 'Knowledge (dungeoneering)'],
    'World Traveler': ['Diplomacy', 'Knowledge (local)', 'Sense Motive'],
    'Militia Veteran': ['Profession', 'Ride', 'Survival'],
    'Savanna Child': ['Handle Animal', 'Knowledge (nature)', 'Ride'],
    'Vagabond Child': ['Disable Device', 'Escape Artist', 'Sleight of Hand'],
    'Child of Nature': ['Knowledge (nature)', 'Survival'],
    'Divine Courtesan': ['Diplomacy', 'Sense Motive'],
    'Guardian of the Forge': ['Knowledge (engineering)', 'Knowledge (history)'],
    'Wisdom in the Flesh': D.SKILLS.filter(function (s) { return /^(str|dex|con)$/.test(s.ab); })
      .map(function (s) { return s.name; })
  };
  const KNOWLEDGE = D.SKILLS.map(function (s) { return s.name; })
    .filter(function (n) { return /^Knowledge /.test(n); });
  const OPTION_SKILLS = {
    'domain:Animal': ['Knowledge (nature)'],
    'domain:Knowledge': KNOWLEDGE,
    'domain:Trickery': ['Bluff', 'Disguise', 'Stealth'],
    'natureBond:Animal': ['Knowledge (nature)'],
    'rogueTalent:Survivalist': ['Heal', 'Survival']
  };

  /* Every extra grant the character holds: {from, skills} when it is settled, or
     {from, options, picked} when the player has a skill to choose. */
  E.classSkillGrants = function (ch) {
    const out = [], picks = ch.classSkillPicks || {};
    const pick = function (from, options) {
      out.push({ from: from, options: options, picked: options.indexOf(picks[from]) >= 0 ? picks[from] : '' });
    };
    (ch.traits || []).forEach(function (name) {
      const t = E.traitByName(name);
      if (!t) return;
      if (TRAIT_SKILL[t.name]) out.push({ from: t.name, skills: [TRAIT_SKILL[t.name]] });
      if (TRAIT_SKILL_PICK[t.name]) pick(t.name, TRAIT_SKILL_PICK[t.name]);
    });
    E.choiceSlots(ch).forEach(function (slot) {
      const o = slot.option;
      if (!o) return;
      /* A bloodline, mystery or order carries its class skills in the data. */
      const skills = (o.classSkills || []).concat(OPTION_SKILLS[slot.list + ':' + (o.of || o.name)] || []);
      if (skills.length) out.push({ from: o.name, skills: skills });
      if (slot.list === 'bloodline' && o.name === 'Arcane') pick('Arcane bloodline', KNOWLEDGE);
    });
    return out;
  };

  E.classSkillSet = function (ch) {
    const set = {};
    (ch.levels || []).forEach(function (l) {
      const c = E.classDef(ch, l.cls);
      if (c) c.classSkills.forEach(function (s) { set[s] = true; });
    });
    E.classSkillGrants(ch).forEach(function (g) {
      (g.skills || (g.picked ? [g.picked] : [])).forEach(function (s) { set[s] = true; });
    });
    return set;
  };

  /* The most ranks one skill may be set to now: no more than the character has levels, and no
     more than it holds already plus what is left to spend. Over budget, it can be kept or
     lowered but not raised. Class, feat and item bonuses come on top of the ranks, so a skill's
     total may well be higher. */
  E.rankLimit = function (ch, name) {
    const held = Number(((ch.skills || {})[name] || {}).ranks) || 0;
    return Math.min(E.totalLevel(ch), held + Math.max(0, E.skillRankBudget(ch).left));
  };

  E.cappedRanks = function (ch, name, value) {
    return Math.max(0, Math.min(E.rankLimit(ch, name), Math.floor(Number(value) || 0)));
  };

  E.skillRankBudget = function (ch) {
    const mods = E.abilityMods(ch);
    let total = 0;
    E.levelSequence(ch).forEach(function (cls) {
      const c = D.CLASS_BY_NAME[cls];
      const base = c ? c.skillRanks : 2;
      total += Math.max(1, base + mods.int);
    });
    /* Human: +1 skill rank per level. */
    if (ch.race === 'Human') total += E.totalLevel(ch);
    total += ch.favoredSkillRanks || 0;
    /* An import gives one rank to every skill the pregame recorded. Where that is more than
       the 1st level pays for, the extra ranks are free (owner). Worked out from the record
       each time, so a change of class or INT cannot leave the sheet over budget, and
       characters imported before this rule get it too. */
    const pregame = (ch.twoSnakes && ch.twoSnakes.skillHints) || [];
    const first = E.levelSequence(ch)[0];
    let free = 0;
    if (first) {
      const c = D.CLASS_BY_NAME[first];
      const paid = Math.max(1, (c ? c.skillRanks : 2) + mods.int) + (ch.race === 'Human' ? 1 : 0);
      free = Math.max(0, pregame.length - paid);
    }
    total += free;
    const spent = Object.keys(ch.skills || {}).reduce(function (s, k) {
      return s + (Number(ch.skills[k].ranks) || 0);
    }, 0);
    return { total: total, spent: spent, left: total - spent, free: free };
  };

  /* The skill typed beside a feat: case and punctuation do not matter, "arcana" is Knowledge
     (arcana), and a specialty after Craft, Perform or Profession is dropped. '' when unknown. */
  E.skillNamed = function (text) {
    const squash = function (s) { return String(s || '').toLowerCase().replace(/[^a-z]+/g, ''); };
    const want = squash(String(text || '').replace(/^\s*(craft|perform|profession)\b.*$/i, '$1'));
    if (!want) return '';
    const hit = D.SKILLS.filter(function (s) {
      const know = /^Knowledge \((\w+)\)$/.exec(s.name);
      return squash(s.name) === want || (!!know && know[1] === want);
    })[0];
    return hit ? hit.name : '';
  };

  /* Each kind of Perform is a skill of its own: the first is stored as 'Perform', as it always
     was, and the others as 'Perform 2', 'Perform 3' and so on. */
  const PERFORM_KEY = /^Perform (\d+)$/;
  E.performKeys = function (ch) {
    const num = function (k) { return Number(PERFORM_KEY.exec(k)[1]); };
    return ['Perform'].concat(Object.keys(ch.skills || {}).filter(function (k) { return PERFORM_KEY.test(k); })
      .sort(function (a, b) { return num(a) - num(b); }));
  };
  E.addPerform = function (ch) {
    const last = PERFORM_KEY.exec(E.performKeys(ch).pop());
    const key = 'Perform ' + (last ? Number(last[1]) + 1 : 2);
    if (!ch.skills) ch.skills = {};
    ch.skills[key] = { ranks: 0, misc: 0, spec: '' };
    return key;
  };
  /* The first Perform stays; another goes with its ranks, which are then free to spend. */
  E.removePerform = function (ch, key) {
    if (PERFORM_KEY.test(key)) delete ch.skills[key];
  };
  /* A stored skill in words: 'Perform 2' set to Sing is "Perform (Sing)". */
  E.skillLabel = function (ch, key) {
    const spec = ((ch.skills || {})[key] || {}).spec;
    return (PERFORM_KEY.test(key) ? 'Perform' : key) + (spec ? ' (' + spec + ')' : '');
  };
  const sameText = function (a, b) {
    return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  };
  /* Skill Focus in one kind of Perform goes to the Perform set to it, else to the first. */
  const performFocus = function (ch, choice) {
    const kind = String(choice || '').replace(/^\s*perform\b/i, '').replace(/[()]/g, '');
    return E.performKeys(ch).filter(function (k) {
      return sameText(((ch.skills || {})[k] || {}).spec, kind);
    })[0] || 'Perform';
  };
  /* The kinds of Perform a bard has chosen for versatile performance. */
  E.versatileChoices = function (ch) {
    return E.choiceSlots(ch).filter(function (s) { return s.list === 'versatilePerformance' && s.option; })
      .map(function (s) { return s.option; });
  };

  E.skillTable = function (ch, d) {
    const cs = E.classSkillSet(ch);
    const mods = d.mods;
    const itemBonus = {};
    (ch.magic || []).forEach(function (mi) {
      const def = D.MAGIC_ITEMS.find(function (x) { return x.name === mi.name; });
      if (def && def.eff && def.eff.skill) {
        Object.keys(def.eff.skill).forEach(function (k) {
          itemBonus[k] = Math.max(itemBonus[k] || 0, def.eff.skill[k]);
        });
      }
    });
    const featBonus = {};
    (ch.feats || []).forEach(function (f) {
      let focused = f.name === 'Skill Focus' && E.skillNamed(f.choice);
      if (focused === 'Perform') focused = performFocus(ch, f.choice);
      if (focused) featBonus[focused] = (featBonus[focused] || 0) + 3;
      const pairs = {
        Acrobatic: ['Acrobatics', 'Fly'], Alertness: ['Perception', 'Sense Motive'],
        'Animal Affinity': ['Handle Animal', 'Ride'], Athletic: ['Climb', 'Swim'],
        Deceitful: ['Bluff', 'Disguise'], 'Deft Hands': ['Disable Device', 'Sleight of Hand'],
        'Magical Aptitude': ['Spellcraft', 'Use Magic Device'], Persuasive: ['Diplomacy', 'Intimidate'],
        'Self-Sufficient': ['Heal', 'Survival'], Stealthy: ['Escape Artist', 'Stealth']
      };
      if (pairs[f.name]) pairs[f.name].forEach(function (s) { featBonus[s] = (featBonus[s] || 0) + 2; });
    });

    if (E.hasFeat(ch, 'Intimidating Prowess')) featBonus.Intimidate = (featBonus.Intimidate || 0) + mods.str;

    const featureBonus = {};
    const addFeature = function (name, n) { featureBonus[name] = (featureBonus[name] || 0) + n; };
    const powerNote = {};
    const addNote = function (name, text) { powerNote[name] = powerNote[name] ? powerNote[name] + ' · ' + text : text; };
    /* School powers that add to a skill. */
    E.powers(ch).forEach(function (p) {
      Object.keys(p.adds || {}).forEach(function (k) {
        if (k.indexOf('skill:') === 0) addFeature(k.slice(6), p.adds[k]);
      });
    });
    const familiar = E.familiar(ch);
    if (familiar) {
      Object.keys(familiar.gives.skill || {}).forEach(function (name) {
        addFeature(name, familiar.gives.skill[name]);
        addNote(name, 'familiar +' + familiar.gives.skill[name] + ' counted');
      });
      if (familiar.name === 'Hawk') addNote('Perception', 'familiar +3 by sight in bright light');
      if (familiar.name === 'Owl') addNote('Perception', 'familiar +3 by sight in shadow or darkness');
    }
    if (classHas(ch, 'Inquisitor', /^Stern Gaze$/)) {
      const gaze = halfMin(E.classLevel(ch, 'Inquisitor'));
      addFeature('Intimidate', gaze);
      addFeature('Sense Motive', gaze);
    }
    if (classHas(ch, 'Inquisitor', /^Monster Lore$/) && mods.wis > 0) {
      ['arcana', 'dungeoneering', 'local', 'nature', 'planes', 'religion'].forEach(function (k) {
        addNote('Knowledge (' + k + ')', 'Monster Lore +' + mods.wis + ' to identify creatures');
      });
    }
    /* Trapfinding: half the level of the class that has it, at least 1. Two do not add. */
    const finding = ['Rogue', 'Ranger', 'Bard'].filter(function (c) { return classHas(ch, c, /^Trapfinding$/); })
      .reduce(function (n, c) { return Math.max(n, halfMin(E.classLevel(ch, c))); }, 0);
    if (finding) {
      addFeature('Disable Device', finding);
      addNote('Perception', 'Trapfinding +' + finding + ' to find traps');
    }
    if (classHas(ch, 'Druid', /^Nature Sense$/)) {
      addFeature('Knowledge (nature)', 2);
      addFeature('Survival', 2);
    }
    /* Bardic knowledge: half the bard level on every Knowledge skill, each usable without ranks.
       An archetype that replaces it takes the feature out of the class. */
    const lore = classHas(ch, 'Bard', /^Bardic Knowledge$/)
      ? E.stepped({ half: true }, E.classLevel(ch, 'Bard')) : 0;
    if (lore) KNOWLEDGE.forEach(function (name) { addFeature(name, lore); });
    /* Raging Climber and Swimmer: the barbarian level as an enhancement bonus while raging
       (CRB). Feral mutagen: +2 competence on Intimidate while a mutagen is in effect (APG), so
       it does not add to an item's competence bonus. */
    const on = E.activeState(ch);
    const picked = E.choiceSlots(ch).map(function (s) { return s.value; });
    [['Raging Climber', 'Climb'], ['Raging Swimmer', 'Swim']].forEach(function (r) {
      const n = E.classLevel(ch, 'Barbarian');
      if (!n || picked.indexOf(r[0]) < 0) return;
      if (on.rage) addFeature(r[1], n);
      addNote(r[1], r[0] + ' +' + n + (on.rage ? ' counted' : ' while raging'));
    });
    if (heldDiscovery(ch, 'Feral mutagen')) {
      const more = Math.max(0, 2 - (itemBonus.Intimidate || 0));
      if (on.mutagen && more) addFeature('Intimidate', more);
      if (more) addNote('Intimidate', 'Feral mutagen +' + more + (on.mutagen ? ' counted' : ' while a mutagen is in effect'));
    }
    /* Track: half the class level on Survival, only to follow tracks. */
    const trackers = ['Ranger', 'Inquisitor'].filter(function (c) { return classHas(ch, c, /^Track$/); })
      .map(function (c) { return Math.max(1, Math.floor(E.classLevel(ch, c) / 2)); });
    if (trackers.length) {
      addNote('Survival', 'Track +' + trackers.reduce(function (a, b) { return a + b; }, 0) + ' to follow tracks');
    }
    const armorType = d.form ? 'none' : E.armorDef(ch).type;
    let acrobat = false;
    E.activeArchetypes(ch).forEach(function (x) {
      (x.a.bonus || []).forEach(function (b) {
        const n = E.stepped(b, x.L);
        if (n) b.skills.forEach(function (name) { addFeature(name, n); });
      });
      if (x.a.acrobat) {
        acrobat = armorType === 'none' || armorType === 'light';
        if (armorType === 'none') { addFeature('Acrobatics', 2); addFeature('Fly', 2); }
      }
    });
    /* Alchemy: the alchemist level as a competence bonus on Craft (alchemy), only when making an
       alchemical item, so it is written beside the total and not added to it. The sheet has one
       Craft row; its ranks count where what is typed beside it says alchemy. */
    const alchemist = E.classLevel(ch, 'Alchemist');
    const alchemyNote = function (spec, total, int) {
      return /alch/i.test(spec || '')
        ? 'making alchemical items ' + E.sign(total + alchemist)
        : 'making alchemical items ' + E.sign(int + alchemist) + ' (type alchemy here to count ranks)';
    };
    const ACROBAT_SKILLS = ['Acrobatics', 'Climb', 'Fly', 'Sleight of Hand', 'Stealth'];

    /* Size in wild shape: four times the AC step to Stealth, twice to Fly; perfect flight +8. */
    const sizeBonus = d.form ? { Stealth: 4 * d.form.size, Fly: 2 * d.form.size + (d.form.fly || 0) } : {};

    const row = function (sk, key) {
      const rec = (ch.skills || {})[key] || { ranks: 0, misc: 0 };
      /* Skill Focus in a Perform is held by its stored name; every other bonus by the skill's. */
      const focus = featBonus[key] || 0;
      const ranks = Number(rec.ranks) || 0;
      const isClass = !!cs[sk.name];
      const trainedOnly = sk.tr && !(lore && KNOWLEDGE.indexOf(sk.name) >= 0);
      /* The +3 for a trained class skill, plus anything a class feature adds to this skill. */
      const classBonus = ((isClass && ranks > 0) ? 3 : 0) + (featureBonus[sk.name] || 0);
      const noRage = !!(d.on && d.on.rage) && ['cha', 'dex', 'int'].indexOf(sk.ab) >= 0
        && RAGE_SKILLS.indexOf(sk.name) < 0;
      const acp = sk.acp ? (acrobat && ACROBAT_SKILLS.indexOf(sk.name) >= 0 ? d.acpNoArmor : d.acp) : 0;
      const total = ranks + mods[sk.ab] + classBonus + focus +
                    (itemBonus[sk.name] || 0) + (Number(rec.misc) || 0) + acp + (sizeBonus[sk.name] || 0);
      return {
        name: sk.name, key: key, extra: key !== sk.name, via: '',
        note: sk.name === 'Craft' && alchemist ? alchemyNote(rec.spec, total, mods.int) : powerNote[sk.name] || '',
        ab: sk.ab, trainedOnly: trainedOnly, isClass: isClass, ranks: ranks, spec: rec.spec || '',
        ability: mods[sk.ab], classBonus: classBonus, feat: focus,
        item: itemBonus[sk.name] || 0, misc: Number(rec.misc) || 0, acp: acp, size: sizeBonus[sk.name] || 0,
        total: total, usable: (!trainedOnly || ranks > 0) && !noRage, noRage: noRage
      };
    };
    const rows = [];
    D.SKILLS.forEach(function (sk) {
      (sk.name === 'Perform' ? E.performKeys(ch) : [sk.name]).forEach(function (key) { rows.push(row(sk, key)); });
    });

    /* Versatile performance: the total Perform bonus in place of each of its two skills, where
       that is higher, or where the skill could not otherwise be used. Armor check penalty still
       comes off Acrobatics and Fly (owner's ruling, 2027-01-01). */
    E.versatileChoices(ch).forEach(function (type) {
      const best = rows.filter(function (r) { return r.name === 'Perform' && sameText(r.spec, type.name); })
        .sort(function (a, b) { return b.total - a.total; })[0];
      if (!best) return;
      rows.forEach(function (r) {
        if (type.skills.indexOf(r.name) < 0) return;
        const untrained = r.trainedOnly && !r.ranks && !r.via;
        const inPlace = best.total + r.acp;
        if (untrained || inPlace > r.total) { r.total = inPlace; r.via = 'Perform (' + type.name + ')'; }
        r.usable = !r.noRage;
      });
    });
    return rows;
  };

  /* ------------------------------------------------------------------ sorcerer bloodline
     Bonus spells and feats are read from the bloodline's rules text in the generated choices. */
  const bloodline = function (ch) {
    const slot = E.choiceSlots(ch).filter(function (s) { return s.cls === 'Sorcerer' && s.list === 'bloodline' && s.option; })[0];
    return slot ? slot.option : null;
  };
  /* Where a bonus spell is banned for players, the one given instead (owner: "a reasonable
     substitution"; the picks are the same spell level and on the sorcerer list). */
  E.BONUS_SUBSTITUTES = { Identify: 'Comprehend Languages', Invisibility: 'Blur', Fly: 'Haste' };
  /* One spell at sorcerer 3rd, 5th, 7th and so on: {name, level, gained, instead, note}. They are
     known free and do not count against spells known. */
  E.bonusSpells = function (ch) {
    const n = E.classLevel(ch, 'Sorcerer'), blood = n ? bloodline(ch) : null;
    if (!blood) return [];
    const line = (/Bonus spells:([^\n]*)/.exec(blood.text) || [])[1] || '';
    const element = E.choiceSlots(ch).filter(function (s) { return s.list === 'element' && s.option; })[0];
    const energy = element ? ((/Energy type: (\w+)/.exec(element.option.text) || [])[1] || '').toLowerCase() : '';
    const each = /([A-Za-z' ]+?)\s*(\*?)\s*(\([^)0-9]*\))?\s*\((\d+)(?:st|nd|rd|th)[^)]*\)/g;
    const out = [];
    let m;
    while ((m = each.exec(line))) {
      const gained = Number(m[4]);
      let sp = E.findSpell(m[1].trim());
      if (gained > n || !sp) continue;
      let instead = '';
      if (E.BONUS_SUBSTITUTES[sp.name]) { instead = sp.name; sp = E.findSpell(E.BONUS_SUBSTITUTES[sp.name]); }
      /* the Elemental bloodline's starred spells take the element's energy */
      const changed = blood.name === 'Elemental' && m[2] && energy && energy !== 'fire';
      out.push({ name: sp.name, level: (gained - 1) / 2, gained: gained, instead: instead,
        note: changed ? energy + ' in place of fire' : (m[3] || '').replace(/[()]/g, '') });
    }
    return out;
  };
  /* Every spell a class hands its caster free: a bloodline's, a mystery's with cure or inflict,
     a patron's. {name, level, gained, instead, note}. */
  const HEALING_SPELLS = ['Light', 'Moderate', 'Serious', 'Critical'];
  const chosen = function (ch, cls, list) {
    return E.choiceSlots(ch).filter(function (s) { return s.cls === cls && s.list === list && s.option; })[0] || null;
  };
  E.classBonusSpells = function (ch, cls, maxLv) {
    const out = grantedSpells(ch, cls, maxLv);
    const key = D.CLASS_SPELL_KEY[cls];
    E.favoredAlts(ch).forEach(function (a) {
      const sp = a.cls === cls && E.favoredDef(ch, cls, a.opt).kind === 'spell' && D.SPELL_BY_NAME[a.pick];
      if (!sp || sp.lv[key] === undefined || out.some(function (b) { return b.name === sp.name; })) return;
      out.push({ name: sp.name, level: sp.lv[key], gained: a.at, instead: '', note: '', fcb: true });
    });
    return out;
  };
  const grantedSpells = function (ch, cls, maxLv) {
    if (cls === 'Sorcerer') return E.bonusSpells(ch);
    if (cls !== 'Oracle' && cls !== 'Witch') return [];
    const n = E.classLevel(ch, cls), out = [];
    const add = function (name, level, gained) {
      let sp = E.findSpell(name), instead = '';
      if (!sp) return;
      if (E.BONUS_SUBSTITUTES[sp.name]) { instead = sp.name; sp = E.findSpell(E.BONUS_SUBSTITUTES[sp.name]); }
      if (!out.some(function (b) { return b.name === sp.name; })) {
        out.push({ name: sp.name, level: level, gained: gained, instead: instead, note: '' });
      }
    };
    const source = chosen(ch, cls, cls === 'Oracle' ? 'mystery' : 'patron');
    const text = source ? source.option.text : '';
    if (cls === 'Oracle') {
      const kind = chosen(ch, cls, 'healing');
      if (kind) HEALING_SPELLS.slice(0, Math.max(0, maxLv)).forEach(function (w, i) {
        add(kind.value + ' ' + w + ' Wounds', i + 1, 0);
      });
      const line = (/Bonus spells:([^\n]*)/.exec(text) || [])[1] || '';
      const each = /\s*([^,(]+?(?:\([a-z ]+\))?)\s*\((\d+)(?:st|nd|rd|th)\)/g;
      let m;
      while ((m = each.exec(line))) if (Number(m[2]) <= n) add(m[1].trim(), Number(m[2]) / 2, Number(m[2]));
    } else {
      const pair = /(\d+)(?:st|nd|rd|th)\s*\u2014\s*([^,.]+)/g;
      let m;
      while ((m = pair.exec(text))) if (Number(m[1]) <= n) add(m[2].trim(), Number(m[1]) / 2, Number(m[1]));
    }
    return out.sort(function (a, b) { return a.level - b.level; });
  };
  const BONUS_LABEL = { Sorcerer: 'Bloodline spells', Oracle: 'Mystery and cure or inflict spells', Witch: 'Patron spells' };

  /* A caster's free spells as the lines to show: the class's own, and the favored class's. */
  E.bonusSpellLines = function (c) {
    return [[c.bonusLabel, false], ['Favored class spells', true]].map(function (g) {
      const mine = c.bonusSpells.filter(function (b) { return !!b.fcb === g[1]; });
      return mine.length ? { label: g[0], text: mine.map(E.bonusSpellText).join(' · ') } : null;
    }).filter(Boolean);
  };

  /* A bonus spell in words: "1st Comprehend Languages (in place of Identify)". */
  E.bonusSpellText = function (b) {
    const more = [b.note, b.instead ? 'in place of ' + b.instead : ''].filter(Boolean).join('; ');
    return ['0-level', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'][b.level] + ' ' + b.name
      + (more ? ' (' + more + ')' : '');
  };

  /* The feats on the bloodline's list, as {name, skill}; skill is set for a Skill Focus. */
  E.bloodlineFeats = function (ch) {
    const blood = bloodline(ch);
    const line = blood ? ((/Bonus feats:([^\n]*)/.exec(blood.text) || [])[1] || '') : '';
    return line.split(',').map(function (t) {
      const m = /^\s*([^(]+?)\s*(?:\((.*)\))?\s*\.?\s*$/.exec(t);
      if (!m) return null;
      /* by the builder's own name, which the picker searches: the text has "Point Blank Shot" */
      const squash = function (x) { return x.toLowerCase().replace(/[^a-z]+/g, ''); };
      const known = D.FEATS.filter(function (f) { return squash(f.name) === squash(m[1]); })[0];
      return { name: known ? known.name : m[1], skill: (m[2] || '').replace(/\[/g, '(').replace(/\]/g, ')') };
    }).filter(Boolean);
  };
  /* The bloodline bonus feat comes at sorcerer 7th (then every six levels, past this sheet). */
  E.bloodlineSlots = function (ch) {
    return E.classLevel(ch, 'Sorcerer') >= 7 && E.bloodlineFeats(ch).length ? 1 : 0;
  };
  /* Which taken feat sits in it (by position), or -1. One that is not a combat feat is seated
     first, which leaves the combat ones for a Fighter's slots. */
  E.bloodlineFeatAt = function (ch, taken) {
    if (!E.bloodlineSlots(ch)) return -1;
    const squash = function (s) { return String(s || '').toLowerCase().replace(/[^a-z]+/g, ''); };
    const list = E.bloodlineFeats(ch);
    const fits = (ch.feats || []).map(function (f, i) { return { f: f, i: i }; }).filter(function (x) {
      return !(taken || {})[x.i] && !E.grantedBy(ch, x.f.name) && list.some(function (l) {
        return squash(l.name) === squash(x.f.name)
          && (!l.skill || E.skillNamed(x.f.choice) === E.skillNamed(l.skill));
      });
    });
    const combat = function (x) { return (D.FEAT_BY_NAME[x.f.name] || {}).type === 'combat' ? 1 : 0; };
    fits.sort(function (a, b) { return combat(a) - combat(b) || a.i - b.i; });
    return fits.length ? fits[0].i : -1;
  };

  /* ------------------------------------------------------------------ spellcasting */
  /* The summon nature's ally spells a druid may cast in place of a prepared spell. None where an
     archetype has given the ability up (its own "Spontaneous Casting" is a different one). */
  const summons = function (ch, maxLv) {
    const has = E.classFeatures(ch, 'Druid', /^Spontaneous Casting$/).some(function (f) { return !f.archetype; });
    if (!has) return [];
    return ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'].slice(0, Math.max(0, maxLv))
      .map(function (n) { return "Summon Nature's Ally " + n; })
      .filter(function (n) { return !!D.SPELL_BY_NAME[n]; });
  };
  /* A cleric's spontaneous spells follow the energy they channel. */
  const healings = function (ch, maxLv) {
    const kind = E.channelKind(ch);
    if (!kind || !classHas(ch, 'Cleric', /^Spontaneous Casting$/)) return [];
    const word = kind === 'Positive energy' ? 'Cure' : 'Inflict';
    return HEALING_SPELLS.slice(0, Math.max(0, maxLv)).map(function (w) { return word + ' ' + w + ' Wounds'; })
      .filter(function (n) { return !!D.SPELL_BY_NAME[n]; });
  };
  /* A druid whose nature bond is a domain rather than an animal: the domain, with its spells
     read out of the generated rules text ("Domain spells: 1st— obscuring mist , 2nd— ..."). */
  const domainList = function (option) {
    const text = String((option || {}).text || '').split('Domain spells:')[1] || '';
    const spells = [];
    text.replace(/\.\s*$/, '').split(/,\s*(?=\d(?:st|nd|rd|th)—)/).forEach(function (part) {
      const m = /^\s*(\d)(?:st|nd|rd|th)—\s*(.+?)\s*$/.exec(part);
      if (m) spells.push({ level: Number(m[1]), name: m[2] });
    });
    return spells;
  };
  E.druidDomain = function (ch) {
    const slot = E.choiceSlots(ch).filter(function (x) { return x.cls === 'Druid' && x.list === 'natureBond'; })[0];
    if (!slot || !slot.option || slot.value === 'Animal companion') return null;
    return { name: slot.value, spells: domainList(slot.option) };
  };
  /* A cleric's two domains share the one extra slot a level. */
  E.clericDomains = function (ch) {
    const slots = E.choiceSlots(ch).filter(function (x) { return x.cls === 'Cleric' && x.list === 'domain' && x.option; });
    if (!slots.length) return null;
    const spells = [];
    slots.forEach(function (s) {
      domainList(s.option).forEach(function (x) {
        if (!spells.some(function (y) { return y.level === x.level && y.name === x.name; })) spells.push(x);
      });
    });
    spells.sort(function (a, b) { return a.level - b.level; });
    return { name: slots.map(function (s) { return s.value; }).join(' and '), spells: spells };
  };
  /* A specialist wizard's school, '' for a universalist or before one is chosen. */
  E.wizardSchool = function (ch) {
    const v = (ch.choices || {})['Wizard|school|1|0'] || '';
    return E.classLevel(ch, 'Wizard') && v !== 'Universalist' ? v : '';
  };

  /* The pregame and the domain texts write "cure light wounds", "greater magic fang (mass)". */
  let spellIndex = null;
  E.findSpell = function (name) {
    const norm = function (x) {
      return String(x).toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').sort().join(' ');
    };
    if (D.SPELL_BY_NAME[name]) return D.SPELL_BY_NAME[name];
    if (!spellIndex) {
      spellIndex = {};
      D.SPELLS.forEach(function (sp) { spellIndex[norm(sp.name)] = sp; });
    }
    return spellIndex[norm(name)] || null;
  };

  /* The DM's list of spells player characters may not have in this adventure. They stay listed,
     greyed out, so the DM can still give them to NPCs. Edit this line to change the list. */
  E.BANNED_SPELLS = ['Detect Magic', 'Invisibility', 'Fly', 'Identify', 'Arcane Sight', 'Rope Trick'];
  /* Items the DM has moved to "Items with undiscovered effects". The move changes only where a row
     is SHOWN: the character record is never rewritten, so a player's older copy cannot undo it, and
     "Put back" cannot lose anything. Each entry's `from` claims exactly one row of one list, the
     one with the same note where there is one. Returns { magic: {rowIndex: true}, ... }. */
  E.claimedRows = function (ch, entries) {
    const out = { magic: {}, items: {}, weapons: {} };
    const str = function (v) { return String(v || ''); };
    const claims = (entries || []).filter(function (e) { return e && e.from && out[e.from.list]; });
    const done = [];
    [true, false].forEach(function (exact) {
      claims.forEach(function (e, n) {
        if (done[n]) return;
        const rows = (ch && ch[e.from.list]) || [];
        for (let i = 0; i < rows.length; i++) {
          if (out[e.from.list][i] || str(rows[i].name) !== str(e.from.name)) continue;
          if (exact && str(rows[i].note) !== str(e.from.note)) continue;
          out[e.from.list][i] = true; done[n] = true;
          return;
        }
      });
    });
    return out;
  };

  /* A magic item's effect note, split into effects the DM can reveal one at a time, and the
     importer's own remarks, which are for the DM. */
  E.splitEffects = function (note) {
    const aside = [];
    const rest = String(note || '')
      .replace(/Taken when captured — recover, replace or have the DM restore it\./g, '')
      .replace(/UNCONFIRMED[\s\S]*?DM to rule\./g, function (m) { aside.push(m); return ''; });
    const effects = rest.split(/(?=Drawback:)/).map(function (t) { return t.trim(); }).filter(Boolean);
    return { effects: effects, aside: aside.join(' ') };
  };

  E.isBanned = function (name) {
    const sp = E.findSpell(name);
    return E.BANNED_SPELLS.indexOf(sp ? sp.name : name) >= 0;
  };

  /* ------------------------------------------------------------------ preparing spells */
  /* One row for every slot of every class that prepares, with what that slot can hold. A lower
     level may always fill a higher slot. Cantrips and orisons are not used up. */
  const METAL_ARMOR = ['Studded leather', 'Chain shirt', 'Scale mail', 'Chainmail', 'Breastplate', 'Splint mail',
    'Banded mail', 'Half-plate', 'Full plate'];                  /* a druid may wear padded, leather or hide */
  const FULL_LIST = ['Cleric', 'Druid', 'Paladin', 'Ranger'];      /* prepare from the whole class list */
  /* MULTICLASS: a recorded spell on two of the character's lists is one class's, the other's or
     both. The player says which (ch.spells.owner); until then '' and it is treated as either. */
  E.spellHolders = function (casting, sp) {
    return sp ? casting.filter(function (c) { return sp.lv[c.listKey] !== undefined; })
      .map(function (c) { return c.cls; }) : [];
  };
  E.spellOwner = function (ch, casting, sp) {
    const on = E.spellHolders(casting, sp);
    if (on.length < 2) return on[0] || '';
    const said = ((ch.spells && ch.spells.owner) || {})[sp.name];
    return said === 'Both' || on.indexOf(said) >= 0 ? said : '';
  };
  E.setSpellOwner = function (ch, name, cls) {
    ch.spells.owner = ch.spells.owner || {};
    if (cls) ch.spells.owner[name] = cls; else delete ch.spells.owner[name];
  };
  const mayBe = function (owner, cls) { return !owner || owner === 'Both' || owner === cls; };
  E.preparation = function (ch, casting) {
    const stored = (ch.spells && ch.spells.prepared) || {};
    const known = (ch.spells && ch.spells.known) || [];
    const scores = E.abilityScores(ch);
    return casting.filter(function (c) { return c.type === 'prepared'; }).map(function (c) {
      const key = c.listKey, seen = {};
      let pool = [];
      const offer = function (sp) {
        if (sp && sp.lv[key] !== undefined && !seen[sp.name]) { seen[sp.name] = 1; pool.push({ sp: sp, level: sp.lv[key] }); }
      };
      if (FULL_LIST.indexOf(c.cls) >= 0) D.SPELLS.forEach(offer);
      else {
        known.forEach(function (n) {
          const sp = D.SPELL_BY_NAME[n];
          if (sp && mayBe(E.spellOwner(ch, casting, sp), c.cls)) offer(sp);
        });
        /* every cantrip is in a wizard's spellbook and known to a witch's familiar */
        if (c.cls === 'Wizard' || c.cls === 'Witch') D.SPELLS.forEach(function (sp) { if (sp.lv[key] === 0) offer(sp); });
      }
      c.bonusSpells.forEach(function (b) {
        const sp = D.SPELL_BY_NAME[b.name];
        if (sp && !seen[sp.name]) { seen[sp.name] = 1; pool.push({ sp: sp, level: b.level }); }
      });
      const school = c.cls === 'Wizard' ? E.wizardSchool(ch) : '';
      const opposed = c.cls === 'Wizard' ? E.choiceSlots(ch).filter(function (s) {
        return s.list === 'opposition' && s.value;
      }).map(function (s) { return s.value; }) : [];
      const against = (schoolOption(school) || {}).opposes || '';    /* an elemental school's opposite */
      const oppositionNote = function (sp) {
        if (!against) return opposed.indexOf(sp.school) >= 0 ? 'opposition school: takes two slots' : '';
        if (!E.schoolHolds(against, sp)) return '';
        return E.schoolHolds(school, sp) ? 'also on the ' + against + ' list, your opposed element: ask the DM whether it takes two slots'
          : 'opposed element: takes two slots';
      };
      const reach = (scores[c.ability] || 0) - 10;           /* no spell above ability - 10 */

      const rows = [];
      Object.keys(c.slots).map(Number).sort(function (a, b) { return a - b; }).forEach(function (L) {
        const extra = L > 0 ? (c.domain ? 'domain' : (school ? 'school' : '')) : '';
        for (let i = 0; i < c.slots[L]; i++) {
          const kind = extra && i === c.slots[L] - 1 ? extra : '';
          const rowKey = c.cls + '|' + L + '|' + (kind || i);
          const have = stored[rowKey] || {};
          let from = pool;
          if (kind === 'domain') {
            from = c.domain.spells.map(function (x) { return { sp: E.findSpell(x.name), level: x.level }; })
              .filter(function (x) { return !!x.sp; });
          } else if (kind === 'school') {
            from = pool.filter(function (x) { return x.level > 0 && E.schoolHolds(school, x.sp); });
          }
          from = from.filter(function (x) { return x.level <= L && x.level <= reach; });
          const groups = [];
          for (let lv = L; lv >= 0; lv--) {
            const names = from.filter(function (x) { return x.level === lv; }).map(function (x) { return x.sp.name; }).sort();
            if (names.length) groups.push({ level: lv, names: names });
          }
          const chosen = have.spell ? from.filter(function (x) { return x.sp.name === have.spell; })[0] : null;
          const sp = chosen ? chosen.sp : (have.spell ? D.SPELL_BY_NAME[have.spell] : null);
          rows.push({
            key: rowKey, level: L, kind: kind, spell: have.spell || '', cast: L > 0 && !!have.cast,
            expendable: L > 0, options: groups,
            dc: chosen && sp.save && sp.save !== '—' && !/^none/i.test(sp.save)
              ? c.saveDcBase + chosen.level + E.spellFocusBonus(ch, sp.school) : null,
            note: [have.spell && E.isBanned(have.spell) ? 'not allowed for players in this adventure' : '',
              sp ? oppositionNote(sp) : '']
              .filter(Boolean).join(' · '),
            problem: have.spell && !chosen ? have.spell + ' cannot go in this slot.' : ''
          });
        }
      });
      return { cls: c.cls, zeroLabel: c.zeroLabel, school: school, rows: rows };
    });
  };
  E.prepare = function (ch, key, spell) {
    ch.spells.prepared = ch.spells.prepared || {};
    if (spell) ch.spells.prepared[key] = { spell: spell, cast: false };
    else delete ch.spells.prepared[key];
  };
  /* After a night's rest: the cast ticks and every daily use come back. */
  E.newDay = function (ch) {
    ch.used = {};
    const p = (ch.spells && ch.spells.prepared) || {};
    Object.keys(p).forEach(function (k) { p[k].cast = false; });
  };

  /* A cleric, druid, paladin or ranger prepares from the whole class list, so choosing such a spell
     fills a slot and there is nothing to record. A spell that another of the character's classes
     also has on its list (a spellbook, spells known) is recorded as before. */
  E.slotOnly = function (casting, sp) {
    const on = sp ? casting.filter(function (c) { return sp.lv[c.listKey] !== undefined; }) : [];
    return on.length > 0 && on.every(function (c) { return FULL_LIST.indexOf(c.cls) >= 0; });
  };
  /* The first empty slot of the spell's own level that can hold it. Putting it in a higher slot
     is left to the drop-downs, so one is never used up without the player choosing to. */
  E.openSlot = function (prep, sp) {
    let found = null;
    prep.forEach(function (p) {
      p.rows.forEach(function (r) {
        if (found || r.spell) return;
        const fits = r.options.some(function (g) { return g.level === r.level && g.names.indexOf(sp.name) >= 0; });
        if (fits) found = { key: r.key, level: r.level };
      });
    });
    return found;
  };
  /* Spell name to the whole-list slots holding it, in slot order. */
  E.inSlots = function (prep) {
    const out = {};
    prep.forEach(function (p) {
      if (FULL_LIST.indexOf(p.cls) < 0) return;
      p.rows.forEach(function (r) {
        if (r.spell && !r.problem) (out[r.spell] = out[r.spell] || []).push({ key: r.key, level: r.level });
      });
    });
    return out;
  };

  /* Whether any of this character's classes can cast a spell today: the class must have reached that
     spell level AND the casting ability must be at least 10 + the level (CRB ch.9). Returns the
     spell level on this character's list, and why not when it cannot be cast. */
  E.spellAccess = function (ch, casting, sp) {
    const scores = E.abilityScores(ch);
    const on = casting.filter(function (c) { return sp.lv[c.listKey] !== undefined; })
      .map(function (c) { return { c: c, level: sp.lv[c.listKey] }; })
      .sort(function (a, b) { return a.level - b.level; });
    if (!on.length) return { ok: false, level: null, why: 'not on your class list' };
    const reached = on.filter(function (x) { return x.level <= x.c.maxSpellLevel; });
    const able = reached.filter(function (x) { return (scores[x.c.ability] || 0) >= 10 + x.level; })[0];
    if (able) return { ok: true, level: able.level, why: '' };
    const x = reached[0] || on[0];
    return {
      ok: false, level: x.level,
      why: reached.length
        ? 'needs ' + x.c.ability.toUpperCase() + ' ' + (10 + x.level)
        : 'your ' + x.c.cls + ' levels do not reach this spell level yet'
    };
  };

  /* Save DC of one spell for one caster: 10 + level + ability, +1 for Spell Focus in the
     spell's school and +1 more for Greater Spell Focus. */
  E.spellFocusBonus = function (ch, school) {
    const has = function (feat) {
      return (ch.feats || []).some(function (f) {
        return f.name === feat && String(f.choice || '').trim().toLowerCase() === String(school).toLowerCase();
      });
    };
    return (has('Spell Focus') ? 1 : 0) + (has('Greater Spell Focus') ? 1 : 0);
  };
  E.spellDC = function (ch, casting, spell) {
    return casting.saveDcBase + spell.lv[casting.listKey] + E.spellFocusBonus(ch, spell.school);
  };

  E.castingSummary = function (ch, mods) {
    const out = [];
    (ch.levels || []).forEach(function (entry) {
      const c = E.classDef(ch, entry.cls);
      if (!c || !c.casting) return;
      const cast = c.casting;
      const n = entry.n;
      /* A paladin or ranger casts from 4th, at class level \u2212 3. */
      const casterLevel = cast.startLevel ? Math.max(0, n - 3) : n;
      const abilityMod = mods[cast.ability];                 /* DCs and concentration */
      const slotMod = E.abilityMods(ch)[cast.ability];       /* a mutagen takes no slots away */
      const table = cast.spd[n] || {};
      const slots = {};
      const domain = c.name === 'Druid' ? E.druidDomain(ch) : (c.name === 'Cleric' ? E.clericDomains(ch) : null);
      const school = c.name === 'Wizard' ? E.wizardSchool(ch) : '';
      Object.keys(table).forEach(function (lv) {
        const L = Number(lv);
        let base = table[lv];
        /* Bonus spells for a high casting ability (CRB p.17), 1st level and up only. */
        if (L > 0 && slotMod >= L) base += Math.floor((slotMod - L) / 4) + 1;
        if ((cast.domainSlot || domain || school) && L > 0) base += 1;
        slots[L] = base;
      });
      const maxLv = Object.keys(table).map(Number).reduce(function (a, b) { return Math.max(a, b); }, -1);
      const divine = ['Cleric', 'Druid', 'Oracle', 'Inquisitor', 'Paladin', 'Ranger'];
      out.push({
        zeroLabel: divine.indexOf(c.name) >= 0 ? 'orisons' : 'cantrips',
        cls: c.name, type: cast.type, ability: cast.ability, abilityMod: abilityMod,
        casterLevel: casterLevel, slots: slots, known: cast.known ? cast.known[n] : null,
        maxSpellLevel: maxLv, cantripsAtWill: !!cast.cantripsAtWill,
        spellbook: !!cast.spellbook, familiarBook: !!cast.familiarBook, extracts: !!cast.extracts,
        school: school && baseSchool(school) !== school ? school + ' (' + baseSchool(school) + ')' : school,
        listKey: D.CLASS_SPELL_KEY[c.name],
        saveDcBase: 10 + abilityMod,
        concentration: casterLevel + abilityMod,
        spontaneous: c.name === 'Druid' ? summons(ch, maxLv) : (c.name === 'Cleric' ? healings(ch, maxLv) : []),
        bonusSpells: E.classBonusSpells(ch, c.name, maxLv),
        bonusLabel: BONUS_LABEL[c.name] || '',
        unverified: !!c.verify,
        domain: domain && {
          name: domain.name,
          spells: domain.spells.filter(function (x) { return x.level <= maxLv; })
        },
        minAbilityOk: (10 + maxLv) <= (E.abilityScores(ch)[cast.ability] || 0)
      });
    });
    return out;
  };

  /* Spontaneous casters have a fixed number of spells known. The list is not tagged by class,
     so a spell that some spellbook or full-list class of this character could also hold is
     never counted: on a multiclass this can miss an excess, but it cannot invent one. */
  const SPELL_LEVEL_NAME = ['0', '1st', '2nd', '3rd', '4th'];
  const isBonus = function (c, sp) {
    return c.bonusSpells.some(function (b) { return b.name === sp.name; });
  };
  const countKnown = function (ch, casting) {
    const count = {}, shared = [];
    const bump = function (c, level) {
      count[c.cls] = count[c.cls] || {};
      count[c.cls][level] = (count[c.cls][level] || 0) + 1;
    };
    ((ch.spells && ch.spells.known) || []).forEach(function (name) {
      const sp = D.SPELL_BY_NAME[name];
      if (!sp) return;
      /* a bonus spell is known already: it takes none of that class's own */
      const can = casting.filter(function (c) {
        return sp.lv[c.listKey] !== undefined && !isBonus(c, sp);
      });
      const owner = E.spellOwner(ch, casting, sp);
      if (owner) {
        can.forEach(function (c) { if (c.known && mayBe(owner, c.cls)) bump(c, sp.lv[c.listKey]); });
        return;
      }
      if (!can.length || can.some(function (c) { return !c.known; })) return;
      if (can.length === 1) bump(can[0], sp.lv[can[0].listKey]);
      else shared.push({ sp: sp, can: can });
    });
    /* A spell on two limited lists goes wherever there is still room. */
    shared.forEach(function (s) {
      const room = s.can.filter(function (c) {
        const L = s.sp.lv[c.listKey];
        return ((count[c.cls] || {})[L] || 0) < (c.known[L] || 0);
      })[0] || s.can[0];
      bump(room, s.sp.lv[room.listKey]);
    });
    return count;
  };

  E.spellsKnownOver = function (ch, casting) {
    const count = countKnown(ch, casting);
    const out = [];
    casting.forEach(function (c) {
      if (!c.known) return;
      Object.keys(count[c.cls] || {}).map(Number).sort().forEach(function (L) {
        const allowed = c.known[L] || 0;
        if (count[c.cls][L] > allowed) {
          out.push({ cls: c.cls, level: L, have: count[c.cls][L], allowed: allowed, zeroLabel: c.zeroLabel });
        }
      });
    });
    return out;
  };

  /* What each casting class may choose at each spell level, and what is still open. Three kinds:
     spells known (spontaneous), slots filled today (prepared), and the free entries in a
     spellbook, familiar or formula book, which have a total but no limit per level. */
  E.spellBudget = function (ch, casting) {
    const scores = E.abilityScores(ch);
    const items = E.enhancementBonuses(ch);
    const counted = countKnown(ch, casting);
    const prep = E.preparation(ch, casting);
    const numeric = function (o) { return Object.keys(o).map(Number).sort(function (a, b) { return a - b; }); };
    return casting.map(function (c) {
      const why = function (L) {
        return (scores[c.ability] || 0) >= 10 + L ? '' : 'needs ' + c.ability.toUpperCase() + ' ' + (10 + L);
      };
      const out = { cls: c.cls, zeroLabel: c.zeroLabel, known: null, prepared: null, book: null, uncounted: 0 };
      const mine = ((ch.spells && ch.spells.known) || []).map(function (n) { return D.SPELL_BY_NAME[n]; })
        .filter(function (sp) {
          return sp && sp.lv[c.listKey] !== undefined && !isBonus(c, sp) && mayBe(E.spellOwner(ch, casting, sp), c.cls);
        });
      const onList = function (sp, type) {
        return casting.some(function (o) { return type(o) && sp.lv[o.listKey] !== undefined; });
      };
      if (c.known) {
        out.known = numeric(c.known).map(function (L) {
          const have = (counted[c.cls] || {})[L] || 0;
          return { level: L, allowed: c.known[L], have: have, open: c.known[L] - have, why: why(L) };
        });
        /* The list is not tagged by class, so a spell another class could also hold is not counted. */
        out.uncounted = mine.filter(function (sp) {
          return !E.spellOwner(ch, casting, sp) && onList(sp, function (o) { return !o.known; });
        }).length;
      }
      if (c.type === 'prepared') {
        const rows = (prep.filter(function (p) { return p.cls === c.cls; })[0] || { rows: [] }).rows;
        out.prepared = numeric(c.slots).map(function (L) {
          const filled = rows.filter(function (r) { return r.level === L && r.spell && !r.problem; }).length;
          return { level: L, slots: c.slots[L], filled: filled, open: c.slots[L] - filled, why: why(L) };
        });
      }
      if (c.spellbook || c.familiarBook || c.extracts) {
        /* The starting entries use the ability as it was at 1st level: no level increases, no items. */
        const atStart = (scores[c.ability] || 0) - (ch.abilities.levelUp[c.ability] || 0) - (items[c.ability] || 0);
        const mod = Math.max(0, E.mod(atStart));
        const first = c.extracts ? 2 : 3, each = c.extracts ? 1 : 2;
        const entries = mine.filter(function (sp) { return sp.lv[c.listKey] > 0; });
        const shared = entries.filter(function (sp) {
          return !E.spellOwner(ch, casting, sp) && onList(sp, function (o) { return !!o.known; });
        });
        const have = entries.length - shared.length;
        out.uncounted = shared.length;
        out.book = {
          name: c.extracts ? 'formula book' : (c.familiarBook ? 'familiar' : 'spellbook'),
          free: first + mod + each * (c.casterLevel - 1), have: have
        };
      }
      return out;
    });
  };

  /* ------------------------------------------------------------------ money & weight */
  E.wealthInGp = function (ch) {
    const w = ch.wealth || {};
    return (w.pp || 0) * 10 + (w.gp || 0) + (w.sp || 0) * 0.1 + (w.cp || 0) * 0.01;
  };

  E.totalWeight = function (ch) {
    let t = 0;
    const armor = E.armorDef(ch), shield = E.shieldDef(ch);
    t += armor.w || 0; t += shield.w || 0;
    /* Seized gear is listed so it is remembered; the character does not have it. */
    const held = function (list) { return (list || []).filter(function (x) { return !x.seized; }); };
    held(ch.weapons).forEach(function (w) {
      const def = D.WEAPON_BY_NAME[w.name];
      t += (def ? def.w : (Number(w.w) || 0)) * (w.qty || 1);
    });
    held(ch.items).forEach(function (i) { t += (Number(i.w) || 0) * (Number(i.qty) || 1); });
    held(ch.magic).forEach(function (m) {
      const def = D.MAGIC_ITEMS.find(function (x) { return x.name === m.name; });
      t += def ? (def.w || 0) : (Number(m.w) || 0);
    });
    /* 50 coins weigh 1 lb. */
    const w = ch.wealth || {};
    t += ((w.pp || 0) + (w.gp || 0) + (w.sp || 0) + (w.cp || 0)) / 50;
    return Math.round(t * 100) / 100;
  };

  E.gearValue = function (ch) {
    let v = 0;
    const armor = E.armorDef(ch), shield = E.shieldDef(ch);
    v += armor.c || 0; v += shield.c || 0;
    if (ch.armorEnh) v += D.ENHANCEMENT.armor[ch.armorEnh] || 0;
    if (ch.shieldEnh) v += D.ENHANCEMENT.armor[ch.shieldEnh] || 0;
    if (ch.armorMw && !ch.armorEnh) v += D.ENHANCEMENT.masterworkArmor;
    const held = function (list) { return (list || []).filter(function (x) { return !x.seized; }); };
    held(ch.weapons).forEach(function (w) {
      const def = D.WEAPON_BY_NAME[w.name];
      v += (def ? def.c : 0) * (w.qty || 1);
      if (w.enh) v += D.ENHANCEMENT.weapon[w.enh] || 0;
      else if (w.mw) v += D.ENHANCEMENT.masterworkWeapon;
    });
    held(ch.items).forEach(function (i) { v += (Number(i.c) || 0) * (Number(i.qty) || 1); });
    held(ch.magic).forEach(function (m) {
      const def = D.MAGIC_ITEMS.find(function (x) { return x.name === m.name; });
      v += def ? (def.c || 0) : (Number(m.c) || 0);
    });
    return Math.round(v * 100) / 100;
  };

  /* ------------------------------------------------------------------ validation
     Every finding is a warning. Nothing here prevents a change. */
  E.traitByName = function (name) {
    const n = String(name || '').trim().toLowerCase();
    return (D.TRAITS || []).filter(function (t) { return t.name.toLowerCase() === n; })[0] || null;
  };

  E.validate = function (ch, d) {
    const out = [];
    const warn = function (sev, where, msg) { out.push({ sev: sev, where: where, msg: msg }); };
    const lvl = d.level;

    if (!ch.name) warn('info', 'Identity', 'The character has no name yet.');
    if (!E.nativeLanguage(ch)) warn('warn', 'Languages', 'No homeland or native language chosen yet.');
    const tongues = E.languageBudget(ch);
    if (tongues.left < 0) {
      warn('warn', 'Languages', tongues.used + ' extra languages chosen, ' + tongues.total + ' allowed.');
    }
    if (lvl === 0) { warn('warn', 'Class', 'No class levels taken — every derived number below is for a 0-level character.'); }
    if (lvl > 7) warn('warn', 'Class', 'Character level ' + lvl + ' is past the Riddle of Steel ceiling of 7. The tables here stop at 7.');

    /* NO POINT BUY — AND NO ABILITY-SCORE VALIDATION AT ALL. Retired 2026-09-10 (owner).
       Every character here arrives by import. The Two Snakes pregame scores come across exactly
       as rolled and the ONLY legal change to them is the one +1 at 4th level, checked below.
       There is no budget to be over, so the two warnings that used to sit here — "spends N of 20
       points, X over budget" and "outside the 7-18 point buy range" — were pure noise: measured
       against all 38 live characters on 2026-09-10 they fired for 32 and 3 of them, and the
       imported scores cost a median of 34 points against a budget of 20. The yardstick did not
       apply. Do not reintroduce a score check here without the owner: a high rolled stat is the
       point of the pregame, not a defect. `engine_tests.js --mutate=pointbuy` re-adds one so
       that this absence is pinned by a test rather than merely true today. */

    /* The scores come over from the pregame, and the level-up increase is the only change. The box
       under each score can still overwrite one, so say when it has (owner, 2026-12-23). This flags
       a CHANGE from the import; it does not judge how high a rolled score is. */
    /* importedBase differs from the game's scores where an Arduin change was taken out; a build
       saved before it existed has only pregameStats, and its boxes hold those. */
    const cameOver = (ch.twoSnakes && (ch.twoSnakes.importedBase || ch.twoSnakes.pregameStats)) || {};
    ABIL.forEach(function (k) {
      const was = Number(cameOver[k]);
      if (!(was > 0) || ch.abilities.base[k] === was) return;
      warn('warn', 'Abilities', k.toUpperCase() + ' was ' + was + ' on import, now ' + ch.abilities.base[k]
        + '. Level-up points go on the + and − buttons, not in the box.');
    });

    /* Luck is a 3d6 roll, so anything outside 3 to 18 is a slip of the keyboard. */
    if (ch.luck && !(ch.luck >= 3 && ch.luck <= 18 && ch.luck % 1 === 0)) {
      warn('warn', 'Abilities', 'Luck is rolled on 3d6, so it should be from 3 to 18, not ' + ch.luck + '.');
    }

    /* ability increases */
    const earned = E.abilityIncreasesEarned(ch), used = E.abilityIncreasesSpent(ch);
    if (used > earned) warn('warn', 'Abilities', 'Spent ' + used + ' level-up ability increases but only ' + earned + ' earned (one per 4th level).');
    if (used < earned) warn('info', 'Abilities', earned - used + ' level-up ability increase(s) still unspent.');

    /* Overrides are legal and deliberate, but they must never be invisible: a sheet whose AC is
       a typed number rather than a computed one looks identical on paper. Info severity — this
       is a note, not a fault. */
    E.OVERRIDABLE.forEach(function (o) {
      if (!d.overridden || !d.overridden[o.key]) return;
      warn('info', 'Manual edit', o.label + ' is set by hand to ' + o.get(d) +
        '; the sheet computes ' + d.computed[o.key] + '.');
    });

    const firstCls = E.levelSequence(ch)[0];
    const takenFavored = ((ch.hp && ch.hp.favoredHp) || 0) + (ch.favoredSkillRanks || 0)
      + (ch.favoredAlt || []).filter(function (a) { return a && a.cls === firstCls; }).length;
    if (firstCls && takenFavored > E.classLevel(ch, firstCls)) {
      warn('warn', 'Class', takenFavored + ' favored class bonuses taken for ' + E.classLevel(ch, firstCls) + ' level(s) of '
        + firstCls + '. Only levels in the favored class earn one.');
    }
    const owed = E.favoredOwed(ch);
    if (owed) warn('info', 'Class', 'Favored class bonus: ' + owed + ' ' + E.levelSequence(ch)[0] +
      ' level(s) have none yet. Choose it under Class Choices.');
    const stale = (ch.favoredAlt || []).filter(function (a) { return a && a.cls !== firstCls; });
    if (stale.length) {
      warn('warn', 'Class', stale.length + ' favored class bonus(es) for ' + stale[0].cls + ' no longer count: the favored '
        + 'class is ' + (firstCls || 'not set') + '. Remove them under Class Choices.');
    }
    const wanting = {};
    E.favoredAlts(ch).forEach(function (a) {
      const why = E.favoredPickProblem(ch, a);
      if (why) wanting[why] = (wanting[why] || 0) + 1;
    });
    Object.keys(wanting).forEach(function (why) {
      warn(/^choose/.test(why) ? 'info' : 'warn', 'Class',
        'Favored class bonus' + (wanting[why] > 1 ? ' (' + wanting[why] + ')' : '') + ': ' + why);
    });

    /* class choices */
    const slots = E.choiceSlots(ch), taken = {}, said = {};
    const open = slots.filter(function (s) { return !s.value; }).length;
    if (open && (D.CHOICES)) warn('info', 'Class', open + ' class choice(s) still to make.');
    const resisted = {};
    slots.forEach(function (s) {
      if (!s.detailOptions) return;
      if (!s.detail) warn('info', 'Class', s.label + ' (' + s.cls + ' ' + s.level + '): choose the ' + s.detailLabel + '.');
      else if (s.value === 'Energy Resistance' && resisted[s.detail]) warn('warn', 'Class', 'Energy Resistance is taken twice for '
        + s.detail.toLowerCase() + '; it does not stack.');
      resisted[s.detail] = true;
    });
    E.classSkillGrants(ch).forEach(function (g) {
      if (g.options && !g.picked) warn('info', 'Skills', g.from + ': choose its class skill on the Skills card.');
    });
    slots.forEach(function (s) {
      if (!s.value) return;
      const k = s.cls + '|' + s.list + '|' + s.value;
      taken[k] = (taken[k] || 0) + 1;
      const limit = (REPEATABLE[s.list] || {})[s.value];
      if (limit === undefined) {
        if (taken[k] === 2) warn('warn', 'Class', s.label + ': ' + s.value + ' is chosen twice.');
      } else if (limit && taken[k] === limit + 1) {
        warn('warn', 'Class', s.label + ': ' + s.value + ' can be taken ' + limit + ' times at most.');
      }
      const others = slots.filter(function (o) { return o.key !== s.key; });
      const needs = lacks(s, s.value, others);
      if (needs) warn('warn', 'Class', s.value + ' needs ' + needs + ' first.');
      if (!s.option) warn('warn', 'Class', s.label + ': ' + s.value + ' is not on the list for this character.');
      else if (s.option.lvl && s.level < s.option.lvl) {
        warn('warn', 'Class', s.value + ' needs ' + s.cls + ' level ' + s.option.lvl
          + ', and it is in the level ' + s.level + ' pick.');
      }
      /* both halves of a clash see it, so say it once */
      clashes(ch, s, s.value, others).forEach(function (m) {
        const flipped = /^Only one kind of totem/.test(m) ? 'Only one kind of totem' : m;
        if (!said[flipped]) { said[flipped] = true; warn('warn', 'Class', m); }
      });
    });

    /* archetypes */
    E.activeArchetypes(ch).forEach(function (x, i, all) {
      all.slice(i + 1).forEach(function (y) {
        if (x.cls === y.cls && E.archetypeConflict(x.a, y.a)) {
          warn('warn', 'Class', x.a.name + ' and ' + y.a.name + ' change the same ' + x.cls
            + ' feature, so they cannot both be taken.');
        }
      });
      if (x.a.pick && !E.archetypePick(ch, x.a.name)) {
        warn('info', 'Class', x.a.name + ': choose the ' + x.a.pick.label + ' under Class Features.');
      }
      if (x.a.noCompanion && slots.some(function (s) { return s.cls === x.cls && s.value === 'Animal companion'; })) {
        warn('warn', 'Class', x.a.name + ' cannot take an animal companion as its nature bond.');
      }
    });

    /* skills */
    const budget = d.skillRanks;
    if (budget.spent > budget.total) warn('warn', 'Skills', 'Spent ' + budget.spent + ' skill ranks of ' + budget.total + ' available — ' + (budget.spent - budget.total) + ' over.');
    d.skills.forEach(function (s) {
      if (s.ranks > lvl) warn('warn', 'Skills', E.skillLabel(ch, s.key) + ' has ' + s.ranks + ' ranks; the cap is your character level (' + lvl + ').');
      if (s.trainedOnly && s.ranks === 0 && s.misc > 0 && !s.via) warn('info', 'Skills', s.name + ' is trained-only and has no ranks, so it cannot be used.');
    });

    E.versatileChoices(ch).forEach(function (type) {
      const set = d.skills.some(function (s) { return s.name === 'Perform' && sameText(s.spec, type.name); });
      if (!set) warn('info', 'Skills', 'Versatile performance (' + type.name + '): no Perform skill is set to '
        + type.name + ', so it changes nothing yet.');
    });

    /* feats */
    const featsEarned = E.featsEarned(ch);
    if (ch.feats.length > featsEarned) warn('warn', 'Feats', 'Has ' + ch.feats.length + ' feats but earned ' + featsEarned + '.');
    if (ch.feats.length < featsEarned) warn('info', 'Feats', (featsEarned - ch.feats.length) + ' feat slot(s) unspent.');
    const split = E.featSplit(ch, d);
    if (split.unplaced > split.open && (split.bonusUsed < split.bonus || split.monkUsed < split.monk
        || split.bloodUsed < split.blood)) {
      const only = [];
      if (split.bonus) only.push('the ' + split.bonus + ' Fighter bonus slot(s) take combat feats only');
      if (split.monk) only.push('the ' + split.monk + ' Monk bonus slot(s) take the Monk list only');
      if (split.blood) only.push('the Sorcerer bloodline slot takes that bloodline’s list only');
      warn('warn', 'Feats', split.unplaced + (split.monk || split.blood ? ' feats need an ordinary slot' : ' feats are not combat feats') +
        ', but only ' + split.open + ' slot(s) take them: ' + only.join(', and ') + '.');
    }
    ch.feats.forEach(function (f) {
      const missing = E.featPrereqProblems(ch, d, f);
      missing.forEach(function (m) { warn('warn', 'Feats', f.name + ': ' + m); });
      const idle = E.featChoiceProblem(ch, f);
      if (idle) warn('warn', 'Feats', f.name + ': ' + idle);
    });
    const seen = {};
    ch.feats.forEach(function (f) {
      const key = f.name + '|' + (f.choice || '');
      if ((D.FEAT_BY_NAME[f.name] || {}).stacks) return;
      if (seen[key]) warn('warn', 'Feats', 'Duplicate feat: ' + f.name + (f.choice ? ' (' + f.choice + ')' : '') + '.');
      seen[key] = true;
    });

    /* proficiency & armor */
    d.weapons.forEach(function (w) {
      if (w.gripIgnored) warn('warn', 'Weapons', w.baseName + ': needs two hands, so it is figured as held in both.');
      if (!w.proficient) warn('warn', 'Weapons', w.baseName + ': not proficient — the -4 penalty is already in the attack bonus shown.');
    });
    const armor = E.armorDef(ch), shield = E.shieldDef(ch);
    if (!E.armorProficient(ch, armor)) {
      warn('warn', 'Armor', 'Not proficient with ' + armor.type + ' armor — the armor check penalty also applies to attack rolls.');
    }
    if (!E.shieldProficient(ch, shield)) {
      warn('warn', 'Armor', 'Not proficient with this shield — its armor check penalty also applies to attack rolls.');
    }
    if (shield.name === 'Shield, tower') warn('info', 'Armor', 'Tower shield: -2 on attack rolls, already in the numbers shown.');
    const on = E.activeState(ch), armorType = E.armorDef(ch).type, heavier = armorType === 'medium' || armorType === 'heavy';
    if (d.casting.length && on.rage) warn('info', 'Class', 'No spells can be cast while raging.');
    if (d.casting.length && d.form && !E.hasFeat(ch, 'Natural Spell')) {
      warn('info', 'Class', 'No spells can be cast in wild shape without the Natural Spell feat.');
    }
    if (E.classLevel(ch, 'Druid') && (METAL_ARMOR.indexOf(ch.armor) >= 0 || /steel/i.test(ch.shield || ''))) {
      warn('warn', 'Armor', 'A druid in metal armor or with a metal shield cannot cast druid spells or use wild shape, '
        + 'then and for 24 hours after.');
    }
    if (d.asf > 0) {
      /* A bard casts freely in light armor with a shield; a summoner in light armor without one. */
      const arcane = (ch.levels || []).some(function (l) {
        const c = E.classDef(ch, l.cls);
        if (!c || !c.casting) return false;
        if (c.name === 'Bard') return heavier;
        if (c.name === 'Summoner') return heavier || E.shieldDef(ch).asf > 0;
        return c.casting.arcaneFailure;
      });
      if (arcane) warn('info', 'Armor', 'Arcane spell failure is ' + d.asf + '% in this armor and shield.');
    }

    /* encumbrance */
    if (d.loadLevel !== 'light') {
      warn('info', 'Load', 'Carrying a ' + d.loadLevel + ' load (' + d.carry.current + ' lb. of ' + d.carry.light + ' lb. light limit): max DEX ' + D.LOAD_EFFECTS[d.loadLevel].maxDex + ', ACP ' + D.LOAD_EFFECTS[d.loadLevel].acp + ', speed reduced.');
    }

    if (d.carry.current > d.carry.heavy) {
      warn('warn', 'Load', d.carry.current + ' lb. is over the heavy load limit of ' + d.carry.heavy + ' lb. ' +
        (d.carry.current > d.carry.heavy * 2 ? 'It is too much even to lift off the ground.'
          : 'It cannot be carried, only staggered with: 5 ft. a round and no DEX bonus to AC.') +
        ' The numbers shown are still those for a heavy load.');
    }

    /* alignment vs. class */
    (ch.levels || []).forEach(function (l) {
      const c = D.CLASS_BY_NAME[l.cls];
      if (!c || !ch.alignment) return;
      if (c.name === 'Paladin' && ch.alignment !== 'Lawful Good') warn('warn', 'Alignment', 'Paladin requires Lawful Good; this character is ' + ch.alignment + '.');
      if (c.name === 'Monk' && ch.alignment.indexOf('Lawful') !== 0) warn('warn', 'Alignment', 'Monk requires a lawful alignment; this character is ' + ch.alignment + '.');
      if (c.name === 'Barbarian' && ch.alignment.indexOf('Lawful') === 0) warn('warn', 'Alignment', 'Barbarian must be nonlawful; this character is ' + ch.alignment + '.');
      if (c.name === 'Druid' && ch.alignment.indexOf('Neutral') < 0 && ch.alignment !== 'True Neutral') warn('warn', 'Alignment', 'Druid must be neutral on at least one axis; this character is ' + ch.alignment + '.');
    });

    /* casting ability high enough to cast the levels it has slots for */
    d.casting.forEach(function (c) {
      if (!c.minAbilityOk && c.maxSpellLevel > 0) {
        warn('warn', 'Spells', c.cls + ': ' + c.ability.toUpperCase() + ' must be at least ' + (10 + c.maxSpellLevel) + ' to cast ' + c.maxSpellLevel + '-level spells.');
      }
      if (c.unverified) {
        warn('info', 'Spells', c.cls + ': this class table was entered from recall and is flagged for a book spot-check (APG). Verify slots and spells known before play.');
      }
    });

    E.preparation(ch, d.casting).forEach(function (p) {
      p.rows.forEach(function (r) {
        if (r.problem) warn('warn', 'Spells', p.cls + ', prepared: ' + r.problem);
      });
    });

    E.spellsKnownOver(ch, d.casting).forEach(function (o) {
      warn('warn', 'Spells', o.cls + ': ' + o.have + ' ' + (o.level === 0 ? o.zeroLabel : SPELL_LEVEL_NAME[o.level] + '-level spells')
        + ' known, the class allows ' + o.allowed + '. Bonus spells from a bloodline, mystery, cure or inflict do not count.');
    });

    /* wealth */
    const wbl = D.WEALTH_BY_LEVEL[lvl];
    if (wbl) {
      const total = d.wealthGp + d.gearValueGp;
      if (total > wbl * 1.25) warn('info', 'Wealth', 'Total wealth ' + Math.round(total) + ' gp is above the level ' + lvl + ' guideline of ' + wbl + ' gp.');
    }

    /* XP */
    const xpNeed = D.XP_MEDIUM[lvl];
    if (ch.xp && xpNeed !== undefined && ch.xp < xpNeed) {
      warn('info', 'XP', 'XP ' + ch.xp + ' is below the medium-track threshold of ' + xpNeed + ' for level ' + lvl + '. (The Riddle of Steel advances on milestones, so this is expected.)');
    }

    ((d.companion && d.companion.warnings) || []).forEach(function (w) { warn('warn', 'Companion', w); });
    ((d.eidolon && d.eidolon.warnings) || []).forEach(function (w) { warn('warn', 'Eidolon', w); });

    const picks = E.traitBudget(ch);
    if (picks.left < 0) {
      warn('warn', 'Traits', picks.used + ' traits chosen, ' + picks.total + ' allowed.');
    }

    /* Traits: the book allows one from each list. */
    const byList = {};
    (ch.traits || []).map(E.traitByName).filter(Boolean).forEach(function (t) {
      (byList[t.type] = byList[t.type] || []).push(t.name);
    });
    Object.keys(byList).forEach(function (k) {
      if (byList[k].length > 1) {
        warn('warn', 'Traits', byList[k].join(' and ') + ' are both ' + k.toLowerCase() + ' traits. The book allows one from each list.');
      }
    });

    /* Arduin */
    if (!ch.arduin) warn('info', 'Arduin', 'No Arduin special ability rolled yet.');

    return out;
  };

  /* The Fighter's bonus feats, at 1st and every even level. Only combat feats may fill them. */
  E.fighterFeats = function (ch) {
    const f = E.classLevel(ch, 'Fighter');
    return f >= 1 ? 1 + Math.floor(f / 2) : 0;
  };

  /* Slots that only a combat feat fills: the fighter's, and a rogue's Combat Trick and Weapon
     Training talents. */
  E.talentSlots = function (ch) {
    if (!E.classLevel(ch, 'Rogue')) return 0;
    return E.choiceSlots(ch).filter(function (s) {
      return s.cls === 'Rogue' && (s.value === 'Combat Trick' || s.value === 'Weapon Training');
    }).length;
  };

  /* The Monk's bonus feats: two from the first list at 1st and 2nd, one from either at 6th. */
  E.monkSlots = function (ch) {
    const m = E.classLevel(ch, 'Monk');
    return { first: (m >= 1 ? 1 : 0) + (m >= 2 ? 1 : 0), wide: m >= 6 ? 1 : 0 };
  };

  /* Which of the taken feats (by position) sit in those slots. A feat there needs no
     prerequisites, so the ones that lack them are seated first. */
  E.monkBonusFeats = function (ch, d) {
    const slots = E.monkSlots(ch), out = {};
    if (!slots.first) return out;
    const def = E.classDef(ch, 'Monk').monk;
    const found = [];
    (ch.feats || []).forEach(function (f, i) {
      if (E.grantedBy(ch, f.name)) return;
      const early = def.bonusFeats.indexOf(f.name) >= 0;
      if (!early && !(slots.wide && def.bonusFeats6.indexOf(f.name) >= 0)) return;
      found.push({ i: i, early: early, unmet: E.rawPrereqProblems(ch, d, f).length > 0 });
    });
    found.sort(function (a, b) { return (b.unmet - a.unmet) || (a.early - b.early) || (a.i - b.i); });
    let first = slots.first, wide = slots.wide;
    found.forEach(function (x) {
      if (x.early && first > 0) { first--; out[x.i] = true; }
      else if (wide > 0) { wide--; out[x.i] = true; }
    });
    return out;
  };

  E.featSplit = function (ch, d) {
    const slots = E.monkSlots(ch), monk = slots.first + slots.wide;
    const blood = E.bloodlineSlots(ch);
    const bonus = E.fighterFeats(ch) + E.talentSlots(ch), open = E.featsEarned(ch) - bonus - monk - blood;
    const combat = (ch.feats || []).filter(function (f) { return (D.FEAT_BY_NAME[f.name] || {}).type === 'combat'; }).length;
    const other = (ch.feats || []).length - combat;
    const monkSeated = monk ? E.monkBonusFeats(ch, d || E.derive(ch)) : {};
    const monkUsed = Object.keys(monkSeated).length;
    const bloodAt = blood ? E.bloodlineFeatAt(ch, monkSeated) : -1;
    const bloodUsed = bloodAt >= 0 ? 1 : 0;
    const bloodCombat = bloodUsed && (D.FEAT_BY_NAME[ch.feats[bloodAt].name] || {}).type === 'combat' ? 1 : 0;
    const bonusUsed = Math.min(bonus, combat - monkUsed - bloodCombat);
    return { bonus: bonus, monk: monk, open: open, combat: combat, other: other, bonusUsed: bonusUsed,
      monkUsed: monkUsed, blood: blood, bloodUsed: bloodUsed, bloodAt: bloodAt,
      unplaced: (ch.feats || []).length - monkUsed - bonusUsed - bloodUsed };
  };

  /* One feat at 1st level and every odd level, +1 human bonus, + fighter bonus feats. */
  E.featsEarned = function (ch) {
    const lvl = E.totalLevel(ch);
    if (lvl === 0) return 0;
    let n = 1 + Math.floor((lvl - 1) / 2);
    if (ch.race === 'Human') n += 1;
    n += E.fighterFeats(ch) + E.talentSlots(ch);
    if (classHas(ch, 'Cavalier', /^Tactician$/)) n += 1;   /* the 1st-level teamwork feat */
    /* a necromancer's Command Undead or Turn Undead */
    if (E.schoolHasPower(ch, 'Power over Undead')) n += 1;
    const m = E.classLevel(ch, 'Monk');
    if (m >= 1) n += 1 + (m >= 2 ? 1 : 0) + (m >= 6 ? 1 : 0);
    const r = E.classLevel(ch, 'Ranger');
    if (r >= 2) n += 1 + (r >= 6 ? 1 : 0);             /* combat style feats */
    const w = E.classLevel(ch, 'Wizard');
    if (w >= 1) n += 1 + (w >= 5 ? 1 : 0);             /* Scribe Scroll + 5th */
    const s = E.classLevel(ch, 'Sorcerer');
    if (s >= 7) n += 1;                                /* bloodline feat: 7th, then every six */
    const cav = E.classLevel(ch, 'Cavalier');
    if (cav >= 6) n += 1;
    const inq = E.classLevel(ch, 'Inquisitor');
    if (inq >= 3) n += 1 + (inq >= 6 ? 1 : 0);         /* teamwork feats */
    E.activeArchetypes(ch).forEach(function (x) {
      const reached = function (lv) { return lv <= x.L; };
      n += (x.a.featSlots || []).filter(reached).length - (x.a.featsLost || []).filter(reached).length;
    });
    return n;
  };

  /* What is missing for a feat, taken or being considered. A Monk bonus feat, a Ranger combat
     style feat and a feat a class ability hands over without prerequisites are missing nothing. */
  E.featPrereqProblems = function (ch, d, f) {
    const problems = E.rawPrereqProblems(ch, d, f);
    if (!problems.length || E.grantedBy(ch, f.name)) return problems;
    let i = (ch.feats || []).indexOf(f), from = ch;
    if (i < 0) {                                        /* would it get a slot if taken now? */
      i = (ch.feats || []).length;
      from = Object.assign({}, ch, { feats: (ch.feats || []).concat([f]) });
    }
    if (E.monkSlots(ch).first && E.monkBonusFeats(from, d)[i]) return [];
    if (E.styleBonusFeats(from, d)[i]) return [];
    const first = (from.feats || []).map(function (x) { return x.name; }).indexOf(f.name);
    return first === i && abilityGrants(ch, f.name) ? [] : problems;
  };

  /* CRB and APG combat styles: the feats open at 2nd level, then those added at 6th. */
  const STYLE_FEATS = {
    'Archery': [['Far Shot', 'Point-Blank Shot', 'Precise Shot', 'Rapid Shot'], ['Improved Precise Shot', 'Manyshot']],
    'Two-Weapon': [['Double Slice', 'Improved Shield Bash', 'Quick Draw', 'Two-Weapon Fighting'],
      ['Improved Two-Weapon Fighting', 'Two-Weapon Defense']],
    'Crossbow': [['Deadly Aim', 'Focused Shot', 'Precise Shot', 'Rapid Reload'], ['Crossbow Mastery', 'Improved Precise Shot']],
    'Mounted Combat': [['Mounted Combat', 'Mounted Archery', 'Ride-By Attack', 'Trick Riding'], ['Mounted Shield', 'Spirited Charge']],
    'Natural Weapon': [['Aspect of the Beast', 'Improved Natural Weapon', 'Rending Claws', 'Weapon Focus'],
      ['Eldritch Fangs', 'Vital Strike']],
    'Two-Handed Weapon': [['Cleave', 'Power Attack', 'Pushing Assault', 'Shield of Swings'], ['Furious Focus', 'Great Cleave']],
    'Weapon and Shield': [['Improved Shield Bash', 'Shield Focus', 'Shield Slam', 'Two-Weapon Fighting'],
      ['Saving Shield', 'Shield Master']]
  };
  E.STYLE_FEATS = STYLE_FEATS;

  /* Which taken feats (by position) sit in the Ranger's style slots, as monkBonusFeats does. */
  E.styleBonusFeats = function (ch, d) {
    const r = E.classLevel(ch, 'Ranger'), out = {};
    const style = STYLE_FEATS[(ch.choices || {})['Ranger|combatStyle|2|0']];
    if (r < 2 || !style) return out;
    const def = E.classDef(ch, 'Ranger');
    if (!(def.features || []).some(function (x) { return /^Combat Style/.test(x.name); })) return out;
    const found = [];
    (ch.feats || []).forEach(function (f, i) {
      if (E.grantedBy(ch, f.name)) return;
      const early = style[0].indexOf(f.name) >= 0;
      if (!early && !(r >= 6 && style[1].indexOf(f.name) >= 0)) return;
      found.push({ i: i, early: early, unmet: E.rawPrereqProblems(ch, d, f).length > 0 });
    });
    found.sort(function (a, b) { return (b.unmet - a.unmet) || (a.early - b.early) || (a.i - b.i); });
    let first = 1, wide = r >= 6 ? 1 : 0;
    found.forEach(function (x) {
      if (x.early && first > 0) { first--; out[x.i] = true; }
      else if (wide > 0) { wide--; out[x.i] = true; }
    });
    return out;
  };

  /* Revelations, an order and two monk archetypes whose text gives a feat and waives its
     prerequisites. The player still adds the feat; this only stops it being refused. */
  const abilityGrants = function (ch, name) {
    const oracle = E.classLevel(ch, 'Oracle'), monk = E.classLevel(ch, 'Monk');
    const picked = E.choiceSlots(ch).map(function (s) { return s.value; });
    const has = function (v) { return picked.indexOf(v) >= 0; };
    if (has('Weapon Mastery') && name === 'Weapon Focus') return true;
    if (has('Resiliency') && oracle >= 7 && name === 'Diehard') return true;
    if (has('Cinder Dance') && oracle >= 5 && name === 'Nimble Moves') return true;
    if (has('Stone Stability') && oracle >= 5 && name === 'Improved Trip') return true;
    if (has('Fluid Nature') && oracle >= 5 && name === 'Dodge') return true;
    if (has('Maneuver Mastery') && oracle >= 7
        && /^Improved (Bull Rush|Dirty Trick|Disarm|Drag|Grapple|Overrun|Reposition|Steal|Sunder|Trip)$/.test(name)) return true;
    if (has('Cockatrice') && E.classLevel(ch, 'Cavalier') >= 2 && name === 'Dazzling Display') return true;
    if (monk && E.archetypesOf(ch, 'Monk').some(function (a) { return /^(Weapon Adept|Zen Archer)$/.test(a.name); })) {
      if (monk >= 2 && name === 'Weapon Focus') return true;
      if (monk >= 6 && name === 'Weapon Specialization') return true;
    }
    return false;
  };

  E.rawPrereqProblems = function (ch, d, f) {
    const def = D.FEAT_BY_NAME[f.name];
    const out = [];
    if (!def) return out;
    const from = E.grantedBy(ch, f.name);
    if (from) return ['is already a free ' + from + ' feat, so it needs no slot.'];
    return unmetPre(ch, d, featPre(ch, def));
  };

  const featPre = function (ch, def) {
    /* The Arduin ability "Awesome Future": at STR 20, with its two feats, nothing else is asked. */
    if (def.name === 'Awesome Blow' && ch.arduin && /awesome blow/i.test(ch.arduin.text || '')) {
      return { ab: { str: 20 }, feats: (def.pre || {}).feats };
    }
    if (OWN_TEXT[def.name]) return Object.assign({}, def.pre, { text: OWN_TEXT[def.name] });
    return def.pre || {};
  };

  const unmetPre = function (ch, d, pre) {
    const out = [];
    const scores = d.baseAbilities || d.abilities;    /* never the raged or mutated score */
    if (pre.ab) {
      Object.keys(pre.ab).forEach(function (k) {
        if ((scores[k] || 0) < pre.ab[k]) out.push('needs ' + k.toUpperCase() + ' ' + pre.ab[k] + ' (has ' + (scores[k] || 0) + ').');
      });
    }
    if (pre.bab !== undefined && d.babBase < pre.bab) out.push('needs base attack bonus +' + pre.bab + ' (has +' + d.babBase + ').');
    if (pre.lvl !== undefined && d.level < pre.lvl) out.push('needs character level ' + pre.lvl + ' (is ' + d.level + ').');
    if (pre.feats) {
      pre.feats.forEach(function (r) {
        if (!E.hasFeat(ch, r) && !E.classProficiency(ch, r)) out.push('needs the ' + r + ' feat.');
      });
    }
    if (pre.skills) {
      Object.keys(pre.skills).forEach(function (k) {
        const s = d.skills.find(function (x) { return x.name === k; });
        const ranks = s ? s.ranks : 0;
        if (ranks < pre.skills[k]) out.push('needs ' + pre.skills[k] + ' rank(s) in ' + k + ' (has ' + ranks + ').');
      });
    }
    if (pre.cl !== undefined) {
      const maxCl = d.casting.reduce(function (a, c) { return Math.max(a, c.casterLevel); }, 0);
      if (maxCl < pre.cl) out.push('needs caster level ' + pre.cl + ' (highest is ' + maxCl + ').');
    }
    if (pre.cls && E.classLevel(ch, pre.cls) === 0) out.push('is a ' + pre.cls + ' feat and there are no ' + pre.cls + ' levels here.');
    if (pre.text) {
      const check = TEXT_PREREQS[pre.text] || proseCheck(pre.text);
      const answer = check ? check(ch, d) : undefined;
      if (answer === undefined) out.push('check by hand — ' + pre.text);
      else if (answer) out.push(answer);
    }
    return out;
  };

  /* Prerequisites written as prose that the sheet can settle for itself. Each returns '' when
     met, what is missing when not, and undefined when the player still has to judge. */
  const hasFeature = function (ch, pattern) {
    return (ch.levels || []).some(function (l) {
      const c = E.classDef(ch, l.cls);
      return !!c && (c.features || []).some(function (f) { return pattern.test(f.name) && f.lvl <= l.n; });
    });
  };

  /* Barbarian 2 and Rogue 4. */
  E.uncannyDodge = function (ch) { return hasFeature(ch, /^Uncanny Dodge$/); };
  E.flatCmd = function (d) { return d.cmd - (d.uncanny ? 0 : Math.max(0, d.mods.dex)); };

  /* Prose with a rule inside it: a race, a class level, a school of Spell Focus. */
  const proseCheck = function (text) {
    /* Only humans are played, so a prerequisite naming another people, or their traits or size,
       is never met. */
    if (/\b(dwarf|elf|orc|gnome|halfling)\b|keen senses|Small size/i.test(text) && !/human/i.test(text)) {
      return function () { return 'is not open to humans (' + text.replace(/\.$/, '') + ').'; };
    }
    const school = /^Spell Focus \((\w+)\)\.?$/.exec(text);
    if (school) {
      return function (ch) {
        /* With no Spell Focus at all, a feat prerequisite beside this one may already say so. */
        const has = (ch.feats || []).some(function (f) {
          return f.name === 'Spell Focus' && String(f.choice || '').trim().toLowerCase() === school[1];
        });
        return has ? '' : 'needs Spell Focus (' + school[1] + ').';
      };
    }
    const m = /(fighter|monk|wizard) level (\d+)|(\d+)(?:st|nd|rd|th)-level (fighter)/i.exec(text);
    if (!m) return null;
    const word = m[1] || m[4], cls = word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    const need = Number(m[2] || m[3]);
    const only = text.replace(m[0], '').replace(/^(st|nd|rd|th)?\.?$/, '') === '';
    return function (ch) {
      const has = E.classLevel(ch, cls);
      if (has < need) return 'needs ' + cls + ' level ' + need + ' (is ' + has + ').';
      return only ? '' : undefined;                     /* the rest is for the player to judge */
    };
  };

  const feature = function (name, pattern) {
    return function (ch) { return hasFeature(ch, pattern) ? '' : 'needs the ' + name + ' class feature.'; };
  };
  /* Without the feature it is plainly unmet; with it, which kind is for the player to judge. */
  const atLeast = function (name, pattern) {
    return function (ch) { return hasFeature(ch, pattern) ? undefined : 'needs the ' + name + ' class feature.'; };
  };
  const arcane = function (ch, d) {
    return d.casting.some(function (c) { return c.type === 'arcane' && !c.extracts; }) ? '' : 'needs to cast arcane spells.';
  };
  const spellLevel = function (L) {
    return function (ch, d) {
      return d.casting.some(function (c) { return !c.extracts && c.maxSpellLevel >= L; }) ? ''
        : 'needs to cast level ' + L + ' spells.';
    };
  };
  const fortSave = function (n) {
    return function (ch, d) {
      return d.saves.fort.base >= n ? '' : 'needs a base Fortitude save of +' + n + ' (has +' + d.saves.fort.base + ').';
    };
  };
  const CHANNEL = /^Channel .*Energy/, BARD = /^Bardic Performance/;

  const rage = function (ch) { return hasFeature(ch, /^Rage$/) ? '' : 'needs the rage class feature.'; };

  /* The data says only "see Special" for these, which the sheet cannot read. */
  const OWN_TEXT = {
    'Expanded Arcana': 'A limited list of spells known.',
    'Pass For Human': 'A half-orc, half-elf or other people who can pass.'
  };
  /* '' has a familiar, 'no' has none, undefined the sheet cannot tell. */
  const familiar = function (ch) {
    if (hasFeature(ch, /^Familiar$/)) return '';
    const slots = E.choiceSlots(ch);
    if (slots.some(function (s) { return /familiar/i.test(s.value); })) return '';
    const open = slots.some(function (s) {
      return s.list === 'arcaneBond' && !s.value;
    });
    const blight = E.archetypesOf(ch, 'Druid').some(function (a) { return a.name === 'Blight Druid'; });
    return open || (blight && E.classLevel(ch, 'Druid')) ? undefined : 'no';
  };
  const CREATION = ['Brew Potion', 'Craft Magic Arms and Armor', 'Craft Rod', 'Craft Staff', 'Craft Wand',
    'Craft Wondrous Item', 'Forge Ring', 'Scribe Scroll'];

  const TEXT_PREREQS = {
    'Human': function () { return ''; },
    'A half-orc, half-elf or other people who can pass.': function () { return 'is not open to humans.'; },
    'Darkvision 60 feet': function (ch) {
      const a = ch.arduin;                            /* only an Arduin ability could give it */
      return a && /darkvision/i.test((a.title || '') + ' ' + (a.text || '')) ? undefined : 'needs darkvision 60 ft.';
    },
    'Familiar class feature.': function (ch) {
      const f = familiar(ch);
      return f === 'no' ? 'needs a familiar.' : f;
    },
    'Familiar class feature, appropriate alignment and caster level.': function (ch) {
      return familiar(ch) === 'no' ? 'needs a familiar.' : undefined;
    },
    'Arcana class feature (magus/summoner).': function (ch) {
      return E.classLevel(ch, 'Summoner') ? undefined : 'needs the arcana class feature.';
    },
    '1 rank in any Craft skill, any item creation feat': function (ch, d) {
      const craft = d.skills.some(function (s) { return s.name === 'Craft' && s.ranks > 0; });
      if (!craft) return 'needs 1 rank in Craft.';
      return CREATION.some(function (n) { return E.hasFeat(ch, n); }) ? '' : 'needs an item creation feat.';
    },
    'A limited list of spells known.': function (ch, d) {
      return d.casting.some(function (c) { return c.known && !c.extracts; }) ? ''
        : 'needs a class with a limited list of spells known (bard, sorcerer and the like).';
    },
    'Drunken ki class feature.': function (ch) {
      return hasFeature(ch, /^Drunken Ki$/) ? '' : 'needs the drunken ki class feature.';
    },
    'Large size or larger.': function () { return 'needs Large size or larger.'; },
    'Rage class feature.': rage,
    'rage class feature': rage,
    'Rage power class feature.': function (ch) {
      return hasFeature(ch, /^Rage Power$/) ? '' : 'needs the rage power class feature.';
    },
    'Bomb class feature.': function (ch) {
      return hasFeature(ch, /^Bomb$/) ? '' : 'needs the bomb class feature.';
    },
    'Discovery class feature.': function (ch) {
      return hasFeature(ch, /^Discovery$/) ? '' : 'needs the discovery class feature.';
    },
    /* The rank count is checked from pre.skills, and the sheet has one Craft row. */
    'Craft (alchemy) 5 ranks.': function () { return ''; },
    'Ability to cast spells.': function (ch, d) {
      const casts = d.casting.some(function (c) {
        return !c.extracts && (c.cantripsAtWill || Object.keys(c.slots).some(function (L) { return c.slots[L] > 0; }));
      });
      if (casts) return '';
      /* Extracts are not spells, but that is the DM's call, not this table's. */
      return d.casting.some(function (c) { return c.extracts; }) ? undefined : 'needs the ability to cast spells.';
    },
    'Ki pool class feature.': function (ch) {
      return hasFeature(ch, /^Ki Pool$/) ? '' : 'needs the ki pool class feature.';
    },
    'Wild shape class feature.': function (ch) {
      return hasFeature(ch, /^Wild Shape/) ? '' : 'needs the wild shape class feature.';
    },
    'Spell Focus (conjuration).': function (ch) {
      /* With no Spell Focus at all, the feat prerequisite beside this one already says so. */
      if (!E.hasFeat(ch, 'Spell Focus')) return '';
      const has = (ch.feats || []).some(function (f) {
        return f.name === 'Spell Focus' && String(f.choice || '').trim().toLowerCase() === 'conjuration';
      });
      return has ? '' : 'needs Spell Focus (conjuration).';
    },
    'Channel energy class feature.': feature('channel energy', CHANNEL),
    'Ability to channel energy': feature('channel energy', CHANNEL),
    'Channel negative energy class feature.': atLeast('channel energy', CHANNEL),
    'Channel positive energy class feature.': atLeast('channel energy', CHANNEL),
    'Bardic performance class feature.': feature('bardic performance', BARD),
    'Bardic performance class feature': feature('bardic performance', BARD),
    'Eidolon class feature': feature('eidolon', /^Eidolon$/),
    'Eidolon class feature.': feature('eidolon', /^Eidolon$/),
    'Hex class feature.': feature('hex', /^Hex$/),
    'Mercy class feature.': feature('mercy', /^Mercy$/),
    'Lay on hands class feature.': feature('lay on hands', /^Lay on Hands/),
    'Revelation class feature.': feature('revelation', /^Revelation$/),
    'Rogue talent class feature.': feature('rogue talent', /^Rogue Talent/),
    'Tactician class feature': feature('tactician', /^Tactician/),
    'Armor training class feature.': feature('armor training', /^Armor Training/),
    'Favored enemy class feature.': feature('favored enemy', /^Favored Enemy/),
    'Wild empathy class feature': feature('wild empathy', /^Wild Empathy/),
    'wild shape class feature, see Special': atLeast('wild shape', /^Wild Shape/),
    'Sneak attack +5d6.': function (ch) {                    /* a rogue's fifth die is at 9th */
      return E.classLevel(ch, 'Rogue') >= 9 ? '' : 'needs sneak attack +5d6.';
    },
    'Arcane spellcaster': arcane,
    'Ability to cast arcane spells.': arcane,
    'Ability to cast 4th-level spells': spellLevel(4),
    'ability to cast 9th-level spells': spellLevel(9),
    'base Fortitude save +4': fortSave(4),
    'base Fortitude save +8': fortSave(8),
    'Ride rank 14': function (ch, d) {
      const s = d.skills.find(function (x) { return x.name === 'Ride'; });
      return s && s.ranks >= 14 ? '' : 'needs 14 rank(s) in Ride (has ' + (s ? s.ranks : 0) + ').';
    }
  };

  /* The feats a feat rests on, each with its own, and what else every step asks. `state` is
     'met', 'unmet' or 'hand' (the player judges). */
  E.featTree = function (ch, d, name, above) {
    const def = D.FEAT_BY_NAME[name];
    const node = { name: name, have: E.hasFeat(ch, name) || E.classProficiency(ch, name), lines: [], feats: [] };
    if (!def) return node;
    const pre = featPre(ch, def);
    const line = function (label, part) {
      const p = unmetPre(ch, d, part)[0];
      const hand = !!p && p.indexOf('check by hand') === 0;
      node.lines.push({ text: label, state: !p ? 'met' : hand ? 'hand' : 'unmet' });
    };
    const one = function (k, v) { const o = {}; o[k] = v; return o; };
    Object.keys(pre.ab || {}).forEach(function (k) { line(k.toUpperCase() + ' ' + pre.ab[k], { ab: one(k, pre.ab[k]) }); });
    if (pre.bab !== undefined) line('base attack bonus +' + pre.bab, { bab: pre.bab });
    if (pre.lvl !== undefined) line('character level ' + pre.lvl, { lvl: pre.lvl });
    if (pre.cl !== undefined) line('caster level ' + pre.cl, { cl: pre.cl });
    Object.keys(pre.skills || {}).forEach(function (k) {
      line(pre.skills[k] + ' rank(s) in ' + k, { skills: one(k, pre.skills[k]) });
    });
    if (pre.cls) line(pre.cls + ' levels', { cls: pre.cls });
    if (pre.text) line(pre.text.replace(/\.$/, ''), { text: pre.text });
    const path = (above || []).concat([name]);
    node.feats = (pre.feats || []).filter(function (r) { return path.indexOf(r) < 0; })
      .map(function (r) { return E.featTree(ch, d, r, path); });
    return node;
  };
})();
