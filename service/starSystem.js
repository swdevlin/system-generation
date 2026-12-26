const express = require('express');
const router = express.Router();
const toJSON = require("../utils/toJSON");
const generateStarSystem = require("../solarSystems/generateStarSystem");
const NationMultipliers = require('../balkanisation/NationMultipliers');
const { hasEmptyGovernmentTypes } = require('./validateGovernmentTypes');
const { stellarTidalLockingError } = require('./validateStellarTidalLocking');
const { socialDefinitionError } = require('./validateSocialDefinition');

router.post('/', (req, res) => {
    const { subsector, ...definition } = req.body;

    if (hasEmptyGovernmentTypes(definition) || hasEmptyGovernmentTypes(subsector)) {
        return res.status(400).json({ error: 'governmentTypes must not be an empty array' });
    }

    const tidalLockingError =
        stellarTidalLockingError(definition, 'body') ||
        stellarTidalLockingError(subsector, 'subsector');
    if (tidalLockingError) {
        return res.status(400).json({ error: tidalLockingError });
    }

    const socialError = socialDefinitionError(definition, 'body');
    if (socialError) {
        return res.status(400).json({ error: socialError });
    }

    const starSystem = generateStarSystem(definition, subsector, undefined, undefined, {
        nationMultipliers: NationMultipliers.fromHeaders(req.headers),
    });

    const tenant = req.tenantId;
    req.logger.info(`Generated StarSystem`, { tenant });
    res.json(toJSON(starSystem));
});

module.exports = router;
