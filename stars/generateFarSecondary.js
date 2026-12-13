const { ORBIT_TYPES } = require('../utils');
const { d6 } = require('../dice');
const { multiStarClassification } = require('./determineStarClassification');
const fractionalOrbitVariance = require('./fractionalOrbitVariance');
const { starEccentricity } = require('./starEccentricity');
const Star = require('./star');

// WBH 27, Stellar Orbit# Ranges: a Far secondary sits at Orbit# 1D+11.
const generateFarSecondary = ({
  star,
  unusualChance,
  classification,
  realisticStarDistribution,
}) => {
  if (!classification)
    classification = multiStarClassification({
      unusualChance: unusualChance,
      primary: star,
      orbitType: ORBIT_TYPES.FAR,
      realisticStarDistribution,
    });

  const secondary = new Star(classification, ORBIT_TYPES.FAR);

  secondary.orbit = d6() + 11 + fractionalOrbitVariance();

  secondary.eccentricity = starEccentricity({
    starsOrbited: star.interiorStars(secondary.orbit).length,
    orbit: secondary.orbit,
    systemAge: star.age,
  });

  return secondary;
};

module.exports = generateFarSecondary;
