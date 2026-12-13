const {STELLAR_TYPES, isNonBrownDwarfAnomaly} = require("../utils");
const { StellarTable } = require('./StellarTable');

// WBH 17: Star Mass and Temperature by Class, Temperature column
const TEMPERATURE = {
  'O0': 50000,
  'O5': 40000,
  'B0': 30000,
  'B5': 15000,
  'A0': 10000,
  'A5': 8000,
  'F0': 7500,
  'F5': 6500,
  'G0': 6000,
  'G5': 5600,
  'K0': 5200,
  'K5': 4400,
  'M0': 3700,
  'M5': 3000,
  'M9': 2400,
  'L0': 2400,
  'L5': 1850,
  'T0': 1300,
  'T5': 900,
  'Y0': 550,
  'Y5': 300,
}

// WBH 17: "Actual temperature values can be extrapolated from the table below
// but should not be varied outside the range for that stellar subtype."
// One value per row, so this table is not indexed by luminosity class.
const temperatureTable = new StellarTable('temperature', TEMPERATURE, {
  byClass: false,
  precision: 0,
});

const starTemperature = (star) => {
  if (star.stellarType === STELLAR_TYPES.WhiteDwarf || star.stellarType === STELLAR_TYPES.NeutronStar) {
    if (star.mass < 0.1)
      return 100000;
    else if (star.mass < 0.5)
      return 25000;
    else if (star.mass < 1)
      return 10000;
    else if (star.mass < 1.5)
      return 8000;
    else if (star.mass < 2.5)
      return 7000;
    else if (star.mass < 5)
      return 5500;
    else if (star.mass < 10)
      return 5000;
    else if (star.mass < 13)
      return 4000;
    else
      return 3800;
  } else if (isNonBrownDwarfAnomaly(star)) {
    return null;
  } else
    // WBH 17: interpolate between the table rows rather than snapping to one.
    return temperatureTable.valueFor(star.stellarType, star.subtype, star.stellarClass);
}

module.exports = starTemperature;
