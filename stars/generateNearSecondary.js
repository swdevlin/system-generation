const { ORBIT_TYPES } = require('../utils');
const { d6 } = require('../dice');
const { multiStarClassification } = require('./determineStarClassification');
const fractionalOrbitVariance = require('./fractionalOrbitVariance');
const { starEccentricity } = require('./starEccentricity');
const Star = require('./star');

// WBH 27, Stellar Orbit# Ranges: a Near secondary sits at Orbit# 1D+5.
const generateNearSecondary = ({
  star,
  unusualChance,
  classification,
  realisticStarDistribution,
}) => {
  if (!classification)
    classification = multiStarClassification({
      unusualChance: unusualChance,
      primary: star,
      orbitType: ORBIT_TYPES.NEAR,
      realisticStarDistribution,
    });

  const secondary = new Star(classification, ORBIT_TYPES.NEAR);

  secondary.orbit = d6() + 5 + fractionalOrbitVariance();

  secondary.eccentricity = starEccentricity({
    starsOrbited: star.interiorStars(secondary.orbit).length,
    orbit: secondary.orbit,
    systemAge: star.age,
  });

  return secondary;
};

module.exports = generateNearSecondary;
