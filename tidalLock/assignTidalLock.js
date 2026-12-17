const { ORBIT_TYPES } = require('../utils');
const TidalLockDetermination = require('./TidalLockDetermination');
const TidalLockPass = require('./TidalLockPass');
const StellarTidalLockingPolicy = require('./StellarTidalLockingPolicy');

const SKIP_TYPES = new Set([ORBIT_TYPES.PLANETOID_BELT, ORBIT_TYPES.PLANETOID_BELT_OBJECT]);

const LOCK_TYPES = new Set(['3:2', '1:1']);

const moonOrbitPD = (moon) => moon.satelliteOrbit?.orbit ?? moon.orbit;

const assignTidalLock = (stars, policy = StellarTidalLockingPolicy.unrestricted()) => {
  const deferred = [];

  for (const star of stars) {
    const systemAge = star.age;
    for (const stellarObject of star.stellarObjects) {
      if (stellarObject.orbitType <= ORBIT_TYPES.COMPANION) continue;
      if (SKIP_TYPES.has(stellarObject.orbitType)) continue;

      for (const moon of stellarObject.moons ?? []) {
        if (moon.size === 'S' || moon.size === 'R') continue;
        applyToMoon(moon, stellarObject, star, systemAge);
      }

      const det = applyToBody(stellarObject, star, systemAge, policy);
      if (det.isDeferred) deferred.push({ det, body: stellarObject, star });
    }
  }

  return new TidalLockPass(deferred);
};

// WBH 107 - a planet can only lock to a moon that is already locked to it, and only a
// terrestrial world is checked for that case at all.
const lockedMoonsOf = (body) => {
  if (body.orbitType !== ORBIT_TYPES.TERRESTRIAL) return [];
  return (body.moons ?? [])
    .filter(
      (moon) =>
        typeof moon.size === 'number' &&
        moon.size >= 1 &&
        LOCK_TYPES.has(moon.tidalLock) &&
        moon.tidalLockTarget === body
    )
    .sort((a, b) => moonOrbitPD(a) - moonOrbitPD(b));
};

const applyToBody = (body, star, systemAge, policy) => {
  const det = new TidalLockDetermination(body, star, systemAge, policy);

  // WBH 106 - moons come first so that a tie is rolled closest moon first, then the star.
  const cases = lockedMoonsOf(body).map((moon) => det.planetToMoonCase(moon));
  cases.push(det.planetToStarCase());

  // WBH 106 - only the case with the highest DM is rolled; a tie rolls each in turn.
  // applyCases groups the cases by DM and rolls the highest tier alone, unless the
  // stellarTidalLocking policy refuses everything that tier produced.
  det.applyCases(cases);
  return det;
};

// A moon locks to its planet, never to a star, so no policy can refuse the result.
const applyToMoon = (moon, parentBody, star, systemAge) => {
  const det = new TidalLockDetermination(moon, star, systemAge);
  det.apply(det.moonToPlanetCase(parentBody));
};

module.exports = assignTidalLock;
