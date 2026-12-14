const OrbitHost = require('./OrbitHost');

// A star a caller posted as plain JSON rather than one this service rolled, used by routes
// that generate a single body against a star the client already holds (see service/uwp.js).
// It carries only the fields such a caller sends, but inherits OrbitHost so the WBH 30
// period and the WBH 27 stars-orbited count come out the same as in a generated system.
class PostedStar extends OrbitHost {
  static DEFAULT_AVAILABLE_ORBITS = [[0, 20]];

  constructor(star) {
    super();

    this.hzco = star.hzco;
    this.age = star.age;
    this.mass = star.mass;
    this.spread = star.spread;
    this.availableOrbits = star.availableOrbits ?? PostedStar.DEFAULT_AVAILABLE_ORBITS;
    this.hasFarCompanion = star.hasFarCompanion ?? false;

    // WBH 30 - a companion's mass counts toward M for everything orbiting the pair, so a
    // caller that posts one gets the period the full generator would have produced.
    this.companion = star.companion ?? null;

    this.stellarObjects = [];
  }

  orbitAdjacentToUnavailabilityZone(orbit) {
    for (let i = 0; i < this.availableOrbits.length; i++) {
      const [min, max] = this.availableOrbits[i];
      if (i === 0 && Math.abs(orbit - max) <= this.spread) return true;
      if (i > 0 && (Math.abs(orbit - min) <= this.spread || Math.abs(orbit - max) <= this.spread))
        return true;
    }
    return false;
  }

  orbitAdjacentToOuterMostUnavailability(orbit) {
    if (!this.hasFarCompanion || !this.availableOrbits.length) return false;
    const [, outerMax] = this.availableOrbits[this.availableOrbits.length - 1];
    return Math.abs(orbit - outerMax) <= this.spread;
  }
}

module.exports = PostedStar;
