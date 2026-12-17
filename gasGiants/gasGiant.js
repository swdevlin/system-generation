const { ORBIT_TYPES, EARTH_DIAMETER, isBrownDwarf, isPostStellar, toHex } = require('../utils');
const StellarObject = require('../stellarObject');
const { twoD6, d6 } = require('../dice');
const densityIndexDM = require('../utils/densityIndexDM');
const SolarDayGenerator = require('../solarDay/SolarDayGenerator');

class GasGiant extends StellarObject {
  constructor(code, diameter, mass, orbit) {
    super();
    this.code = code;
    this.diameter = diameter;
    this.mass = mass;
    this.orbit = orbit;
    this.moons = [];
    this.rings = [];
    this.hasRing = false;
    this.orbitType = ORBIT_TYPES.GAS_GIANT;
    this.trojanOffset = null;
    this.axialTilt = 0;
    // WBH 103 - derived from the rotation and the period by SolarDayGenerator, which is
    // the only writer. A body that never reaches it has no rotation to measure.
    this.solarDay = null;
    this.solarDayType = SolarDayGenerator.NO_ROTATION;
  }

  // WBH 55 - the diameter as a factor of Terra's diameter, which is what the sizing table
  // rolls and what the size code is written from. The stored diameter is that roll times
  // EARTH_DIAMETER, so dividing it back is exact.
  get diameterInEarths() {
    if (!this.diameter) return 0;
    return Math.round(this.diameter / EARTH_DIAMETER);
  }

  // WBH 55/56 - the modified SAH notation the book records gas giants with: the size code
  // followed by the diameter in Terran units, in hex. The worked example prints GLE, GLC,
  // GMB and GS4.
  get sizeCode() {
    return `${this.code}${toHex(this.diameterInEarths)}`;
  }
}

// WBH 37, Gas Giant Quantity. The existence check comes first: the handbook offers either
// 2D with gas giants absent on 10+, or 1D with them present on a 2+. We use the 1D method
// (see README.md).
const gasGiantQuantity = (solarSystem, densityIndex) => {
  if (d6() === 1) return 0;

  const roll = twoD6() + quantityDM(solarSystem, densityIndex);

  if (roll <= 4) return 1;
  if (roll <= 6) return 2;
  if (roll <= 8) return 3;
  if (roll <= 11) return 4;
  if (roll <= 12) return 5;
  return 6;
};

// Counts every post-stellar object in the system, companions included. WBH 37 asks for the
// total "including primary star".
const postStellarCount = (solarSystem) => {
  let count = 0;

  for (const star of solarSystem.stars) {
    if (isPostStellar(star.stellarType)) count++;
    if (star.companion && isPostStellar(star.companion.stellarType)) count++;
  }

  return count;
};

// WBH 37 - the Gas Giant Quantity DMs. These are a table, so they accumulate.
const quantityDM = (solarSystem, densityIndex) => {
  const primary = solarSystem.primaryStar;
  let dm = 0;

  if (solarSystem.starCount === 1 && primary.stellarClass === 'V') dm += 1;
  if (isBrownDwarf(primary.stellarType)) dm -= 2;
  if (isPostStellar(primary.stellarType)) dm -= 2;

  dm -= postStellarCount(solarSystem);

  if (solarSystem.starCount >= 4) dm -= 1;

  // Not a handbook DM. See utils/densityIndexDM.js and README.md.
  dm += densityIndexDM(densityIndex);

  return dm;
};

module.exports = {
  GasGiant,
  gasGiantQuantity,
};
