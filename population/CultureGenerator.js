'use strict';

const { twoD6 } = require('../dice');

// WBH 181-184, Culture. Eight traits, each 2D + DMs, and each rolled after the ones its DMs
// read: the order in TRAITS is the order of the book's checklist and cannot be changed.
//
// Government, law, tech level and the traits themselves are eHex codes, so a band the book
// prints as "9-B" is 9 to 11 here and "C+" is 12 or more.
class CultureGenerator {
  static TRAITS = [
    'diversity',
    'xenophilia',
    'uniqueness',
    'symbology',
    'cohesion',
    'progressiveness',
    'expansionism',
    'militancy',
  ];

  // WBH 181 - "inhabited worlds will have a minimum value of 1 for each trait"
  static MINIMUM = 1;

  // The highest each trait can reach: 12 on the dice plus every DM that can apply together.
  static MAXIMUMS = {
    diversity: 20,
    xenophilia: 17,
    uniqueness: 18,
    symbology: 21,
    cohesion: 22,
    progressiveness: 18,
    expansionism: 18,
    militancy: 20,
  };

  static assign(planet) {
    const { population } = planet;

    // WBH 181 - "Worlds with no population have values of 0 for all cultural traits"
    if (population.code === 0) {
      for (const trait of CultureGenerator.TRAITS) population[trait] = 0;
      return;
    }

    // A trait the definition pins is used as it stands, and the DMs of later traits read it.
    const pinned = planet.cultureFromDefinition ?? {};
    for (const trait of CultureGenerator.TRAITS)
      population[trait] = pinned[trait] ?? CultureGenerator.rollTrait(planet, trait);
  }

  static rollTrait(planet, trait) {
    const roll = twoD6() + CultureGenerator[`${trait}DMs`](planet);
    return Math.max(roll, CultureGenerator.MINIMUM);
  }

  // WBH 181
  static diversityDMs(planet) {
    const { code: pop, concentrationRating: pcr } = planet.population;
    const gov = planet.government.code;
    const law = planet.lawLevel.code;
    let dm = 0;

    if (pop <= 5) dm -= 2;
    else if (pop >= 9) dm += 2;

    if (gov <= 2) dm += 1;
    else if (gov === 7) dm += 4;
    else if (gov >= 13) dm -= 4;

    if (law <= 4) dm += 1;
    else if (law >= 10) dm -= 1;

    if (pcr <= 3) dm += 1;
    else if (pcr >= 7) dm -= 2;

    return dm;
  }

  // WBH 182
  static xenophiliaDMs(planet) {
    const { code: pop, diversity } = planet.population;
    const gov = planet.government.code;
    let dm = 0;

    if (pop <= 5) dm -= 1;
    else if (pop >= 9) dm += 2;

    if (gov === 13 || gov === 14) dm -= 2;

    if (planet.lawLevel.code >= 10) dm -= 2;

    if (planet.starPort === 'A') dm += 2;
    else if (planet.starPort === 'B') dm += 1;
    else if (planet.starPort === 'D') dm -= 1;
    else if (planet.starPort === 'E') dm -= 2;
    else if (planet.starPort === 'X') dm -= 4;

    if (diversity <= 3) dm -= 2;
    else if (diversity >= 12) dm += 1;

    return dm;
  }

  // WBH 182
  static uniquenessDMs(planet) {
    const { diversity, xenophilia } = planet.population;
    let dm = 0;

    if (planet.starPort === 'A') dm -= 2;
    else if (planet.starPort === 'B') dm -= 1;
    else if (planet.starPort === 'D') dm += 1;
    else if (planet.starPort === 'E') dm += 2;
    else if (planet.starPort === 'X') dm += 4;

    if (diversity <= 3) dm += 2;

    if (xenophilia >= 12) dm -= 2;
    else if (xenophilia >= 9) dm -= 1;

    return dm;
  }

  // WBH 182
  static symbologyDMs(planet) {
    const { uniqueness } = planet.population;
    const gov = planet.government.code;
    const tl = planet.techLevel.code;
    let dm = 0;

    if (gov === 13 || gov === 14) dm += 2;

    if (tl <= 1) dm -= 3;
    else if (tl <= 3) dm -= 1;
    else if (tl >= 12) dm += 4;
    else if (tl >= 9) dm += 2;

    if (uniqueness >= 12) dm += 3;
    else if (uniqueness >= 9) dm += 1;

    return dm;
  }

  // WBH 183
  static cohesionDMs(planet) {
    const { concentrationRating: pcr, diversity } = planet.population;
    const gov = planet.government.code;
    const law = planet.lawLevel.code;
    let dm = 0;

    if (gov === 3 || gov === 12) dm += 2;
    else if (gov === 5 || gov === 6 || gov === 9) dm += 1;

    if (law <= 2) dm -= 2;
    else if (law >= 10) dm += 2;

    if (pcr <= 3) dm -= 2;
    else if (pcr >= 7) dm += 2;

    if (diversity <= 2) dm += 4;
    else if (diversity <= 5) dm += 2;
    else if (diversity >= 12) dm -= 4;
    else if (diversity >= 9) dm -= 2;

    return dm;
  }

  // WBH 183
  static progressivenessDMs(planet) {
    const { code: pop, diversity, xenophilia, cohesion } = planet.population;
    const gov = planet.government.code;
    const law = planet.lawLevel.code;
    let dm = 0;

    if (pop >= 9) dm -= 2;
    else if (pop >= 6) dm -= 1;

    if (gov === 5) dm += 1;
    else if (gov === 11) dm -= 2;
    else if (gov === 13 || gov === 14) dm -= 6;

    if (law >= 12) dm -= 4;
    else if (law >= 9) dm -= 1;

    if (diversity <= 3) dm -= 2;
    else if (diversity >= 12) dm += 1;

    if (xenophilia <= 5) dm -= 1;
    else if (xenophilia >= 9) dm += 2;

    if (cohesion <= 5) dm += 2;
    else if (cohesion >= 9) dm -= 2;

    return dm;
  }

  // WBH 183
  static expansionismDMs(planet) {
    const { diversity, xenophilia } = planet.population;
    const gov = planet.government.code;
    let dm = 0;

    if (gov === 10 || gov >= 12) dm += 2;

    if (diversity <= 3) dm += 3;
    else if (diversity >= 12) dm -= 3;

    if (xenophilia <= 5) dm += 1;
    else if (xenophilia >= 9) dm -= 2;

    return dm;
  }

  // WBH 184
  static militancyDMs(planet) {
    const { xenophilia, expansionism } = planet.population;
    const law = planet.lawLevel.code;
    let dm = 0;

    if (planet.government.code >= 10) dm += 3;

    if (law >= 12) dm += 2;
    else if (law >= 9) dm += 1;

    if (xenophilia <= 5) dm += 1;
    else if (xenophilia >= 9) dm -= 2;

    if (expansionism <= 5) dm -= 1;
    else if (expansionism >= 12) dm += 2;
    else if (expansionism >= 9) dm += 1;

    return dm;
  }
}

module.exports = CultureGenerator;
