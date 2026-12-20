'use strict';

const express = require('express');
const router = express.Router();
const { assignCulture } = require('../population/assignCulture');
const { assignGovernmentDetails } = require('../government/assignGovernmentDetails');
const BalkanisationGenerator = require('../balkanisation/BalkanisationGenerator');

// The starport classes, then the spaceport classes a secondary world can have. Only the
// former carry a culture DM.
const VALID_STARPORTS = ['A', 'B', 'C', 'D', 'E', 'X', 'F', 'G', 'H', 'Y'];

function validateRequest(req, res, next) {
  const { planet } = req.body;

  if (!planet || typeof planet !== 'object' || Array.isArray(planet))
    return res.status(400).json({ error: 'planet is required and must be an object' });

  if (!planet.population || typeof planet.population !== 'object')
    return res.status(400).json({ error: 'planet.population is required and must be an object' });

  if (!Number.isInteger(planet.population.code) || planet.population.code < 0)
    return res.status(400).json({ error: 'planet.population.code must be a non-negative integer' });

  // An unpopulated world never had a concentration rating rolled, and needs none here.
  if (
    planet.population.code > 0 &&
    !planet.population.concentrationRating &&
    planet.population.concentrationRating !== 0
  )
    return res.status(400).json({ error: 'planet.population.concentrationRating is required' });

  if (!planet.government || typeof planet.government !== 'object')
    return res.status(400).json({ error: 'planet.government is required and must be an object' });

  if (!Number.isInteger(planet.government.code) || planet.government.code < 0)
    return res.status(400).json({ error: 'planet.government.code must be a non-negative integer' });

  if (!Number.isInteger(planet.lawLevel?.code) || planet.lawLevel.code < 0)
    return res.status(400).json({ error: 'planet.lawLevel.code must be a non-negative integer' });

  if (!Number.isInteger(planet.techLevel?.code) || planet.techLevel.code < 0)
    return res.status(400).json({ error: 'planet.techLevel.code must be a non-negative integer' });

  // `starPort` is the field every world carries; `starport` is accepted as an alias for
  // callers written against this route's original contract.
  const { starPort, starport } = planet;

  if (starPort !== undefined && starport !== undefined && starPort !== starport)
    return res.status(400).json({ error: 'planet.starPort and planet.starport must agree' });

  if (!VALID_STARPORTS.includes(starPort ?? starport))
    return res
      .status(400)
      .json({ error: `planet.starPort must be one of: ${VALID_STARPORTS.join(', ')}` });

  const balkanisationError = BalkanisationGenerator.cultureInputError(planet);
  if (balkanisationError) return res.status(400).json({ error: balkanisationError });

  next();
}

router.post('/', validateRequest, (req, res) => {
  const { planet } = req.body;

  planet.starPort ??= planet.starport;

  assignCulture(planet);
  // Government details belong to a populated world only, as in applyPopulationDetails.
  // A balkanised world has none of its own (WBH 158): its factions do, and keep them.
  if (BalkanisationGenerator.applies(planet)) {
    if (planet.balkanisation) BalkanisationGenerator.assignCulture(planet);
  } else if (planet.population.code > 0) assignGovernmentDetails(planet);

  req.logger.info('Assigned culture', { tenant: req.tenantId });
  res.json({ planet });
});

module.exports = router;
