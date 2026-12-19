'use strict';

const StarportGenerator = require('../starport/StarportGenerator');

const assignNativeSophontStarport = (planet) => StarportGenerator.assignNative(planet);
const determineStarport = (planet) => StarportGenerator.rollClass(planet);
const determineBases = (starPort) => StarportGenerator.rollBases(starPort);
const starportDMs = (planet) => StarportGenerator.classDMs(planet);

module.exports = {
  assignNativeSophontStarport,
  determineStarport,
  determineBases,
  starportDMs,
};
