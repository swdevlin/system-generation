const { ORBIT_TYPES } = require('../utils');
const { d6 } = require('../dice');
const { multiStarClassification } = require('./determineStarClassification');
const fractionalOrbitVariance = require('./fractionalOrbitVariance');
const { starEccentricity } = require('./starEccentricity');
const Star = require('./star');

// WBH 27, Stellar Orbit# Ranges: a Close secondary sits at Orbit# 1D-1, with a result of 0
// treated as Orbit# 0.5. Note that WBH 23 forbids Close secondaries for Class Ia, Ib, II
// and III primaries - see Star.allowsCloseSecondary, which the caller checks.
const generateCloseSecondary = ({
  star,
  unusualChance,
  classification,
  realisticStarDistribution,
}) => {
  if (!classification)
    classification = multiStarClassification({
      unusualChance: unusualChance,
      primary: star,
      orbitType: ORBIT_TYPES.CLOSE,
      realisticStarDistribution,
    });

  const secondary = new Star(classification, ORBIT_TYPES.CLOSE);

  secondary.orbit = d6() - 1;
  // Orbit# 0 is the table's special case and takes no fractional variance of its own.
  if (secondary.orbit === 0) secondary.orbit = 0.5;
  else secondary.orbit += fractionalOrbitVariance();

  secondary.eccentricity = starEccentricity({
    starsOrbited: star.interiorStars(secondary.orbit).length,
    orbit: secondary.orbit,
    systemAge: star.age,
  });

  return secondary;
};

module.exports = generateCloseSecondary;
