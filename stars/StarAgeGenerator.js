'use strict';

const { d3, d6, d10, d100 } = require('../dice');

// WBH 20-22: system age.
//
// WBH 20: "In most cases, the Primary star determines the system's age."
// A star's age depends on its mass, which sets how long it spends on the main
// sequence, and on its luminosity class, which says how far past the main
// sequence it already is.
class StarAgeGenerator {
  // WBH 21: "Any star with a mass of less than 4.7 should use 0.01 Gyr as a
  // minimum age value; anything younger would be a protostar."
  static AGE_FLOOR = 0.01;
  static AGE_FLOOR_MASS_LIMIT = 4.7;

  // WBH 21: Main Sequence Lifespan = 10 / Mass^2.5 Gyr.
  static mainSequenceLifespan(mass) {
    return 10 / mass ** 2.5;
  }

  // WBH 21: Subgiant Lifespan = Main Sequence Lifespan / (4 + Mass).
  static subgiantLifespan(mass) {
    return StarAgeGenerator.mainSequenceLifespan(mass) / (4 + mass);
  }

  // WBH 22: Giant Lifespan = Main Sequence Lifespan / (10 x Mass^3).
  static giantLifespan(mass) {
    return StarAgeGenerator.mainSequenceLifespan(mass) / (10 * mass ** 3);
  }

  // WBH 21: "This linear variation can be determined by dividing the subgiant
  // lifespan by 1D, 1D-1+1D/6, d10, or d100 as desired." A value in (0, 1].
  static variance() {
    return d100() / 100;
  }

  // WBH 21: Large Star Age =
  // Main Sequence Lifespan x ((1D - 1 + 1D/6) / 6).
  // The bracket is the same (0, 1] linear variance, rolled on dice rather than
  // a d100.
  static largeStarVariance() {
    return (d6() - 1 + d6() / 6) / 6;
  }

  round(age, precision = 2) {
    const factor = 10 ** precision;
    return Math.round(age * factor) / factor;
  }

  generate(star) {
    const mass = star.mass;

    // WBH 22, Special and Unusual Object Age by Type:
    // Protostar = 10 million years / 2d10, so 0.0005 to 0.005 Gyr.
    //
    // Checked before everything else, and exempt from the AGE_FLOOR below --
    // that floor exists to keep ordinary stars out of the protostar band, so
    // applying it here would erase the result. Rounded finer than the usual
    // two places for the same reason: these ages are under 10 million years.
    if (star.isProtostar) return this.round(0.01 / (d10() + d10()), 4);

    const mainSequenceLifespan = StarAgeGenerator.mainSequenceLifespan(mass);
    const subgiantLifespan = StarAgeGenerator.subgiantLifespan(mass);
    const giantLifespan = StarAgeGenerator.giantLifespan(mass);

    let age;
    if (star.stellarClass === 'III') {
      // WBH 22: Total Class III Star Age =
      // Main Sequence Lifespan + Subgiant Lifespan + Giant Lifespan x Variance.
      age =
        mainSequenceLifespan + subgiantLifespan + giantLifespan * StarAgeGenerator.variance();
    } else if (star.stellarClass === 'IV') {
      // WBH 22: Total Class IV Star Age =
      // Main Sequence Lifespan + Subgiant Lifespan x Variance between 0 and 1.
      age = mainSequenceLifespan + subgiantLifespan * StarAgeGenerator.variance();
    } else if (mass > 0.9) {
      // WBH 21: "Larger stars, those of mass above 0.9, cannot use this formula
      // directly ... directly determine the portion of main sequence lifespan
      // experienced by the star using linear variance."
      age = mainSequenceLifespan * StarAgeGenerator.largeStarVariance();
    } else {
      // WBH 21: Small Star Age = 1D x 2 + D3 - 2 + d10/10 Gyr.
      age = d6() * 2 + d3() - 2 + d10() / 10;
    }

    if (mass < StarAgeGenerator.AGE_FLOOR_MASS_LIMIT && age < StarAgeGenerator.AGE_FLOOR)
      age = StarAgeGenerator.AGE_FLOOR;

    return this.round(age);
  }
}

module.exports = { StarAgeGenerator };
