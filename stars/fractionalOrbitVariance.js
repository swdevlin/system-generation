const { randomInt } = require('../dice');

// WBH 26, Fractional Orbit#s. For Orbit# 1 and above, a linear variance is simulated with
// a d10 (with 0 = 10) divided by 10 and added to Orbit# - 0.5, e.g. Orbit# 2 becomes
// Orbit# 1.5 + d10/10. The offset therefore runs from -0.4 to +0.5, never -0.5.
//
// Orbit# 0 is excluded: WBH 26 treats it separately because 0 is the minimum value, and
// the Stellar Orbit# Ranges table (WBH 27) maps a Close result of 0 straight to Orbit# 0.5.
const fractionalOrbitVariance = () => {
  return randomInt(1, 10) / 10 - 0.5;
};

module.exports = fractionalOrbitVariance;
