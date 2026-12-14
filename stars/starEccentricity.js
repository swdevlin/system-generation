const { eccentricity } = require('../utils');

// WBH 27, Eccentricity Values. Rolls the eccentricity of a non-primary star's orbit.
//
// DMs, all of which apply to the first roll only:
//   DM+2  star eccentricities
//   DM+1  for each star an object directly orbits beyond the first
//   DM-1  for all Orbit#s below 1.0 if system age is greater than 1 Gyr
//
// starsOrbited is the number of stars inside the orbit being rolled for: 1 for a companion
// (its parent alone), and for a Close, Near or Far star the primary plus the primary's
// companion plus any interior secondaries and their companions.
const starEccentricity = ({ starsOrbited = 1, orbit = 0, systemAge = 0 } = {}) => {
  let dm = 2;

  if (starsOrbited > 1) dm += starsOrbited - 1;
  if (orbit < 1.0 && systemAge > 1) dm -= 1;

  return eccentricity(dm);
};

module.exports.starEccentricity = starEccentricity;
