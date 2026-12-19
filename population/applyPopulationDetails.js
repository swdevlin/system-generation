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
const { assignCensus } = require('./assignCensus');

const applyPopulationDetails = (star, planet, starSystem) => {
  assignCensus(planet.population, planet.populationDigit);
  assignConcentrationRating(star, planet);
  assignUrbanizationPercentage(planet);
  assignMajorCities(planet);
  assignCulture(planet);
  assignGovernmentDetails(planet);
  assignEconomics(starSystem, planet);
  // A posted world comes with no mainWorld to compare against, and is taken to be it.
  const { mainWorld } = starSystem;
  StarportCapacityGenerator.assign(planet, {
    isSecondary: Boolean(mainWorld) && mainWorld !== planet,
  });
  assignLawDetails(planet);
  TechLevelGenerator.computeTechLevelDetails(planet);
};

module.exports = { applyPopulationDetails };
