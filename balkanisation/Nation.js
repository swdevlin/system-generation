'use strict';

// One state within a faction. It shares its faction's government, law and culture (WBH 156), so
// only what differs is held here: a world can have hundreds of them.
class Nation {
  constructor(designation, population) {
    this.designation = designation;
    this.population = population;
    // Positions in the world's population.majorCityPopulations, largest city first.
    this.majorCityIndexes = [];
    this.highCommonTechLevel = null;
    this.lowCommonTechLevel = null;
    this.perCapitaGWP = null;
    this.developmentScore = null;
  }
}

module.exports = Nation;
