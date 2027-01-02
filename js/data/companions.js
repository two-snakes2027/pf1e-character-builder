/* Pathfinder 1E Character Builder — animal companions (CRB pg. 51-54).
   Read on Archives of Nethys 2026-12-23: ClassDisplay.aspx?ItemName=Companion for the table and the
   animal skills and feats, DruidCompanions.aspx for the Core animals.
   size: 1 Small, 0 Medium, -1 Large (the bonus to AC and attacks). na: natural armor.
   attacks: [name, damage dice, how many, secondary]. adv: what the 4th or 7th level adds. */
(function () {
  const PF = (window.PF = window.PF || {});
  const D = (PF.DATA = PF.DATA || {});
  const ab = function (str, dex, con, int, wis, cha) { return { str: str, dex: dex, con: con, int: int, wis: wis, cha: cha }; };

  D.COMPANIONS = [
    { name: 'Ape', size: 0, speed: 30, climb: 30, na: 1, ab: ab(13, 17, 10, 2, 12, 7),
      attacks: [['bite', '1d4', 1], ['claw', '1d4', 2]], qualities: 'low-light vision, scent',
      adv: { at: 4, size: -1, na: 2, str: 8, dex: -2, con: 4, attacks: [['bite', '1d6', 1], ['claw', '1d6', 2]] } },
    { name: 'Badger (Wolverine)', size: 1, speed: 30, climb: 10, other: 'burrow 10 ft.', na: 2, ab: ab(10, 17, 15, 2, 12, 10),
      attacks: [['bite', '1d4', 1], ['claw', '1d3', 2]], qualities: 'low-light vision, scent; rage (as a barbarian, 6 rounds a day)',
      adv: { at: 4, size: 0, str: 4, dex: -2, con: 2, attacks: [['bite', '1d6', 1], ['claw', '1d4', 2]] } },
    { name: 'Bear', size: 1, speed: 40, na: 2, ab: ab(15, 15, 13, 2, 12, 6),
      attacks: [['bite', '1d4', 1], ['claw', '1d3', 2]], qualities: 'low-light vision, scent',
      adv: { at: 4, size: 0, str: 4, dex: -2, con: 2, attacks: [['bite', '1d6', 1], ['claw', '1d4', 2]] } },
    { name: 'Bird (Eagle/Hawk/Owl)', size: 1, speed: 10, fly: 80, other: 'fly 80 ft. (average)', na: 1, ab: ab(10, 15, 12, 2, 14, 6),
      attacks: [['bite', '1d4', 1], ['talon', '1d4', 2]], qualities: 'low-light vision',
      adv: { at: 4, str: 2, con: 2 } },
    { name: 'Boar', size: 1, speed: 40, na: 6, ab: ab(13, 12, 15, 2, 13, 4),
      attacks: [['gore', '1d6', 1]], qualities: 'low-light vision, scent',
      adv: { at: 4, size: 0, str: 4, dex: -2, con: 2, attacks: [['gore', '1d8', 1]], qualities: 'ferocity' } },
    { name: 'Camel', size: -1, speed: 50, na: 1, ab: ab(18, 16, 14, 2, 11, 4),
      attacks: [['bite', '1d4', 1]], qualities: 'low-light vision, scent; may spit instead of biting (ranged touch, sickened 1d4 rounds, 10 ft.)',
      adv: { at: 4, str: 2, con: 2 } },
    { name: 'Cat, Big (Lion, Tiger)', size: 0, speed: 40, na: 1, ab: ab(13, 17, 13, 2, 15, 10),
      attacks: [['bite', '1d6', 1], ['claw', '1d4', 2]], qualities: 'low-light vision, scent; rake (1d4)',
      adv: { at: 7, size: -1, na: 2, str: 8, dex: -2, con: 4, attacks: [['bite', '1d8', 1], ['claw', '1d6', 2]],
        qualities: 'low-light vision, scent; grab, pounce, rake (1d6)', replace: true } },
    { name: 'Cat, Small (Cheetah, Leopard)', size: 1, speed: 50, na: 1, ab: ab(12, 21, 13, 2, 12, 6),
      attacks: [['bite', '1d4', 1], ['claw', '1d2', 2]], qualities: 'low-light vision, scent; bite trips',
      adv: { at: 4, size: 0, str: 4, dex: -2, con: 2, attacks: [['bite', '1d6', 1], ['claw', '1d3', 2]], qualities: 'sprint' } },
    { name: 'Crocodile (Alligator)', size: 1, speed: 20, swim: 30, other: 'swim 30 ft.', na: 4, ab: ab(15, 14, 15, 1, 12, 2),
      attacks: [['bite', '1d6', 1]], qualities: 'low-light vision, hold breath',
      adv: { at: 4, size: 0, str: 4, dex: -2, con: 2, attacks: [['bite', '1d8', 1]],
        qualities: 'death roll, grab, sprint; may tail slap (1d12) instead of biting' } },
    { name: 'Dinosaur (Deinonychus)', size: 0, speed: 40, na: 4, ab: ab(14, 16, 10, 2, 15, 10),
      attacks: [['bite', '1d6', 1], ['claw', '1d4', 2]], qualities: 'low-light vision, scent',
      adv: { at: 7, size: -1, na: 2, str: 8, dex: -2, con: 4, attacks: [['bite', '1d8', 1], ['claw', '1d6', 2]], qualities: 'grab, pounce' } },
    { name: 'Dog', size: 1, speed: 40, na: 2, ab: ab(13, 17, 15, 2, 12, 6),
      attacks: [['bite', '1d4', 1]], qualities: 'low-light vision, scent',
      adv: { at: 4, size: 0, str: 4, dex: -2, con: 2, attacks: [['bite', '1d6', 1]] } },
    /* A horse's or pony's hooves are secondary until it is combat trained. */
    { name: 'Horse', size: -1, speed: 50, na: 4, ab: ab(16, 13, 15, 2, 12, 6), hooves: true,
      attacks: [['bite', '1d4', 1], ['hoof', '1d6', 2, true]], qualities: 'low-light vision, scent',
      adv: { at: 4, str: 2, con: 2, qualities: 'combat trained', trained: true } },
    { name: 'Pony', size: 0, speed: 40, na: 2, ab: ab(13, 13, 12, 2, 11, 4), hooves: true,
      attacks: [['hoof', '1d3', 2, true]], qualities: 'low-light vision, scent',
      adv: { at: 4, str: 2, con: 2, qualities: 'combat trained', trained: true } },
    { name: 'Shark', size: 1, speed: 0, swim: 60, other: 'swim 60 ft.', na: 4, ab: ab(13, 15, 15, 1, 12, 2),
      attacks: [['bite', '1d4', 1]], qualities: 'low-light vision, scent',
      adv: { at: 4, size: 0, str: 4, dex: -2, con: 2, attacks: [['bite', '1d6', 1]], qualities: 'blindsense' } },
    { name: 'Snake, Constrictor', size: 0, speed: 20, climb: 20, swim: 20, na: 2, ab: ab(15, 17, 13, 1, 12, 2),
      attacks: [['bite', '1d3', 1]], qualities: 'low-light vision, scent; grab',
      adv: { at: 4, size: -1, na: 1, str: 8, dex: -2, con: 4, attacks: [['bite', '1d4', 1]], qualities: 'constrict 1d4' } },
    { name: 'Snake, Viper', size: 1, speed: 20, climb: 20, swim: 20, na: 2, ab: ab(8, 17, 11, 1, 12, 2),
      attacks: [['bite', '1d3', 1]], qualities: 'low-light vision, scent; poison (1 Con damage, 6 rounds, one save cures)', poison: true,
      adv: { at: 4, size: 0, str: 4, dex: -2, con: 2, attacks: [['bite', '1d4', 1]] } },
    { name: 'Wolf', size: 0, speed: 50, na: 2, ab: ab(13, 15, 15, 2, 12, 6),
      attacks: [['bite', '1d6', 1]], qualities: 'low-light vision, scent; bite trips',
      adv: { at: 7, size: -1, na: 2, str: 8, dex: -2, con: 4, attacks: [['bite', '1d8', 1]] } }
  ];

  /* By effective druid level 1-7: Hit Dice, BAB, Fortitude and Reflex, Will, skill ranks, feats,
     natural armor bonus, Str/Dex bonus, bonus tricks. */
  D.COMPANION_TABLE = [null,
    { hd: 2, bab: 1, good: 3, will: 0, skills: 2, feats: 1, na: 0, strdex: 0, tricks: 1 },
    { hd: 3, bab: 2, good: 3, will: 1, skills: 3, feats: 2, na: 0, strdex: 0, tricks: 1 },
    { hd: 3, bab: 2, good: 3, will: 1, skills: 3, feats: 2, na: 2, strdex: 1, tricks: 2 },
    { hd: 4, bab: 3, good: 4, will: 1, skills: 4, feats: 2, na: 2, strdex: 1, tricks: 2 },
    { hd: 5, bab: 3, good: 4, will: 1, skills: 5, feats: 3, na: 2, strdex: 1, tricks: 2 },
    { hd: 6, bab: 4, good: 5, will: 2, skills: 6, feats: 3, na: 4, strdex: 2, tricks: 3 },
    { hd: 6, bab: 4, good: 5, will: 2, skills: 6, feats: 3, na: 4, strdex: 2, tricks: 3 }
  ];

  /* name, ability, class skill */
  D.COMPANION_SKILLS = [['Acrobatics', 'dex', true], ['Climb', 'str', true], ['Escape Artist', 'dex'], ['Fly', 'dex', true],
    ['Intimidate', 'cha'], ['Perception', 'wis', true], ['Stealth', 'dex', true], ['Survival', 'wis'], ['Swim', 'str', true]];

  /* The CRB's animal feats. Weapon Focus is offered once for each natural attack. */
  D.COMPANION_FEATS = ['Acrobatic', 'Agile Maneuvers', 'Armor Proficiency, Heavy', 'Armor Proficiency, Light',
    'Armor Proficiency, Medium', 'Athletic', 'Blind-Fight', 'Combat Reflexes', 'Diehard', 'Dodge', 'Endurance',
    'Great Fortitude', 'Improved Bull Rush', 'Improved Initiative', 'Improved Natural Armor', 'Improved Natural Attack',
    'Improved Overrun', 'Intimidating Prowess', 'Iron Will', 'Lightning Reflexes', 'Mobility', 'Power Attack', 'Run',
    'Skill Focus', 'Spring Attack', 'Stealthy', 'Toughness', 'Weapon Finesse'];

  /* The summoner's eidolon (APG), by summoner level 1-7: d10 Hit Dice, BAB, good and bad save,
     feats, armor bonus, Str/Dex bonus, evolution pool, most natural attacks. Skill ranks are
     (6 + INT modifier) a Hit Die. */
  D.EIDOLON_TABLE = [null,
    { hd: 1, bab: 1, good: 2, bad: 0, feats: 1, armor: 0, strdex: 0, pool: 3, attacks: 3 },
    { hd: 2, bab: 2, good: 3, bad: 0, feats: 1, armor: 2, strdex: 1, pool: 4, attacks: 3 },
    { hd: 3, bab: 3, good: 3, bad: 1, feats: 2, armor: 2, strdex: 1, pool: 5, attacks: 3 },
    { hd: 3, bab: 3, good: 3, bad: 1, feats: 2, armor: 2, strdex: 1, pool: 7, attacks: 4 },
    { hd: 4, bab: 4, good: 4, bad: 1, feats: 2, armor: 4, strdex: 2, pool: 8, attacks: 4 },
    { hd: 5, bab: 5, good: 4, bad: 1, feats: 3, armor: 4, strdex: 2, pool: 9, attacks: 4 },
    { hd: 6, bab: 6, good: 5, bad: 2, feats: 3, armor: 6, strdex: 3, pool: 10, attacks: 4 }
  ];

  /* The three base forms. `free` are the evolutions the form already has (they cost no points, and
     the speed and attacks below include them). */
  D.EIDOLON_FORMS = [
    { key: 'quadruped', name: 'Quadruped', speed: 40, na: 2, good: ['fort', 'ref'], ab: ab(14, 14, 13, 7, 10, 11),
      free: [{ name: 'Bite' }, { name: 'Limbs', pick: 'legs' }, { name: 'Limbs', pick: 'legs' }] },
    { key: 'biped', name: 'Biped', speed: 30, na: 2, good: ['fort', 'will'], ab: ab(16, 12, 13, 7, 10, 11),
      free: [{ name: 'Claws' }, { name: 'Limbs', pick: 'arms' }, { name: 'Limbs', pick: 'legs' }] },
    { key: 'serpentine', name: 'Serpentine', speed: 20, na: 2, good: ['ref', 'will'], ab: ab(12, 16, 13, 7, 10, 11),
      free: [{ name: 'Bite' }, { name: 'Climb' }, { name: 'Reach', pick: 'bite' }, { name: 'Tail' }, { name: 'Tail Slap' }] }
  ];
  D.EIDOLON_CLASS_SKILLS = ['Bluff', 'Craft', 'Knowledge (planes)', 'Perception', 'Sense Motive', 'Stealth'];

  /* What each class may choose, where it is narrower than the druid's. Core animals only. */
  D.COMPANION_LISTS = {
    Ranger: ['Badger (Wolverine)', 'Bird (Eagle/Hawk/Owl)', 'Camel', 'Cat, Small (Cheetah, Leopard)', 'Dog', 'Horse',
      'Pony', 'Shark', 'Snake, Constrictor', 'Snake, Viper', 'Wolf'],
    Cavalier: ['Camel', 'Horse'],
    Paladin: ['Camel', 'Horse']
  };
})();
