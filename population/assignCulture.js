'use strict';

const CultureGenerator = require('./CultureGenerator');

const assignCulture = (planet) => CultureGenerator.assign(planet);

module.exports = { assignCulture };
