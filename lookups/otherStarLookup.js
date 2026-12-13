const {twoD6, percentageChance} = require("../dice");

const otherStarLookup = ({primary, unusualChance}) => {
  const dm = primary.stellarClass === 'III' || primary.stellarClass === 'IV' ? -1 : 0

  const roll = twoD6() + dm;

  if (roll <= 2) {
    // Guard the chance itself: percentageChance(undefined) is a 50/50 coin flip rather
    // than 'never', which would turn an unset unusualChance into half of all 2s.
    if (unusualChance && percentageChance(unusualChance))
      return 'NS';
    else
      return 'D';
  } else if (roll <= 7)
    return 'D';
  else
    return 'BD';
}

module.exports = otherStarLookup;
