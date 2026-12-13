const StellarClassification = require('./StellarClassification');
const specialStarTypeLookup = require('../lookups/specialStarTypeLookup');
const hotStarLookup = require('../lookups/hotStarLookup');
const starTypeLookup = require('../lookups/starTypeLookup');
const { d6, percentageChance } = require('../dice');
const { ORBIT_TYPES, isHotter, TYPES_BY_TEMP, STELLAR_TYPES, isBrownDwarf } = require('../utils');
const companionStarLookup = require('../lookups/companionStarLookup');
const secondaryStarLookup = require('../lookups/secondaryStarLookup');
const makeCooler = require('./makeCooler');
const unusualStarLookup = require('../lookups/unusualStarLookup');
const subtypeLookup = require('../lookups/subtypeLookup');
const postStellarLookup = require('../lookups/postStellarLookup');

const primaryStarClassification = ({ unusualChance, realisticStarDistribution }) => {
  let classification = new StellarClassification();

  const type = starTypeLookup({ dm: 0, realisticDistribution: realisticStarDistribution });

  if (type === 'special') {
    if (unusualChance && percentageChance(unusualChance)) classification = unusualStarLookup();
    else classification = specialStarTypeLookup();
  } else if (type === 'hot')
    classification.stellarType = hotStarLookup({ stellarClass: classification.stellarClass });
  else classification.stellarType = type;

  if (!classification.isAnomaly && !classification.stellarClass && !classification.isBrownDwarf)
    classification.stellarClass = 'V';

  classification.subtype = subtypeLookup({
    isPrimary: true,
    stellarType: classification.stellarType,
    stellarClass: classification.stellarClass,
  });

  return classification;
};

const multiStarClassification = ({
  primary,
  unusualChance,
  orbitType,
  realisticStarDistribution,
}) => {
  let classification = new StellarClassification();
  let type;
  if (isBrownDwarf(primary.stellarType)) {
    type = 'Sibling';
  } else if (
    [
      STELLAR_TYPES.NeutronStar,
      STELLAR_TYPES.WhiteDwarf,
      STELLAR_TYPES.Pulsar,
      STELLAR_TYPES.BlackHole,
    ].includes(primary.stellarType)
  ) {
    type = postStellarLookup({ primary: primary, unusualChance: unusualChance });
  } else if (orbitType === ORBIT_TYPES.COMPANION) {
    type = companionStarLookup({ primary: primary, unusualChance: unusualChance });
  } else {
    type = secondaryStarLookup({ primary: primary, unusualChance: unusualChance });
  }

  if (type === 'Random') {
    classification = primaryStarClassification({ unusualChance, realisticStarDistribution });
    if (isHotter(classification, primary)) {
      type = 'Lesser';
      classification = new StellarClassification();
    }
  }

  if (type === 'Lesser') {
    if (primary.stellarType === STELLAR_TYPES.BlackHole)
      classification.stellarType = STELLAR_TYPES.NeutronStar;
    else if (primary.stellarType === STELLAR_TYPES.NeutronStar)
      classification.stellarType = STELLAR_TYPES.WhiteDwarf;
    else if (primary.stellarType === STELLAR_TYPES.Pulsar)
      classification.stellarType = STELLAR_TYPES.WhiteDwarf;
    else if (primary.stellarType === STELLAR_TYPES.WhiteDwarf)
      classification.stellarType = STELLAR_TYPES.BrownDwarf;
    else classification = makeCooler(primary);
  } else if (type === 'Sibling') {
    // WBH 29 - a sibling is slightly cooler than its parent: shift the subtype 1D toward
    // the cool end, carrying into the next cooler type past subtype 9, e.g. a sibling of a
    // G8 V rolling a 3 is a K1 V, not a 'G11 V'.
    classification.stellarType = primary.stellarType;
    classification.stellarClass = primary.stellarClass;
    if (classification.stellarType === 'M' && classification.stellarClass === 'IV')
      classification.stellarClass = 'III';

    if (primary.subtype !== null) {
      if (primary.stellarType === 'Y') classification.subtype = Math.min(9, primary.subtype + 1);
      else if (primary.stellarType === 'M')
        // M has no cooler fusing type to carry into - TYPES_BY_TEMP puts the post-stellar
        // 'D' next, which is not a temperature step - so an M sibling clamps at M9.
        classification.subtype = Math.min(9, primary.subtype + d6());
      else {
        classification.subtype = primary.subtype + d6();

        if (classification.subtype > 9) {
          classification.subtype -= 10;
          classification.stellarType =
            TYPES_BY_TEMP[TYPES_BY_TEMP.indexOf(classification.stellarType) + 1];
          if (
            classification.stellarClass === 'VI' &&
            ['A', 'F'].includes(classification.stellarType)
          ) {
            classification.stellarType = 'G';
          } else if (
            classification.stellarClass === 'IV' &&
            ((classification.stellarType === 'K' && classification.subtype >= 5) ||
              classification.stellarType === 'M')
          )
            classification.stellarClass = 'V';
        }
      }
    }
  } else if (type === STELLAR_TYPES.BrownDwarf) {
    classification.stellarType = STELLAR_TYPES.BrownDwarf;
  } else if (type === STELLAR_TYPES.WhiteDwarf) {
    classification.stellarType = STELLAR_TYPES.WhiteDwarf;
  } else if (type === STELLAR_TYPES.NeutronStar) {
    classification.stellarType = STELLAR_TYPES.NeutronStar;
  } else if (type === 'Twin') {
    classification.stellarType = primary.stellarType;
    classification.stellarClass = primary.stellarClass;
    classification.subtype = primary.subtype;
  }

  if (primary.isProtostar) classification.isProtostar = true;

  return classification;
};

const determineStarClassification = ({
  unusualChance,
  primary,
  orbitType,
  realisticStarDistribution,
}) => {
  if (!primary)
    return primaryStarClassification({ unusualChance: unusualChance, realisticStarDistribution });
  else
    return multiStarClassification({
      primary: primary,
      unusualChance: unusualChance,
      orbitType: orbitType,
      realisticStarDistribution,
    });
};

module.exports = {
  determineStarClassification: determineStarClassification,
  primaryStarClassification: primaryStarClassification,
  multiStarClassification: multiStarClassification,
};
