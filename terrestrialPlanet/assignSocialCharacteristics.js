const {twoD6} = require("../dice");
const {assignNativeSophontStarport} = require("./assignStarport");
const TechLevelGenerator = require("../techLevel/TechLevelGenerator");
const assignPopulation = require("../population/assignPopulation");
const {assignTradeCodes} = require("../economics/assignTradeCodes");
const { rollGovernmentCode } = require("../government/rollGovernmentCode");

const assignSocialCharacteristics = (star, planet, {
  maxNativeSophontTechLevel = 15,
  nativeTech = true,
  allowCaptiveGovernment = true,
  governmentTypes,
} = {}) => {
  // A planet built from a definition UWP already has its starport, population,
  // government, law level and tech level stated by the author. A native
  // sophont may still arise there, but it must not rewrite that profile --
  // the same reason assignMainWorldSocialCharacteristics declines to.
  if (planet.fromUWP) return;

  console.log('  assigning social characteristics');
  assignPopulation(star, planet);

  planet.government.code = rollGovernmentCode(planet.population.code, {
    allowCaptiveGovernment,
    governmentTypes,
  });

  // todo: flesh out government

  planet.lawLevel.code = Math.max(twoD6() - 7 + planet.government.code, 0);
  // todo: flesh out law level

  if (nativeTech) {
    TechLevelGenerator.computeNativeTechLevel(star, planet, { max: maxNativeSophontTechLevel });
  } else {
    TechLevelGenerator.computeTechLevel(planet, {
      max: maxNativeSophontTechLevel,
      starportPending: true,
    });
  }

  assignNativeSophontStarport(planet);

  assignTradeCodes(planet);
}

module.exports = assignSocialCharacteristics;
