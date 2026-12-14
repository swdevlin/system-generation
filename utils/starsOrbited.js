// WBH 27 - the number of stars a body in a star orbit directly orbits, which drives the
// "for each star an object directly orbits beyond the first" eccentricity DM.
//
// Star.interiorStars gives the exact figure: the star itself, its companion, and any
// secondary inside the orbit along with that secondary's companion. Call this before the
// body joins the star's stellarObjects, or it will count itself. Some callers hand us a
// lighter star-like object instead, so fall back to the star and its companion.
const starsOrbited = (star, orbit) => {
  if (!star) return 1;
  if (typeof star.interiorStars === 'function') return star.interiorStars(orbit).length;

  return 1 + (star.companion ? 1 : 0);
};

module.exports = starsOrbited;
