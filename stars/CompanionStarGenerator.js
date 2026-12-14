const { d6, twoD6 } = require('../dice');
const { ORBIT_TYPES, isBrownDwarf, STELLAR_TYPES } = require('../utils');
const { multiStarClassification } = require('./determineStarClassification');
const { starEccentricity } = require('./starEccentricity');
const Star = require('./star');

// WBH 23-27. Generates the companion star that may sit in a very close orbit around any
// star in a system, including the primary.
class CompanionStarGenerator {
  // WBH 23 - Multiple Stars Presence DMs. Every orbit class, companions included, is
  // modified only by the properties of the star being rolled for.
  //
  // Note: this generator applies the DM of the companion's DIRECT parent. The handbook says
  // the DM comes from the system primary; see README.md for why we depart from that.
  static presenceDM(star) {
    if (
      [STELLAR_TYPES.Pulsar, STELLAR_TYPES.NeutronStar, STELLAR_TYPES.BlackHole].includes(
        star.stellarType
      )
    )
      return -1;

    if (star.stellarType === STELLAR_TYPES.WhiteDwarf || isBrownDwarf(star.stellarType)) return -1;

    switch (star.stellarClass) {
      case 'Ia':
      case 'Ib':
      case 'II':
      case 'III':
      case 'IV':
        return 1;
      case 'V':
      case 'VI':
        if (['O', 'B', 'A', 'F'].includes(star.stellarType)) return 1;
        else if (star.stellarType === 'M') return -1;
        return 0;
      default:
        return 0;
    }
  }

  // WBH 23 - a companion is present on 10+.
  static isPresent(star) {
    return twoD6() + CompanionStarGenerator.presenceDM(star) >= 10;
  }

  // WBH 27, Stellar Orbit# Ranges. Companions of giants (Ia, Ib, II or III - but not IV)
  // sit at 1D x the MAO of the star they orbit. Everything else uses the fractional range
  // of 0.05 to 0.65, which has its Orbit# variance built in.
  static orbit(star) {
    if (star.isGiant) return d6() * star.tableMinimumAllowableOrbit;

    return d6() / 10 + (twoD6() - 7) / 100;
  }

  constructor({ unusualChance, realisticStarDistribution } = {}) {
    this.unusualChance = unusualChance;
    this.realisticStarDistribution = realisticStarDistribution;
  }

  // WBH 29 - a companion is typed off the star it directly orbits, which is treated as the
  // 'primary' for typing purposes.
  classify(star) {
    return multiStarClassification({
      unusualChance: this.unusualChance,
      primary: star,
      orbitType: ORBIT_TYPES.COMPANION,
      realisticStarDistribution: this.realisticStarDistribution,
    });
  }

  // Builds the companion, attaches it to star and returns it. A definition, when given,
  // supplies a predefined classification instead of rolling one.
  generate(star, definition) {
    let companion;
    if (definition && definition.type) {
      // Required here rather than at the top of the file: starFromDefinition delegates its
      // own companion leg back to this class, and a top-level require would be circular.
      const starFromDefinition = require('./starFromDefinition');
      companion = starFromDefinition(definition, ORBIT_TYPES.COMPANION, this.unusualChance);
    } else companion = new Star(this.classify(star), ORBIT_TYPES.COMPANION);

    // Orbit# is read off the parent before the companion is attached, so that the giant
    // rule sees the bare table MAO rather than one already adjusted for a companion.
    companion.orbit = CompanionStarGenerator.orbit(star);

    // WBH 27 - a companion orbits one star only, so it takes no DM for extra stars
    // orbited. Its parent's age stands in for the system age, which is exact for a
    // companion of the primary (WBH 20) and the closest available figure otherwise.
    companion.eccentricity = starEccentricity({
      starsOrbited: 1,
      orbit: companion.orbit,
      systemAge: star.age,
    });

    star.companion = companion;

    // WBH 30 - M is the parent alone and m the companion, which OrbitHost.orbitedMass
    // applies to a COMPANION orbit type.
    companion.period = star.orbitalPeriod(companion);

    return companion;
  }
}

module.exports = CompanionStarGenerator;
