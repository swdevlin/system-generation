const { orbitToAU } = require('../utils');
const travelTime = require('../utils/travelTime');

class StellarObject {
  constructor() {
    this.orbitPosition = { x: 0, y: 0 };
    this.inclination = 0;
    this.eccentricity = 0;
    this.eccentricityFromDefinition = false;
    this.effectiveHZCODeviation = 0;
    this.orbit = 0;
    this.buildLog = [];
    this.fromUWP = false;
    this.populationDigit = null;
    this.economicsFromDefinition = null;
    this.cultureFromDefinition = null;
    // The factions of a world with Government 7: see BalkanisationGenerator.
    this.balkanisation = null;
    this.hzcoDeviation = 0;
    this.tidalLock = null;
    this.tidalLockTarget = null;
    this.tidalLockNote = null;
    this.twilightZone = false;
    this.siderealDay = null;
    this.retrograde = false;
  }

  // The social values a definition pins on this world. They are kept apart from the generated
  // ones until the social pass: see CultureGenerator and EconomicsGenerator.
  setSocialDefinition(definition) {
    this.populationDigit = definition?.populationDigit ?? null;
    this.economicsFromDefinition = definition?.economics ?? null;
    this.cultureFromDefinition = definition?.culture ?? null;
  }

  setOrbit(star, orbitNumber) {
    this.orbit = orbitNumber;
    if (star.hzco < 1 || orbitNumber < 1)
      this.effectiveHZCODeviation = (orbitNumber - star.hzco) / Math.min(star.hzco, orbitNumber);
    else this.effectiveHZCODeviation = orbitNumber - star.hzco;
    this.hzcoDeviation = orbitNumber - star.hzco;
  }

  get jumpShadow() {
    return 100 * this.diameter;
  }

  safeJumpTime(mDrive) {
    if (this.diameter) return travelTime(this.diameter, mDrive, true);
    else return '0m';
  }

  get au() {
    return orbitToAU(this.orbit);
  }
}

module.exports = StellarObject;
