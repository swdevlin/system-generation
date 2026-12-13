const { determineStarClassification } = require('../stars/determineStarClassification');
const Star = require('../stars/star');
const { ORBIT_TYPES } = require('../utils');
const { twoD6 } = require('../dice');
const generateCloseSecondary = require('../stars/generateCloseSecondary');
const generateNearSecondary = require('../stars/generateNearSecondary');
const generateFarSecondary = require('../stars/generateFarSecondary');
const CompanionStarGenerator = require('../stars/CompanionStarGenerator');

// WBH 23, Multiple Stars Presence. Close is listed first so that a star already placed
// inside a later orbit class counts toward its period and eccentricity.
const SECONDARY_GENERATORS = [
  { orbitType: ORBIT_TYPES.CLOSE, generate: generateCloseSecondary },
  { orbitType: ORBIT_TYPES.NEAR, generate: generateNearSecondary },
  { orbitType: ORBIT_TYPES.FAR, generate: generateFarSecondary },
];

const assignStars = ({ solarSystem, unusualChance, realisticStarDistribution }) => {
  const classification = determineStarClassification({ unusualChance, realisticStarDistribution });
  const primary = new Star(classification, ORBIT_TYPES.PRIMARY);
  solarSystem.addPrimary(primary);

  const companions = new CompanionStarGenerator({ unusualChance, realisticStarDistribution });

  if (CompanionStarGenerator.isPresent(primary)) companions.generate(primary);

  // WBH 23 - the presence of a Close, Near or Far secondary is modified by the primary.
  const dm = CompanionStarGenerator.presenceDM(primary);

  for (const { orbitType, generate } of SECONDARY_GENERATORS) {
    // WBH 23 - "Stars of class Ia, Ib, II and III cannot have Close secondary stars."
    // The roll itself is skipped, leaving the Near and Far rolls untouched.
    if (orbitType === ORBIT_TYPES.CLOSE && !primary.allowsCloseSecondary) continue;

    if (twoD6() + dm < 10) continue;

    const star = generate({ star: primary, unusualChance, realisticStarDistribution });
    if (CompanionStarGenerator.isPresent(star)) companions.generate(star);
    solarSystem.addStar(star);
  }
};

module.exports = assignStars;
