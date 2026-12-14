// WBH 55, Significant Moon Quantity. Any of the listed conditions gives a DM-1 per dice,
// but the book caps it: "Only one DM can apply regardless of the number of conditions
// applying to a planet." The return value is that count of DMs - 0 or 1 - which the caller
// multiplies by the number of dice it is rolling.
//
// 'Adjacent' means the orbital slot lies within the spread distance of the unavailability
// zone in question.
const moonQuantityDM = (star, body) => {
  if (body.orbit < 1.0) return 1;
  if (star.orbitAdjacentToUnavailabilityZone(body.orbit)) return 1;
  if (star.orbitAdjacentToOuterMostUnavailability(body.orbit)) return 1;

  return 0;
};

module.exports = moonQuantityDM;
