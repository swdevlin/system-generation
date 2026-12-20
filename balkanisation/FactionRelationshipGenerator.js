'use strict';

const { d6 } = require('../dice');

// WBH 160-161 - 1D for each pair of factions, from 0 (alliance) to 9 (total war). The DM+1 between
// a ruling faction and the rest does not apply: no faction rules a balkanised world.
class FactionRelationshipGenerator {
  static generate(factions) {
    const relationships = [];
    factions.forEach((a, i) => {
      for (const b of factions.slice(i + 1)) {
        const dm = a.government.code === b.government.code ? -1 : 0;
        relationships.push({
          factions: [a.designation, b.designation],
          code: Math.max(0, d6() + dm),
        });
      }
    });
    return relationships;
  }
}

module.exports = FactionRelationshipGenerator;
