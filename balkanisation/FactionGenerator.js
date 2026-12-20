'use strict';

const { d3, twoD6 } = require('../dice');
const romanNumeral = require('../utils/romanNumeral');
const Faction = require('./Faction');
const PopulationShareAllocator = require('./PopulationShareAllocator');

class FactionGenerator {
  static BALKANISED = 7;
  static CAPTIVE = 6;
  static MAX_GOVERNMENT = 15;

  // WBH 156 - D3+1 factions, numbered largest first.
  static generate(planet, { allowCaptiveGovernment = true } = {}) {
    const { code, censusPopulation, concentrationRating } = planet.population;
    const count = Math.min(d3() + 1, censusPopulation);

    return PopulationShareAllocator.split(censusPopulation, count, concentrationRating).map(
      (population, i) => {
        const faction = new Faction(romanNumeral(i + 1), population, population / censusPopulation);
        faction.government.code = this.rollGovernment(code, { allowCaptiveGovernment });
        return faction;
      }
    );
  }

  // WBH 156 - rolled on the world's population code "regardless of the strength of the faction". A
  // faction cannot itself be balkanised here, so a 7 is rolled again: see README.md.
  static rollGovernment(populationCode, { allowCaptiveGovernment = true } = {}) {
    let code;
    do {
      code = Math.min(this.MAX_GOVERNMENT, Math.max(0, twoD6() - 7 + populationCode));
    } while (code === this.BALKANISED || (code === this.CAPTIVE && !allowCaptiveGovernment));
    return code;
  }

  // WBH 163 - 2D-7 + Government
  static rollLawLevel(governmentCode) {
    return Math.max(0, twoD6() - 7 + governmentCode);
  }

  // How many of the 36 results of 2D give this government this law level.
  static waysToRollLawLevel(governmentCode, lawLevel) {
    const target = lawLevel + 7 - governmentCode;
    const ways = (sum) => Math.max(0, 6 - Math.abs(sum - 7));
    if (lawLevel > 0) return ways(target);

    let total = 0;
    for (let sum = 2; sum <= Math.min(12, target); sum++) total += ways(sum);
    return total;
  }

  // WBH 163 - the world's law level is that of the government at the starport. WBH 171 picks which
  // that is by asking whose government was most likely to have rolled it.
  static chooseStarportHost(factions, worldLawLevel) {
    const weight = (faction) =>
      faction.population * this.waysToRollLawLevel(faction.government.code, worldLawLevel);
    const candidates = factions.filter((faction) => weight(faction) > 0);

    return candidates.length
      ? PopulationShareAllocator.pickWeighted(candidates, weight)
      : PopulationShareAllocator.pickWeighted(factions, (faction) => faction.population);
  }
}

module.exports = FactionGenerator;
