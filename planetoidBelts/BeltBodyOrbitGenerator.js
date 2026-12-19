const { twoD6 } = require('../dice');
const { ORBIT_TYPES } = require('../utils');
const Random = require('random-js').Random;

const r = new Random();

// WBH 74 - the orbit of a significant body in a planetoid belt:
// Belt Orbit# + (2D - 7) x Belt Span / 8. The span already includes the spread (WBH 72).
class BeltBodyOrbitGenerator {
  static rollOrbit(star, belt) {
    let orbit;
    do {
      // "Additional 10% variance to the span may be appropriate to add."
      orbit = belt.orbit + (((twoD6() - 7) * belt.span) / 8) * r.real(0.95, 1.05);
    } while (!this.isAllowed(star, belt, orbit));
    return orbit;
  }

  // A body may not reach the star or pass a neighbouring planet, belt or companion star. The belt's own orbit is
  // always allowed, so a 7 ends the rerolls.
  static isAllowed(star, belt, orbit) {
    if (orbit === belt.orbit) return true;
    if (orbit <= (star.minimumAllowableOrbit ?? 0)) return false;

    const inner = Math.min(orbit, belt.orbit);
    const outer = Math.max(orbit, belt.orbit);
    return !this.neighbouringOrbits(star).some((other) => other > inner && other < outer);
  }

  // The orbits still to be filled, and the stars and worlds already placed.
  static neighbouringOrbits(star) {
    const placed = (star.stellarObjects ?? [])
      .filter((body) => body.orbitType !== ORBIT_TYPES.PLANETOID_BELT_OBJECT)
      .map((body) => body.orbit);
    return [...(star.occupiedOrbits ?? []), ...placed];
  }
}

module.exports = BeltBodyOrbitGenerator;
