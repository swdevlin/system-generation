const { d6 } = require('../dice');
const {
  isIndustrial,
  isRich,
  isAgricultural,
  isNonAgricultural,
} = require('../economics/assignTradeCodes');
const TechLevelGenerator = require('../techLevel/TechLevelGenerator');

// WBH 151
const concentrationRatingDMs = (planet) => {
  let dm = 0;

  if (planet.size === 1) dm += 2;
  else if (planet.size >= 2 && planet.size <= 3) dm += 1;

  if (planet.twilightZone) dm += 2;

  // Minimal sustainable TL (WBH 175). It is 0 on a native sophont's world: they are adapted
  // to their environment, so it does not crowd them together.
  const minimalTL = TechLevelGenerator.environmentMinTechLevel(planet);
  if (minimalTL >= 8) dm += 3;
  else if (minimalTL >= 3) dm += 1;

  if (planet.population.code === 8) dm -= 1;
  else if (planet.population.code >= 9) dm -= 2;

  if (planet.government.code === 7) dm -= 2;

  // Tech Level
  if (planet.techLevel.code >= 0 && planet.techLevel.code <= 1) dm -= 2;
  else if (planet.techLevel.code >= 2 && planet.techLevel.code <= 3) dm -= 1;
  else if (planet.techLevel.code >= 4 && planet.techLevel.code <= 9) dm += 1;

  if (isAgricultural(planet)) dm -= 2;

  if (isIndustrial(planet)) dm += 1;

  if (isNonAgricultural(planet)) dm -= 1;

  if (isRich(planet)) dm += 1;

  return dm;
};

const assignConcentrationRating = (star, planet) => {
  let roll = d6();

  if (roll > planet.population.code) {
    planet.population.concentrationRating = 9;
  } else {
    roll = d6() + concentrationRatingDMs(planet);

    // WBH 151 - "Worlds with a Population code of 9 or more have a minimum PCR of 1"
    const minimum = planet.population.code >= 9 ? 1 : 0;
    planet.population.concentrationRating = Math.min(9, Math.max(minimum, roll));
  }
};

module.exports = {
  assignConcentrationRating,
  concentrationRatingDMs,
};
