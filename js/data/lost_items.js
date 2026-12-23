/* Pathfinder 1E Character Builder — hand corrections to what a character carried, from their story.

   IMPORT_LOST: things taken at capture that the import cannot see. The import reads the FINAL inventory. Whatever the capture scene took is already gone from it,
   so it is written here by hand, from the character's own story, and arrives under Magic Items
   marked "(seized)" like the rest of their gear. Keyed by lower-case character name.

   Add to this as each chosen character's story is read (owner, 2026-12-23). */
(function () {
  const PF = (window.PF = window.PF || {});
  const D = (PF.DATA = PF.DATA || {});

  D.IMPORT_LOST = {
    'laaar': [
      {
        name: 'dark sword', v: 'magic',
        effect: 'Long blade of dark, colour-shifting metal, neither bronze nor steel, taken from the sleeping '
          + 'king\'s bier. It hums, blazed with cold pale light, and cut through scaled armor as if it were cloth. '
          + 'At capture Kern carried it to the shaven-headed priest.',
        drawback: 'Others are hunting it.'
      },
      {
        name: 'copper disc', v: 'magic',
        effect: 'Bears the face of a sleeping bearded king. Set into the bronze face, it opens the iron-banded '
          + 'door underground. At capture Kern kept it.'
      }
    ]
  };

  /* IMPORT_GONE: the opposite case. The final inventory still lists these and the story says it
     should not, so the import leaves them out. Lower-case character name, then lower-case item
     name exactly as the inventory has it (a quantity is separate, not part of the name). */
  D.IMPORT_GONE = {
    /* Set back into the shrine circle; the last one went to Thessa. */
    'brock brewerman': ['marked shrine stone'],
    /* One token picked up, recorded twice. The plain "carved wooden token" stays. */
    'testikles': ['carved wooden token (sleeping figure)']
  };
}());
