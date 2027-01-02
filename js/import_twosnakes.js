/* Pathfinder 1E Character Builder — Two Snakes import.

   RIDDLE_OF_STEEL.md §2 (RESOLVED): each player takes ONE captured character out of the
   pregame and "rebuilds to PF1E-legal, keeping identity and named gear", then levels to 3rd
   and applies +2 STR / +2 CON.

   ABILITY SCORES ARE IMPORTED (owner, 2026-09-09). They come straight across as the base
   scores. Note what this means and why it is fine: those sheets were characterization, not
   stat blocks, so a typical line like 18/12/14/16/17/12 is far outside any point buy. The
   builder does not hide that — the rules check reports exactly how far over budget it is, and
   the player trims from a real starting point instead of a row of tens. Warn, never block.

   The pregame `luck` fills the builder's Luck box.

   Every derived Vital Statistic — AC, saves, initiative, CMB/CMD, BAB — recomputes from the
   imported scores, which is why they now come out close to the pregame sheet instead of being
   copied. Copying them would be wrong: they are outputs, and the first armour or class change
   would contradict them. The pregame's own numbers stay visible on the Notes tab to compare.

   What IS carried across: name, gender, alignment, homeland, deity, class as a starting
   suggestion, named gear, coin, the rolled Arduin, and the pregame's skills and spells as
   free-text hints. */
