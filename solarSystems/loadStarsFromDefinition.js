const { determineStarClassification } = require('../stars/determineStarClassification');
const Star = require('../stars/star');
const { ORBIT_TYPES } = require('../utils');
const predefinedClassification = require('../stars/predefinedClassification');
const starFromDefinition = require('../stars/starFromDefinition');
const generateCloseSecondary = require('../stars/generateCloseSecondary');
const generateNearSecondary = require('../stars/generateNearSecondary');
const generateFarSecondary = require('../stars/generateFarSecondary');
const CompanionStarGenerator = require('../stars/CompanionStarGenerator');
const assignStars = require('./assignStars');

const SECONDARIES = [
  { key: 'close', generate: generateCloseSecondary },
  { key: 'near', generate: generateNearSecondary },
  { key: 'far', generate: generateFarSecondary },
];

const loadStarsFromDefinition = ({
  definition,
  solarSystem,
  unusualChance,
  realisticStarDistribution,
}) => {
  // With no primary defined there is nothing to load, so roll the whole system instead.
  if (!definition.primary) {
    assignStars({ solarSystem, unusualChance, realisticStarDistribution });
    return;
  }

  const companions = new CompanionStarGenerator({ unusualChance, realisticStarDistribution });

  let primary;
  if (definition.primary.type) {
    primary = starFromDefinition(definition.primary, ORBIT_TYPES.PRIMARY, unusualChance);
  } else {
    primary = new Star(
      determineStarClassification({ unusualChance, realisticStarDistribution }),
      ORBIT_TYPES.PRIMARY
    );
    if (definition.primary.companion) companions.generate(primary, definition.primary.companion);
  }
  solarSystem.addPrimary(primary);

  for (const { key, generate } of SECONDARIES) {
    const secondaryDefinition = definition.primary[key];
    if (!secondaryDefinition) continue;

    const star = generate({
      star: solarSystem.primaryStar,
      unusualChance,
      realisticStarDistribution,
      classification: secondaryDefinition.type
        ? predefinedClassification(secondaryDefinition)
        : null,
    });
    if (secondaryDefinition.companion) companions.generate(star, secondaryDefinition.companion);

    solarSystem.addStar(star);
  }
};

module.exports = loadStarsFromDefinition;
