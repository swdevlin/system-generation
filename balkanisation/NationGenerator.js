'use strict';

const { d3, d6 } = require('../dice');
const TechLevelGenerator = require('../techLevel/TechLevelGenerator');
const romanNumeral = require('../utils/romanNumeral');
const Nation = require('./Nation');
const PopulationShareAllocator = require('./PopulationShareAllocator');

class NationGenerator {
  // WBH 156 - 1D. "On a roll of 5, the Referee may choose to multiply the result by 10 minus the
  // world's PCR, and on a roll of 6, also multiply the result by the world's Population code minus
  // D3 (but at least by 2)". Both are always applied.
  static count(roll, concentrationRating, populationCode, reduction) {
    let count = roll;
    if (roll >= 5) count *= 10 - concentrationRating;
    if (roll === 6) count *= Math.max(2, populationCode - reduction);
    return count;
  }

  static generate(planet, faction) {
    const { code, concentrationRating } = planet.population;
    const rolled = this.count(d6(), concentrationRating, code, d3());
    const count = Math.min(rolled, faction.population);

    faction.nations = PopulationShareAllocator.split(
      faction.population,
      count,
      concentrationRating
    ).map((population, i) => new Nation(`${faction.designation}.${romanNumeral(i + 1)}`, population));
  }

  // WBH 176, Government 5, and 0, 6, D or E
  static governmentTechLevelDM(governmentCode) {
    if (governmentCode === 5) return 2;
    if ([0, 6, 13, 14].includes(governmentCode)) return -2;
    return 0;
  }

  // WBH 175-176. The nation hosting the starport has the world's own tech levels; the rest fall
  // between the world's low and high.
  static assignCommonTechLevels(nation, { isHost, worldHigh, worldLow, governmentCode, concentrationRating }) {
    if (isHost) {
      nation.highCommonTechLevel = worldHigh;
      nation.lowCommonTechLevel = worldLow;
      return;
    }

    const governmentDM = this.governmentTechLevelDM(governmentCode);
    const high = worldHigh - 2 + TechLevelGenerator.techLevelModifiers() + governmentDM;
    nation.highCommonTechLevel = Math.min(worldHigh, Math.max(worldLow, high));

    const low = worldLow + governmentDM + (concentrationRating >= 7 ? 1 : 0);
    nation.lowCommonTechLevel = Math.min(nation.highCommonTechLevel, Math.max(worldLow, low));
  }
}

module.exports = NationGenerator;
