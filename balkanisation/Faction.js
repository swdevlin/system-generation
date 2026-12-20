'use strict';

// A bloc of nations on a balkanised world, with one government between them (WBH 156).
class Faction {
  // WBH 160 - "Code reserved for official government"
  static OFFICIAL_GOVERNMENT = 'G';

  constructor(designation, population, populationShare) {
    this.designation = designation;
    this.strength = Faction.OFFICIAL_GOVERNMENT;
    this.population = population;
    this.populationShare = populationShare;
    this.government = { code: null, centralisation: null, authority: null, structure: null };
    this.lawLevel = { code: null };
    // The tech level of its largest nation.
    this.techLevel = { code: null };
    this.culture = null;
    this.economics = null;
    this.nations = [];
  }
}

module.exports = Faction;
