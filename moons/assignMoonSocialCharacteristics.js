const { twoD6 } = require('../dice');
const assignPopulation = require('../population/assignPopulation');
const { assignNativeSophontStarport } = require('../terrestrialPlanet/assignStarport');
const TechLevelGenerator = require('../techLevel/TechLevelGenerator');
const { assignTradeCodes } = require('../economics/assignTradeCodes');
const { rollGovernmentCode } = require('../government/rollGovernmentCode');

const assignMoonSocialCharacteristics = (star, moon, {
  maxNativeSophontTechLevel = 15,
  nativeTech = true,
  allowCaptiveGovernment = true,
  governmentTypes,
} = {}) => {
  // As for planets: a moon built from a definition UWP keeps the profile the
  // author gave it, even when the native sophont roll succeeds.
  if (moon.fromUWP) return;

  assignPopulation(star, moon);

  moon.government.code = rollGovernmentCode(moon.population.code, {
    allowCaptiveGovernment,
    governmentTypes,
  });

  moon.lawLevel.code = Math.max(twoD6() - 7 + moon.government.code, 0);

  if (nativeTech) {
    TechLevelGenerator.computeNativeTechLevel(star, moon, { max: maxNativeSophontTechLevel });
  } else {
    TechLevelGenerator.computeTechLevel(moon, {
      max: maxNativeSophontTechLevel,
      starportPending: true,
    });
  }

  assignNativeSophontStarport(moon);
  assignTradeCodes(moon);
};

module.exports = assignMoonSocialCharacteristics;
