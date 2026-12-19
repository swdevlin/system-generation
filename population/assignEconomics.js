'use strict';

const EconomicsGenerator = require('../economics/EconomicsGenerator');

const assignEconomics = (starSystem, planet) => EconomicsGenerator.assign(starSystem, planet);

module.exports = { assignEconomics };
