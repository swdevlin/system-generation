'use strict';

const express = require('express');
const router = express.Router();
const BalkanisationGenerator = require('../balkanisation/BalkanisationGenerator');
const NationMultipliers = require('../balkanisation/NationMultipliers');
const EconomicsGenerator = require('../economics/EconomicsGenerator');

const VALID_STARPORTS = Object.keys(EconomicsGenerator.PORT_MODIFIERS);
const CODES = ['atmosphere', 'hydrographics', 'population', 'government', 'lawLevel', 'techLevel'];

const isCount = (value) => Number.isInteger(value) && value >= 0;

function validationError({ planet, allowCaptiveGovernment }) {
  if (!planet || typeof planet !== 'object' || Array.isArray(planet))
    return 'planet is required and must be an object';

  for (const field of CODES)
    if (!isCount(planet[field]?.code))
      return `planet.${field}.code must be a non-negative integer`;

  if (!BalkanisationGenerator.applies(planet))
    return 'planet must be populated and have government code 7';

  if (!isCount(planet.size) && planet.size !== 'S')
    return 'planet.size must be a non-negative integer or S';

  const { concentrationRating, censusPopulation, majorCityPopulations } = planet.population;
  if (!isCount(concentrationRating) || concentrationRating > 9)
    return 'planet.population.concentrationRating must be an integer from 0 to 9';
  if (!isCount(censusPopulation) || censusPopulation < 1)
    return 'planet.population.censusPopulation must be a positive integer';
  if (
    majorCityPopulations !== undefined &&
    majorCityPopulations !== null &&
    !(Array.isArray(majorCityPopulations) && majorCityPopulations.every(isCount))
  )
    return 'planet.population.majorCityPopulations must be an array of non-negative integers';

  if (!VALID_STARPORTS.includes(planet.starPort))
    return `planet.starPort must be one of: ${VALID_STARPORTS.join(', ')}`;

  if (allowCaptiveGovernment !== undefined && typeof allowCaptiveGovernment !== 'boolean')
    return 'allowCaptiveGovernment must be a boolean';

  return null;
}

router.post('/', (req, res) => {
  const error = validationError(req.body ?? {});
  if (error) return res.status(400).json({ error });

  const { planet, allowCaptiveGovernment } = req.body;
  const balkanisation = BalkanisationGenerator.generateFor(planet, {
    allowCaptiveGovernment,
    nationMultipliers: NationMultipliers.fromHeaders(req.headers),
  });

  req.logger.info('Generated factions', { tenant: req.tenantId });
  res.json({ balkanisation });
});

module.exports = router;
