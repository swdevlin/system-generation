const express = require('express');
const router = express.Router();
const { Random } = require('random-js');
const toJSON = require('../utils/toJSON');
const NationMultipliers = require('../balkanisation/NationMultipliers');
const generateStarSystem = require('../solarSystems/generateStarSystem');
const Populated = require('../solarSystems/populated');
const { hasEmptyGovernmentTypes } = require('./validateGovernmentTypes');
const { stellarTidalLockingErrorIn } = require('./validateStellarTidalLocking');
const { socialDefinitionError } = require('./validateSocialDefinition');

const r = new Random();

const SUBSECTOR_TYPES = {
  DENSE: { chance: 0.6 },
  STANDARD: { chance: 0.5 },
  MODERATE: { chance: 0.4 },
  LOW: { chance: 0.3 },
  SPARSE: { chance: 0.2 },
  MINIMAL: { chance: 0.1 },
  RIFT: { chance: 1 / 36 },
  RIFT_FADE: { chance: 0.02 },
  DEEP_RIFT: { chance: 0.01 },
  EMPTY: { chance: 0.0 },
};

const getPredefined = (subsector, col, row) => {
  if (subsector.systems)
    for (const s of subsector.systems) if (s.x === col && s.y === row) return s;

  if (subsector.required)
    for (const s of subsector.required) if (s.x === col && s.y === row) return s;

  return null;
};

const hasSolarSystem = (subsector) => {
  let chance = parseChance(subsector.type);
  return r.bool(chance);
};

const parseChance = (subsector_type) => {
  return SUBSECTOR_TYPES[subsector_type.toUpperCase()].chance;
};

const coordinate = (col, row) => {
  return ('0' + col).slice(-2) + ('0' + row).slice(-2);
};

router.post('/', (req, res) => {
  const subsector = req.body;

  if (hasEmptyGovernmentTypes(subsector)) {
    return res.status(400).json({ error: 'governmentTypes must not be an empty array' });
  }
  for (const s of [...(subsector.systems ?? []), ...(subsector.required ?? [])]) {
    if (hasEmptyGovernmentTypes(s)) {
      return res.status(400).json({ error: 'governmentTypes must not be an empty array' });
    }
  }

  // Validated up front, root and every explicit hex, so nothing is generated on bad input.
  const stellarTidalLockingError = stellarTidalLockingErrorIn(subsector, {
    systems: subsector.systems,
    required: subsector.required,
  });
  if (stellarTidalLockingError) {
    return res.status(400).json({ error: stellarTidalLockingError });
  }

  for (const list of ['systems', 'required'])
    for (const [i, definition] of (subsector[list] ?? []).entries()) {
      const error = socialDefinitionError(definition, `${list}[${i}]`);
      if (error) return res.status(400).json({ error });
    }

  const nationMultipliers = NationMultipliers.fromHeaders(req.headers);
  const systems = [];

  for (let col = 1; col <= 8; col++)
    for (let row = 1; row <= 10; row++) {
      let hasSystem = false;
      let defined = getPredefined(subsector, col, row);
      if (defined) hasSystem = true;
      else {
        if (subsector.systems?.length) hasSystem = false;
        else if (subsector.exclude?.some((e) => e.x === col && e.y === row)) hasSystem = false;
        else hasSystem = hasSolarSystem(subsector);
      }

      if (!hasSystem) continue;

      if (defined && subsector.populated) {
        const defaultPopulated = new Populated(subsector.populated);
        defined.defaultPopulated = defaultPopulated;
        if (!defined.allegiance) {
          defined.allegiance = defaultPopulated.getAllegiance(row, col)?.allegiance;
        }
      }
      const starSystem = generateStarSystem(defined, subsector, row, col, { nationMultipliers });
      starSystem.coordinates = coordinate(col, row);
      // fs.writeFileSync(`${outputDir}/${solarSystem.coordinates}-map.svg`, solarSystem.systemMap());
      // let asJson = toJSON(solarSystem.primaryStar);
      // asJson.surveyIndex = solarSystem.surveyIndex;
      // asJson.scanPoints = solarSystem.scanPoints;
      // asJson = JSON.stringify(asJson, null, 2);
      // fs.writeFileSync(`${outputDir}/${solarSystem.coordinates}.json`, asJson);
      // fs.writeFileSync(`${outputDir}/${solarSystem.coordinates}-travel.html`, solarSystem.travelGrid());
      // travellerMap.addSystem(solarSystem);
      systems.push(starSystem);
    }

  const tenant = req.tenantId;
  req.logger.info(`Generated subsector`, { tenant });
  res.json(toJSON(systems));
});

module.exports = router;
