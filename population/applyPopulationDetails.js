'use strict';

const { assignConcentrationRating } = require('./assignConcentrationRating');
const { assignUrbanizationPercentage } = require('./assignUrbanizationPercentage');
const { assignMajorCities } = require('./assignMajorCities');
const { assignCulture } = require('./assignCulture');
const { assignGovernmentDetails } = require('../government/assignGovernmentDetails');
const { assignEconomics } = require('./assignEconomics');
const { assignLawDetails } = require('../lawLevel/assignLawDetails');
const TechLevelGenerator = require('../techLevel/TechLevelGenerator');
const StarportCapacityGenerator = require('../starportCapacity/StarportCapacityGenerator');
const BalkanisationGenerator = require('../balkanisation/BalkanisationGenerator');
const { assignCensus } = require('./assignCensus');

const applyPopulationDetails = (star, planet, starSystem) => {
  assignCensus(planet.population, planet.populationDigit);
  assignConcentrationRating(star, planet);
  assignUrbanizationPercentage(planet);
  assignMajorCities(planet);

  // A world with no one government is shared out before anything that depends on who rules it.
  planet.techLevel.lowCommonTechLevel = null;
  BalkanisationGenerator.assignFactions(planet, {
    allowCaptiveGovernment: starSystem.allowCaptiveGovernment,
    nationMultipliers: starSystem.nationMultipliers,
  });
  const isBalkanised = planet.balkanisation !== null;

  assignCulture(planet);
  if (isBalkanised) {
    BalkanisationGenerator.assignCulture(planet);
    BalkanisationGenerator.assignGovernmentDetails(planet);
  } else assignGovernmentDetails(planet);

  assignEconomics(starSystem, planet);
  if (isBalkanised) {
    BalkanisationGenerator.assignEconomics(planet);
    BalkanisationGenerator.averageWorldEconomics(planet);
  }

  // A posted world comes with no mainWorld to compare against, and is taken to be it.
  const { mainWorld } = starSystem;
  StarportCapacityGenerator.assign(planet, {
    isSecondary: Boolean(mainWorld) && mainWorld !== planet,
  });

  if (isBalkanised) {
    BalkanisationGenerator.assignLawDetails(planet);
    BalkanisationGenerator.assignTechLevelDetails(planet);
    BalkanisationGenerator.copyHostDetailsToWorld(planet);
    return;
  }

  assignLawDetails(planet);
  TechLevelGenerator.computeTechLevelDetails(planet);
};

module.exports = { applyPopulationDetails };
