const { d6, threeD6, twoD6, randomInt } = require('../dice');
const { EARTH_DIAMETER, isBrownDwarf } = require('../utils');
const { GasGiant } = require('./gasGiant');

// A D3, drawn through randomInt so that tests can queue it.
const d3 = () => randomInt(1, 3);

// WBH 55, Gas Giant Sizing. Builds a gas giant from up to three rolls: a 1D for the size
// category, then a diameter roll and a mass roll keyed off that category.
class GasGiantGenerator {
  // WBH 55 - the three rows of the sizing table. Diameter is a factor of Terra's diameter
  // (one gas giant diameter unit is equivalent to Size 8) and mass a multiple of Terra's.
  static SIZE_TABLE = {
    GS: {
      description: 'Small Gas Giant',
      diameter: () => d3() + d3(), // 2-6
      mass: () => 5 * (d6() + 1), // 10-35
    },
    GM: {
      description: 'Medium Gas Giant',
      diameter: () => d6() + 6, // 7-12
      mass: () => 20 * (threeD6() - 1), // 40-340
    },
    GL: {
      description: 'Large Gas Giant',
      diameter: () => twoD6() + 6, // 8-18
      mass: () => d3() * 50 * (threeD6() + 4), // 350-4,000
    },
  };

  // WBH 55 - a large gas giant whose initial mass reaches this is rerolled, so that the
  // result stays under the 13 Jupiter mass floor of the brown dwarfs.
  static MASS_CAP_THRESHOLD = 3000;

  // WBH 55, the two sizing DMs:
  //   DM-1  primary star is a Brown Dwarf, an M-type Class V star, or any Class VI star
  //   DM-1  System Spread is less than 0.1
  //
  // The first is one DM for any of the three conditions, not one apiece.
  static sizeDM({ primaryStar, spread } = {}) {
    let dm = 0;

    if (primaryStar) {
      if (
        isBrownDwarf(primaryStar.stellarType) ||
        (primaryStar.stellarType === 'M' && primaryStar.stellarClass === 'V') ||
        primaryStar.stellarClass === 'VI'
      )
        dm -= 1;
    }

    // The handbook says 'System Spread'; we read the spread of the star the gas giant
    // actually orbits, which is the system value for the primary. See README.md.
    if (spread !== undefined && spread !== null && spread < 0.1) dm -= 1;

    return dm;
  }

  // WBH 55 - 1D on the sizing table: 2- small, 3-4 medium, 5+ large.
  static rollSize({ primaryStar, spread } = {}) {
    const roll = d6() + GasGiantGenerator.sizeDM({ primaryStar, spread });

    if (roll <= 2) return 'GS';
    if (roll <= 4) return 'GM';
    return 'GL';
  }

  // WBH 55, second roll. Returns the diameter as a factor of Terra's diameter.
  static rollDiameter(size) {
    return GasGiantGenerator.SIZE_TABLE[size].diameter();
  }

  // WBH 55, third roll. Returns the mass as a multiple of Terra's mass, with the large
  // gas giant cap applied: 4,000 - (2D-2) x 200.
  static rollMass(size) {
    const mass = GasGiantGenerator.SIZE_TABLE[size].mass();
    if (mass < GasGiantGenerator.MASS_CAP_THRESHOLD) return mass;

    return 4000 - 200 * (twoD6() - 2);
  }

  // Rolls a gas giant. size pins the category and skips the 1D; primaryStar and spread
  // feed the sizing DMs when it does not.
  generate({ size, primaryStar, spread } = {}) {
    const code = size || GasGiantGenerator.rollSize({ primaryStar, spread });
    const diameterInEarths = GasGiantGenerator.rollDiameter(code);
    const mass = GasGiantGenerator.rollMass(code);

    return new GasGiant(code, EARTH_DIAMETER * diameterInEarths, mass);
  }
}

module.exports = { GasGiantGenerator };
