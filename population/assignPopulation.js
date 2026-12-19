const PopulationGenerator = require('./PopulationGenerator');
const { assignConcentrationRating } = require('./assignConcentrationRating');

const assignPopulation = (star, planet) => {
  planet.population.code = PopulationGenerator.rollCode(planet);
  assignConcentrationRating(star, planet);
};

module.exports = assignPopulation;