(function () {
  const PF = (window.PF = window.PF || {});
  const I = (PF.IMPORT = {});
  const D = PF.DATA;

  /* ------------------------------------------------------------------ MAGIC ITEMS

     The owner, looking at an imported sheet: "there were items within the narratives that were
     clearly of a magical nature. But all of these items have been lumped in with the equipment."

     THIS IS A LOOKUP, NOT A GUESS. The first attempt was a predicate over names and ledger text;
     measured against the 922 real inventory rows it matched `ward` inside "rewards", convicted a
     standard-issue thief's cloak for prose about swallowing light, and was blind to a "jade
     cylinder" that carried no description at all. The owner: "pattern matching against things
     like 'charm' or 'magic' isn't going to cut it." He was right, and the measurement agreed.

     So the judgment was made once, offline, by a model reading the narrative each object
     actually appeared in, and frozen into `js/data/magic_import.js`. Here we only look it up.
     An item absent from that table is ordinary gear — nothing is inferred from its name. */
  function magicKey(charName, itemName) {
    return String(charName || '').toLowerCase().replace(/\s+/g, ' ').trim() + '||' +
           String(itemName || '').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  I.magicVerdict = function (charName, itemName) {
    const table = (D && D.IMPORT_MAGIC) || {};
    return table[magicKey(charName, itemName)] || null;
  };

  /* The Effect column. No game bonus is invented — nobody has cast detect magic on these — so it
     states what the story established and hands the ruling to the DM. */
  I.magicNote = function (verdict) {
    const parts = [];
    if (verdict.v === 'uncertain') {
      parts.push('UNCONFIRMED — of unnatural make or provenance, but never shown working. DM to rule.');
    }
    if (verdict.effect) parts.push(verdict.effect);
    if (verdict.drawback && !/^none\b/i.test(verdict.drawback)) parts.push('Drawback: ' + verdict.drawback);
    parts.push('Taken when captured — recover, replace or have the DM restore it.');
    return parts.join(' ');
  };

  /* Two Snakes offers twelve paths; all twelve exist in this builder. */
  const CLASS_MAP = {
    Barbarian: 'Barbarian', Rogue: 'Rogue', Fighter: 'Fighter', Ranger: 'Ranger',
    Sorcerer: 'Sorcerer', Wizard: 'Wizard', Cleric: 'Cleric', Bard: 'Bard',
    Monk: 'Monk', Paladin: 'Paladin', Druid: 'Druid', Alchemist: 'Alchemist'
  };

  /* The pregame recorded skills as loose prose. Map what maps; carry the rest as a note. */
  const SKILL_ALIAS = {
    'knowledge (nature)': 'Knowledge (nature)', 'knowledge (religion)': 'Knowledge (religion)',
    'knowledge (arcana)': 'Knowledge (arcana)', 'knowledge (local)': 'Knowledge (local)',
    'knowledge (history)': 'Knowledge (history)', 'knowledge (geography)': 'Knowledge (geography)',
    'knowledge (dungeoneering)': 'Knowledge (dungeoneering)', 'knowledge (planes)': 'Knowledge (planes)',
    'knowledge (nobility)': 'Knowledge (nobility)', 'knowledge (engineering)': 'Knowledge (engineering)',
    perception: 'Perception', stealth: 'Stealth', survival: 'Survival', heal: 'Heal',
    intimidate: 'Intimidate', ride: 'Ride', climb: 'Climb', swim: 'Swim', bluff: 'Bluff',
    diplomacy: 'Diplomacy', acrobatics: 'Acrobatics', appraise: 'Appraise', disguise: 'Disguise',
    'escape artist': 'Escape Artist', fly: 'Fly', 'handle animal': 'Handle Animal',
    linguistics: 'Linguistics', perform: 'Perform', profession: 'Profession',
    'sense motive': 'Sense Motive', 'sleight of hand': 'Sleight of Hand', spellcraft: 'Spellcraft',
    'use magic device': 'Use Magic Device', 'disable device': 'Disable Device', craft: 'Craft',
    /* pregame vocabulary that is not a PF1E skill */
    track: 'Survival', tracking: 'Survival', lockpicking: 'Disable Device',
    'pick locks': 'Disable Device', sneak: 'Stealth', hide: 'Stealth', listen: 'Perception',
    spot: 'Perception', search: 'Perception', haggle: 'Appraise', barter: 'Appraise'
  };

  /* Accept: a /data/get payload, a whole two_snakes_data.json, a single ts_char record, or a
     bare charData.

     BOTH key spaces matter. `ts_char:<player>` is only the character a player currently has in
     their slot; every character they finished is archived under `ts_hist:<player>:<name>` with
     the same {charData, storyLog, status} shape. RIDDLE_OF_STEEL §2 has each player pick one of
     their CAPTURED characters, and a captured run is usually already in ts_hist — reading only
     ts_char would hide most of what a player is entitled to choose from. */
  I.extractRoster = function (blob, opts) {
    const out = [];
    if (!blob || typeof blob !== 'object') return out;

    if (blob.charData) { out.push(normalizeRecord(blob)); return out; }
    if (blob.name && blob.stats) { out.push(normalizeRecord({ charData: blob })); return out; }

    Object.keys(blob).forEach(function (k) {
      const isChar = k.indexOf('ts_char:') === 0;
      const isHist = k.indexOf('ts_hist:') === 0;
      if (!isChar && !isHist) return;
      let v = blob[k];
      if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return; } }
      if (!v || !v.charData) return;
      const rec = normalizeRecord(v);
      const parts = k.split(':');
      rec.key = k;
      rec.player = parts[1] || '';
      rec.archived = isHist;
      rec.slot = isChar ? 'current' : 'archived';
      out.push(rec);
    });

    /* A player's current slot first, then archived, newest-looking first within each. */
    out.sort(function (a, b) {
      if (a.archived !== b.archived) return a.archived ? 1 : -1;
      return (b.encounterCount || 0) - (a.encounterCount || 0);
    });

    /* ONLY CAPTURED CHARACTERS CAN BE IMPORTED (owner, 2026-12-23): not one still being played,
       not one who died. Filtered BEFORE deduplicating: a later run reusing the name sits in the
       current slot, sorts first, and would otherwise hide the captured one. */
    const listed = opts && opts.capturedOnly
      ? out.filter(function (r) { return r.status === 'captured'; }) : out;

    /* Deduplicate. A captured character sits in BOTH key spaces at once: it stays in the
       player's ts_char slot until they start a new one, and it is also archived to ts_hist.
       Listing it twice makes a player think there are two Miscys. The current slot is sorted
       first, so keeping the first occurrence per player+name keeps the live record and drops
       the archived copy of the same run. */
    const seen = {};
    return listed.filter(function (r) {
      const key = (r.player || '') + '\u0000' + (r.name || '').toLowerCase();
      if (seen[key]) return false;
      seen[key] = true;
      return true;
    });
  };

  /* Pull the signed-in player's own characters straight from the running game.

     This is what makes the import "Two Snakes characters only": there is no paste box any
     more, and the list is whatever /data/get returns for the caller's session. The game's
     own canRead() does the filtering — a player sees their own ts_char/ts_hist records, the
     DM sees everyone's, and it refuses ts_apikey and every ts_user: PIN record outright.
     Nothing here can widen that. */
  I.fetchLive = function (opts) {
    return fetch('/data/get', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
      .then(function (res) {
        if (res.status === 401) {
          const e = new Error('You are not signed in to Two Snakes.');
          e.code = 'AUTH'; throw e;
        }
        if (!res.ok) throw new Error('The game server answered ' + res.status + '.');
        return res.json();
      })
      .then(function (blob) { return I.extractRoster(blob, opts); });
  };

  /* The Arduin charts, read from the game on the same sign-in as the import above. */
  I.fetchArduinCharts = function () {
    return fetch('/api/arduin_charts', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
      .then(function (res) {
        if (res.status === 401) {
          const e = new Error('You are not signed in to Two Snakes.');
          e.code = 'AUTH'; throw e;
        }
        if (!res.ok) throw new Error('The game server answered ' + res.status + '.');
        return res.json();
      })
      .then(function (j) {
        if (!j || !j.charts || !Object.keys(j.charts).length) throw new Error('The game sent no charts.');
        return j.charts;
      });
  };

  function normalizeRecord(rec) {
    const cd = rec.charData || {};
    return {
      key: '', name: cd.name || '(unnamed)', cls: cd.cls || '', land: cd.land || '',
      status: rec.status || '', encounterCount: rec.encounterCount || 0,
      charData: cd
    };
  }

  /* Build a fresh PF1E character from one pregame record. */
  I.toCharacter = function (rec) {
    const cd = rec.charData || rec;
    const ch = PF.ENGINE.blankCharacter();

    ch.name = cd.name || '';
    ch.gender = cd.gender || '';
    ch.homeland = cd.land || '';
    ch.deity = cd.god || '';
    ch.race = 'Human';

    if (cd.alignment && D.ALIGNMENTS.indexOf(cd.alignment) >= 0) ch.alignment = cd.alignment;

    /* Ability scores. `chr` is the pregame's name for Charisma; `luck` is the pregame's own 3d6 roll. */
    const st = cd.stats || {};
    const pick = function (v, dflt) {
      const n = Number(v);
      return isFinite(n) && n > 0 ? n : dflt;
    };
    ch.abilities.base = {
      str: pick(st.str, 10), dex: pick(st.dex, 10), con: pick(st.con, 10),
      int: pick(st.int, 10), wis: pick(st.wis, 10), cha: pick(st.chr !== undefined ? st.chr : st.cha, 10)
    };

    ch.luck = pick(st.luck, null);

    /* Class is a suggestion, not a copy: §2 lets them multiclass freely. Seed 1 level so the
       sheet is not empty, and let the player rebuild from there. */
    const mapped = CLASS_MAP[cd.cls];
    if (mapped) ch.levels = [{ cls: mapped, n: 1 }];

    /* Arduin carries across whole, mods and all. */
    if (cd.sheet && cd.sheet.arduin && cd.sheet.arduin.title) {
      ch.arduin = {
        title: cd.sheet.arduin.title,
        text: untitled(cd.sheet.arduin.text || '', cd.sheet.arduin.title),
        roll: cd.sheet.arduin.roll || null,
        chartKey: cd.sheet.arduin.chartKey || '',
        mods: cd.sheet.arduin.mods || {}
      };
      /* The game has ALREADY added these into the stored scores (applyArduinMods), and the engine
         adds them again from ch.arduin. Take them back out, so the base is the roll itself. A
         score that is not on record was defaulted, and has nothing to take out. */
      Object.keys(ch.arduin.mods).forEach(function (k) {
        const raw = Number(k === 'cha' && st.chr !== undefined ? st.chr : st[k]);
        if (ch.abilities.base[k] !== undefined && raw > 0) ch.abilities.base[k] -= Number(ch.arduin.mods[k]) || 0;
      });
    }

    /* Coin. */
    if (cd.sheet && cd.sheet.wealth) {
      const w = cd.sheet.wealth;
      ch.wealth = { pp: w.pp || 0, gp: w.gp || 0, sp: w.sp || 0, cp: w.cp || 0 };
    }

    /* Named gear — the part §2 explicitly says to keep. Weapons in the pregame inventory
       are matched against the weapon table where the name is recognisable; everything else
       becomes an item carrying its pregame description as a note.

       EVERY IMPORTED ITEM IS MARKED "(seized)" (owner). These characters come out of three
       years at the wheel: the Main Game opens with their possessions taken. The gear is still
       imported, because what a character owned is part of who they are and some of it is
       named in the story — but it is not equipment they have. Marking it in the NAME rather
       than a note means it cannot be missed on the sheet or on a printout, and no weapon
       arrives pre-equipped. */
    /* Entries the story says they no longer had, or had only once (js/data/lost_items.js). */
    const gone = (D.IMPORT_GONE || {})[String(cd.name || '').trim().toLowerCase()] || [];
    (cd.inv || []).forEach(function (it) {
      const nm = (it.name || '').trim();
      if (!nm) return;
      if (gone.indexOf(nm.toLowerCase()) >= 0) return;
      const qty = Math.max(1, Math.floor(Number(it.qty)) || 1);
      const seizedNote = [it.desc || '', 'Taken when captured — recover, replace or have the DM restore it.']
        .filter(Boolean).join(' ');
      /* A magical object leaves the gear list entirely and appears under Magic Items, which is
         what the owner asked for. It is checked BEFORE the weapon match on purpose: Akiro's grey
         metal staff would otherwise be filed as a quarterstaff and its contract clauses lost in
         a note nobody reads. A magical weapon keeps its seized name so it is still findable. */
      const verdict = I.magicVerdict(cd.name, nm);
      if (verdict) {
        /* Magic items have no quantity field, so more than one is written in the name. */
        ch.magic.push({ name: nm + (qty > 1 ? ' ×' + qty : '') + ' (seized)', slot: '', seized: true, note: I.magicNote(verdict) });
        return;
      }

      const weapon = matchWeapon(nm);
      if (weapon) {
        ch.weapons.push({
          name: weapon, enh: 0, mw: false, equipped: false, qty: qty,
          seized: true,
          /* The table name replaces the pregame one, so keep what it was actually called. */
          note: nm.toLowerCase() === weapon.toLowerCase() ? seizedNote
            : 'In the pregame: "' + nm + '". ' + seizedNote
        });
      } else {
        ch.items.push({ name: nm + ' (seized)', qty: qty, w: 0, c: 0, seized: true, note: seizedNote });
      }
    });

    /* What the capture scene took is no longer in that inventory (js/data/lost_items.js). */
    const held = (cd.inv || []).map(function (it) { return String(it.name || '').trim().toLowerCase(); });
    ((D.IMPORT_LOST || {})[String(cd.name || '').trim().toLowerCase()] || []).forEach(function (lost) {
      if (held.indexOf(lost.name.toLowerCase()) >= 0) return;
      ch.magic.push({ name: lost.name + ' (seized)', slot: '', seized: true, note: I.magicNote(lost) });
    });

    /* Each skill the pregame recorded earns ONE RANK (owner). A rank is the smallest unit
       that actually means "this character can do this" — it turns a class skill on (+3) and
       lifts a trained-only skill out of unusable. One rank per skill also stays inside the
       cap at 1st level. Where there are more pregame skills than 1st-level ranks, the extra
       ones are free (owner): see E.skillRankBudget. */
    const skillHints = [], unmatched = [], skillLabels = [], specs = {};
    (cd.sheet && cd.sheet.skills || []).forEach(function (s) {
      let key = String(s).toLowerCase().trim();
      /* "Profession (Sailor)" is the Profession skill with a specialty written after it. */
      const special = /^(profession|craft|perform)\s*\(.+\)$/.exec(key);
      if (special) key = special[1];
      const mapped2 = SKILL_ALIAS[key] || (D.SKILLS.some(function (x) { return x.name.toLowerCase() === key; })
        ? D.SKILLS.find(function (x) { return x.name.toLowerCase() === key; }).name : null);
      if (!mapped2) { unmatched.push(s); return; }
      const label = special ? String(s).trim() : mapped2;
      if (skillLabels.indexOf(label) < 0) skillLabels.push(label);
      if (skillHints.indexOf(mapped2) < 0) skillHints.push(mapped2);
      if (special) {
        const what = String(s).trim().replace(/^[^(]*\(\s*|\s*\)$/g, '');
        specs[mapped2] = specs[mapped2] || [];
        if (specs[mapped2].indexOf(what) < 0) specs[mapped2].push(what);
      }
    });
    skillHints.forEach(function (name) {
      ch.skills[name] = { ranks: 1, misc: 0 };
      if (specs[name]) ch.skills[name].spec = specs[name].join(', ');
    });

    /* Class feature and spells from the pregame become special-ability notes. */
    if (cd.sheet && cd.sheet.classFeature) {
      ch.specials.push({ name: 'Pregame class feature', text: cd.sheet.classFeature });
    }
    /* Known spells become real entries, so each one shows its own save / range / duration /
       components summary instead of sitting in a prose note nobody can act on. Names are
       matched case-insensitively against the Core+APG data; anything unmatched is still kept
       (the player keeps the spell, it just has no summary to show). */
    const pregameSpells = (cd.sheet && cd.sheet.spells) || [];
    const unmatchedSpells = [];
    ch.spells.known = [];
    pregameSpells.forEach(function (raw) {
      const nm = String(raw || '').trim();
      if (!nm) return;
      const hit = matchSpell(nm);
      if (hit) { if (ch.spells.known.indexOf(hit) < 0) ch.spells.known.push(hit); }
      else { ch.spells.known.push(nm); unmatchedSpells.push(nm); }
    });
    if (unmatchedSpells.length) {
      ch.spells.notes = 'No Core/APG entry found for: ' + unmatchedSpells.join(', ')
        + '. They are listed above without a summary.';
    }

    /* Background seed. */
    const bits = [];
    if (cd.land) bits.push('Out of ' + cd.land + (cd.landd ? ' — ' + cd.landd : '') + '.');
    if (cd.trade) bits.push('Trade: ' + cd.trade + '.');
    if (cd.god) bits.push('Worships ' + cd.god + (cd.godd ? ' — ' + cd.godd : '') + '.');
    if (skillLabels.length) bits.push('Known in the pregame for: ' + skillLabels.join(', ') + '.');
    if (unmatched.length) bits.push('Pregame skills with no direct PF1E equivalent: ' + unmatched.join(', ') + '.');
    bits.push('');
    bits.push('THE THREE YEARS — mentored at the wheel. Whoever taught them is why they can '
      + 'do what they now do, and most of those people did not survive.');
    ch.notes.background = bits.join('\n');

    /* Provenance: what the pregame recorded, kept so the rebuild can be compared against it. */
    ch.twoSnakes = {
      importedAt: new Date().toISOString(),
      key: rec.key || '',
      charName: cd.name || '',
      status: rec.status || '',
      pregameClass: cd.cls || '',
      pregameStats: { str: st.str, dex: st.dex, con: st.con, int: st.int, wis: st.wis, cha: st.chr, luck: st.luck },
      /* what the score boxes held on arrival, which the Rules Check compares against */
      importedBase: Object.assign({}, ch.abilities.base),
      pregameSheet: cd.sheet ? {
        hp: cd.sheet.maxHp, ac: cd.sheet.ac, bab: cd.sheet.bab,
        fort: cd.sheet.fort, ref: cd.sheet.ref, will: cd.sheet.will
      } : null,
      skillHints: skillHints,
      unmatchedSkills: unmatched,
      turnNo: cd.turnNo || 0,
      placesVisited: (cd.placesVisited || []).length
    };

    /* Injuries carry across; full health does not become a number. Maximum HP here is derived
       from class, level and CON, so it differs from the pregame's: copying a full-health 9
       onto a maximum of 10 opened the character wounded, and it stayed 9 at every level.
       Left null, current HP follows the maximum. An injured character keeps the same amount
       of damage. A run that ended in death recorded 0, and a character being rebuilt for the
       Main Game should not open at 0 hp, so that falls back to full too.
       Done last, because the maximum depends on everything set above. */
    const was = Number(cd.sheet && cd.sheet.hp), full = Number(cd.sheet && cd.sheet.maxHp);
    if (was > 0) {
      if (!(full > 0)) ch.hp.current = was;          /* no maximum on record to compare with */
      else if (was < full) ch.hp.current = Math.max(1, PF.ENGINE.derive(ch).hp.max - (full - was));
      PF.ENGINE.followMaxHp(ch, PF.ENGINE.derive(ch).hp.max);
    }

    return ch;
  };

  /* What to tell the player after an import, built from what actually arrived. The message used
     to claim an Arduin ability for characters that have none. */
  I.describeImport = function (ch) {
    const st = (ch.twoSnakes && ch.twoSnakes.pregameStats) || {};
    const scored = ['str', 'dex', 'con', 'int', 'wis', 'cha'].some(function (k) { return Number(st[k]) > 0; });
    const spells = ((ch.spells && ch.spells.known) || []).length;
    const got = [];
    if (scored) got.push('ability scores');
    if (ch.hp.current !== null && ch.hp.current !== undefined) got.push('current hit points');
    if (ch.arduin) got.push('the rolled Arduin');
    if (spells) got.push(spells + ' known spell' + (spells === 1 ? '' : 's'));
    /* Say what was added on top of the rolls, read from the character itself. */
    const added = ['str', 'dex', 'con', 'int', 'wis', 'cha']
      .filter(function (k) { return ch.abilities.house[k]; })
      .map(function (k) { return '+' + ch.abilities.house[k] + ' ' + k.toUpperCase(); });
    let wheel = added.length ? ', plus ' + added.join(' and ') + ' for the three years at the wheel' : '';
    const ard = (ch.arduin && ch.arduin.mods) || {};
    if (['str', 'dex', 'con', 'int', 'wis', 'cha'].some(function (k) { return ard[k]; })) {
      wheel += ', and whatever the Arduin ability changes';
    }
    const list = got.length > 1 ? got.slice(0, -1).join(', ') + ' and ' + got[got.length - 1] : got[0];
    return (list ? list.charAt(0).toUpperCase() + list.slice(1) + ' came across. ' : '')
      + (scored ? 'The scores are as rolled in the pregame' + wheel + '. You also get +1 to one score at 4th level. '
                : 'No ability scores are on record, so they all start at 10' + wheel + '. ')
      + (ch.arduin ? '' : 'No Arduin ability is on record. ');
  };

  /* Some game records run the title into the text: "Awesome FutureYou have...". Only a capital
     hard against the title counts, so a sentence that merely opens with those words is left. */
  function untitled(text, title) {
    const t = String(title), rest = String(text).slice(t.length);
    return t && String(text).indexOf(t) === 0 && /^[A-Z]/.test(rest) ? rest : String(text);
  }

  /* Tolerant name match against the Core+APG spell list: case, punctuation and a trailing
     "(mass)"/"greater"/"lesser" ordering are all things the pregame wrote loosely. */
  function matchSpell(name) {
    const norm = function (x) { return String(x).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); };
    const want = norm(name);
    if (!want) return null;
    let exact = null, loose = null;
    D.SPELLS.forEach(function (sp) {
      const have = norm(sp.name);
      if (have === want) { exact = sp.name; return; }
      if (!loose && (have.indexOf(want) === 0 || want.indexOf(have) === 0)) loose = sp.name;
    });
    return exact || loose;
  }
  I.matchSpell = matchSpell;

  /* The form must stand as whole words (a plural is allowed). A bare substring test read
     "plain balanced knife" as a Lance. */
  function wholeWords(text, form) {
    const esc = form.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('(^|[^a-z])' + esc + '(e?s)?(?![a-z])').test(text);
  }

  /* What goes with a weapon is not one: a knife sheath, a sharpener, arrows for a bow. The word
     that says what the thing is ends the first phrase, so "sheath knife" stays a knife. */
  const ACCESSORY = /^(sheaths?|scabbards?|sharpener|whetstones?|strings?|bowstrings?|cases?|rolls?|straps?|holsters?|belts?|bandoliers?|pouch|bags?|box|rack|oil|handles?|hilts?|arrows?|bolts?|quivers?)$/;
  /* The first phrase, without "a" or "pair of": "hardwood cudgel (thief's)" is "hardwood cudgel". */
  function mainPhrase(n) {
    const bare = n.replace(/^(an? |the |one |two |three |some |set of |pair of |brace of |bundle of )+/, '');
    return bare.split(/\s*(?:[,(;]|\b(?:for|in|with|and|on|from|of)\b)/)[0].trim();
  }
  function isAccessory(n) {
    const bare = n.replace(/^(an? |the |one |two |three |some |set of |pair of |brace of |bundle of )+/, '');
    const head = mainPhrase(n).split(/[\s-]+/).pop();
    return ACCESSORY.test(head) || /\b(sharpening|honing|whet)[ -]?(stone|steel)/.test(bare);
  }

  /* Pregame names the table has no word for (owner's picks). */
  const VAGUE = [
    [/(^|[^a-z])hunting[ -]bows?(?![a-z])/, 'Shortbow'],
    [/(^|[^a-z])(knife|knives|dirks?)(?![a-z])/, 'Dagger'],
    [/(^|[^a-z])short,? heavy blades?(?![a-z])/, 'Sword, short']
  ];

  /* More of the owner's picks. These words also turn up inside other things ("staff contract
     translation"), so they count only when the first phrase ENDS with them. "sap" is here because
     the table pass skips three-letter names, and only a made sap counts, not tree sap. */
  const VAGUE_END = [
    [/(^|[ -])broad[ -]?swords?$/, 'Longsword'],
    [/(^|[ -])(staff|staffs|staves)$/, 'Quarterstaff'],
    [/(^|[ -])cudgels?$/, 'Club'],
    [/(^|[ -])recurved?[ -]bows?$/, 'Shortbow'],
    [/(^|[ -])maces?$/, 'Mace, light'],
    [/^saps?$|(^|[ -])(leather|lead|weighted) saps?$/, 'Sap']
  ];

  function matchWeapon(name) {
    const n = name.toLowerCase().trim();
    if (isAccessory(n)) return null;
    let best = null, bestLen = 0;
    D.WEAPONS.forEach(function (w) {
      /* compare against the bare noun: "Sword, short" -> "short sword" as well as "sword" */
      const parts = w.name.toLowerCase().split(',').map(function (p) { return p.trim(); });
      const forms = [w.name.toLowerCase()];
      if (parts.length === 2) forms.push(parts[1] + ' ' + parts[0]);
      /* "Sword, short" is also written "shortsword" */
      if (parts.length === 2 && parts[0] === 'sword') forms.push(parts[1] + 'sword', parts[1] + '-sword');
      /* a joined name is also written as two words: "hand axe", "great-sword" */
      const joined = /^(hand|great|battle|long|short|war|quarter|morning)(axe|sword|bow|spear|hammer|staff|star|club)$/
        .exec(w.name.toLowerCase());
      if (joined) forms.push(joined[1] + ' ' + joined[2], joined[1] + '-' + joined[2]);
      forms.forEach(function (f) {
        if (f.length > 3 && wholeWords(n, f) && f.length > bestLen) { best = w.name; bestLen = f.length; }
      });
    });
    if (best) return best;
    const phrase = mainPhrase(n);
    const vague = VAGUE.filter(function (v) { return v[0].test(n); })[0]
      || VAGUE_END.filter(function (v) { return v[0].test(phrase); })[0];
    return vague ? vague[1] : null;
  }

  I.matchWeapon = matchWeapon;
})();
