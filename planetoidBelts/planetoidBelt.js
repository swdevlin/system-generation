const {ORBIT_TYPES, toHex, deconstructUWP} = require("../utils");
const StellarObject = require("../stellarObject");
const Atmosphere = require("../atmosphere/Atmosphere");
const AtmosphereDensities = require("../atmosphere/AtmosphereDensities");
const Population = require("../population/Population");
const Government = require("../government/Government");
const LawLevel = require("../lawLevel/LawLevel");
const TechLevel = require("../techLevel/TechLevel");
const Hydrographics = require("../hydrographics/Hydrographics");
const SolarDayGenerator = require("../solarDay/SolarDayGenerator");

class PlanetoidBelt extends StellarObject {
  constructor(orbit, uwp) {
    super();
    this.orbit = orbit;
    this.moons = [];
    this.orbitType = ORBIT_TYPES.PLANETOID_BELT;
    this.mType = 0;
    this.sType = 0;
    this.cType = 0;
    this.oType = 0;
    this.span = null;
    this.bulk = null;
    this.resourceRating = null;
    this.significantBodies = [];
    this.tradeCodes = [];
    this.atmosphere = new Atmosphere();
    this.atmosphere.code = 0;
    this.atmosphere.density = AtmosphereDensities.NONE;
    this.hydrographics = Hydrographics.dry();
    // WBH 103 - derived from the rotation and the period by SolarDayGenerator, which is
    // the only writer. A body that never reaches it has no rotation to measure.
    this.solarDay = null;
    this.solarDayType = SolarDayGenerator.NO_ROTATION;
    this.population = new Population();
    this.government = new Government();
    this.lawLevel = new LawLevel();
    this.size = 0;

    // Parse UWP if provided for social characteristics
    if (uwp) {
      const components = deconstructUWP(uwp);
      this.fromUWP = true;
      this.starPort = components.starPort;
      this.population.code = components.population;
      this.government.code = components.government;
      this.lawLevel.code = components.lawLevel;
      this.techLevel = new TechLevel();
      this.techLevel.code = components.techLevel;
    } else {
      this.fromUWP = false;
      this.lawLevel.code = 0;
      this.starPort = 'X';
      this.techLevel = new TechLevel();
    }
  }

  get uwp() {
    return `${this.starPort}${toHex(this.size)}${toHex(this.atmosphere.code)}${toHex(this.hydrographics.code)}${toHex(this.population.code)}${toHex(this.government.code)}${toHex(this.lawLevel.code)}-${toHex(this.techLevel.code)}`;
  }

  addSignificantBody(body) {
    this.significantBodies.push(body);
  }
}

module.exports = PlanetoidBelt;
