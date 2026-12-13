const { determineStarClassification } = require('../stars/determineStarClassification');
const Star = require('../stars/star');
const { ORBIT_TYPES } = require('../utils');
const { twoD6 } = require('../dice');
const generateCloseSecondary = require('../stars/generateCloseSecondary');
const generateNearSecondary = require('../stars/generateNearSecondary');
const generateFarSecondary = require('../stars/generateFarSecondary');
const CompanionStarGenerator = require('../stars/CompanionStarGenerator');

const assignStars = ({ solarSystem, unusualChance, realisticStarDistribution }) => {
  const classification = determineStarClassification({ unusualChance, realisticStarDistribution });
  const primary = new Star(classification, ORBIT_TYPES.PRIMARY);
  solarSystem.addPrimary(primary);

  const companions = new CompanionStarGenerator({ unusualChance, realisticStarDistribution });

  if (CompanionStarGenerator.isPresent(primary)) companions.generate(primary);

  // WBH 23 - the presence of a Close, Near or Far secondary is modified by the primary.
  const dm = CompanionStarGenerator.presenceDM(primary);

  const secondaryGenerators = [generateCloseSecondary, generateNearSecondary, generateFarSecondary];
  for (const generateSecondary of secondaryGenerators) {
    if (twoD6() + dm < 10) continue;

    const star = generateSecondary({ star: primary, unusualChance: 0 });
    if (CompanionStarGenerator.isPresent(star)) companions.generate(star);
    solarSystem.addStar(star);
  }
};

module.exports = assignStars;
