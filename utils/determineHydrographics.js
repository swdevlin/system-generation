const HydrographicsGenerator = require('../hydrographics/HydrographicsGenerator');

// WBH 99-100. The rules live in HydrographicsGenerator; this keeps the existing call sites
// and the `hydrographicPercentage` helper working.
const determineHydrographics = (star, planet) =>
  new HydrographicsGenerator().generate(star, planet);

const hydrographicPercentage = (code, size) => HydrographicsGenerator.percentage(code, size);

module.exports = determineHydrographics;
module.exports.hydrographicPercentage = hydrographicPercentage;
