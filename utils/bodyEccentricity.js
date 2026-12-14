const eccentricity = require('./eccentricity');

// WBH 27, Eccentricity Values. Rolls the eccentricity of a planet, planetoid belt or gas
// giant. Stars use starEccentricity instead, which adds the DM+2 that only they get.
//
// DMs, all of which apply to the first roll only:
//   DM+1  for each star an object directly orbits beyond the first
//   DM-1  for all Orbit#s below 1.0 if system age is greater than 1 Gyr
//
// The book's remaining DM, DM+1 for a significant body in an asteroid or planetoid belt,
// belongs to the belt's own bodies rather than to a body in a star orbit.
//
// starsOrbited is the number of stars inside the orbit being rolled for: 1 around a lone
// star, 2 for a body orbiting a star and its companion, and so on.
const bodyEccentricity = ({ starsOrbited = 1, orbit = 0, systemAge = 0 } = {}) => {
  let dm = 0;

  if (starsOrbited > 1) dm += starsOrbited - 1;
  if (orbit < 1.0 && systemAge > 1) dm -= 1;

  return eccentricity(dm);
};

module.exports = bodyEccentricity;
