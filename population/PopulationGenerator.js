const { d3, twoD6 } = require('../dice');
const TechLevelGenerator = require('../techLevel/TechLevelGenerator');

class PopulationGenerator {
  // WBH 147 - settlers are 2D-2. Native populations "will number in the millions or greater",
  // for which this uses the book's 2D3+4.
  static rollCode(planet, { dm = 0, min = 0, max = Infinity } = {}) {
    const roll = TechLevelGenerator.isNativePopulation(planet) ? d3() + d3() + 4 : twoD6() - 2;
    return Math.max(0, Math.min(max, Math.max(min, roll + dm)));
  }
}

module.exports = PopulationGenerator;
