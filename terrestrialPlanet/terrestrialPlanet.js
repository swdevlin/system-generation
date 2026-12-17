const {ORBIT_TYPES, toHex, deconstructUWP} = require("../utils");
const StellarObject = require("../stellarObject");
const Atmosphere = require("../atmosphere/Atmosphere");
const {determineTaint} = require("../atmosphere/taint");
const Population = require("../population/Population");
const Government = require("../government/Government");
const LawLevel = require("../lawLevel/LawLevel");
const TechLevel = require("../techLevel/TechLevel");
const {randomInt} = require("../dice");
const Hydrographics = require("../hydrographics/Hydrographics");
const SolarDayGenerator = require("../solarDay/SolarDayGenerator");

const SIZE_STEP = 1600;
class TerrestrialPlanet extends StellarObject {
  constructor(size, orbit, uwp) {
    super();

    this.sizeVariance = randomInt(SIZE_STEP/2 - SIZE_STEP, SIZE_STEP + SIZE_STEP/2);
    const components = uwp ? deconstructUWP(uwp) : null;
    this.fromUWP = components !== null;
    this.size = components ? components.size : size;
    this.orbit = orbit;
    if (orbit)
      this.period = 0;
    this.composition = '';
    this.trojanOffset = null;
    this.axialTilt = 0;
    this.moons = [];
    this.rings = [];
    this.biomassRating = 0;
    this.biocomplexityCode = 0;
    this.biodiversityRating = 0;
    this.compatibilityRating = 0;
    this.resourceRating = 2;
    this.hasRing = false;
    this.orbitType = ORBIT_TYPES.TERRESTRIAL;
    this.atmosphere = new Atmosphere();
    if (components) {
      this.atmosphere.code = components.atmosphere;
      if ([2,4,7,9].includes(components.atmosphere))
        this.atmosphere.taint = determineTaint(this.atmosphere);
      // todo: 10+
    }
    this.hydrographics = new Hydrographics(components ? components.hydrographics : null);
    this.population = new Population();
    this.population.code = components ? components.population : 0;
    this.government = new Government();
    this.government.code = components ? components.government : 0;
    this.lawLevel = new LawLevel();
    this.lawLevel.code = components ? components.lawLevel : 0;
    this.starPort = components ? components.starPort : 'X';
    this.techLevel = new TechLevel();
    this.techLevel.code = components ? components.techLevel : 0;
    this.tradeCodes = [];
    this.albedo = 0;
    // WBH 103 - derived from the rotation and the period by SolarDayGenerator, which is
    // the only writer. A body that never reaches it has no rotation to measure.
    this.solarDay = null;
    this.solarDayType = SolarDayGenerator.NO_ROTATION;
  }

  get uwp() {
    return `${this.starPort}${toHex(this.size)}${toHex(this.atmosphere.code)}${toHex(this.hydrographics.code)}${toHex(this.population.code)}${toHex(this.government.code)}${toHex(this.lawLevel.code)}-${toHex(this.techLevel.code)}`;
  }

  get diameter() {
    const sizeStep = 1600;
    if (this.size === 0)
      return 0;
    else if (this.size === 'R')
      return 0;
    else if (this.size === 'S')
      return 600 + this.sizeVariance / 4;
    else
      return this.size * sizeStep + this.sizeVariance;
  }

  get gravity() {
    return this.density * this.diameter / 12756;
  }

  get mass() {
    return this.density * (this.diameter / 12756)**3;
  }

  get escapeVelocity() {
    const v = Math.sqrt(this.mass / (this.diameter/12756)) * 11186;
    return v / 1000;
  }

}

module.exports = TerrestrialPlanet;
