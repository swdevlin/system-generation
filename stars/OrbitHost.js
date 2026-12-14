const { ORBIT_TYPES, orbitToAU } = require('../utils');
const StellarObject = require('../stellarObject');

// A body other bodies orbit: a generated Star, or one rehydrated from a request body
// (see PostedStar). It owns the WBH 30 period formula so that every caller - companions,
// secondaries, planets, belts and the /uwp route alike - reads it from one place.
//
// Subclasses supply `mass`, `companion` and `stellarObjects`.
class OrbitHost extends StellarObject {
  // WBH 30 - the stars a body at `orbit` actually circles: this star, its companion, and
  // any stars already placed inside that orbit along with their own companions. This is
  // the 'orbits around' column of the book's star period table, and the same set the
  // eccentricity DM for "each star an object directly orbits beyond the first" counts.
  interiorStars(orbit) {
    const stars = [this];
    if (this.companion) stars.push(this.companion);

    for (const body of this.stellarObjects) {
      if (body.orbitType >= ORBIT_TYPES.GAS_GIANT) continue;
      if (body.orbit >= orbit) continue;
      stars.push(body);
      if (body.companion) stars.push(body.companion);
    }

    return stars;
  }

  // WBH 30 - the (M + m) the period formula divides by. M is the combined mass of every
  // star the body circles and m the mass of the body itself.
  //
  // A companion circles its parent alone - the book's 'orbits around' column for Zed Ab is
  // just Aa - so it does not read interiorStars, which would count the companion twice
  // once it is attached. Planets and belts carry their mass in Earth masses rather than
  // solar, so only a star contributes m; WBH 53 makes m optional for a superjovian and
  // this project takes the book's default of ignoring it.
  orbitedMass(item) {
    if (item.orbitType === ORBIT_TYPES.COMPANION) return this.mass + item.mass;

    let mass = this.interiorStars(item.orbit).reduce((total, star) => total + star.mass, 0);
    if (item.orbitType < ORBIT_TYPES.GAS_GIANT) mass += item.mass;

    return mass;
  }

  // WBH 30 - Period (years) = sqrt(AU^3 / (M + m)), in days: the book converts with
  // "multiplying the result by 365.25".
  orbitalPeriod(item) {
    return Math.sqrt(orbitToAU(item.orbit) ** 3 / this.orbitedMass(item)) * 365.25;
  }

  // Places `item` in orbit order and gives it the period that orbit implies. Read the
  // period before the splice: interiorStars must not see the body counting itself.
  addStellarObject(item) {
    const period = this.orbitalPeriod(item);

    let i = 0;
    while (i < this.stellarObjects.length && this.stellarObjects[i].orbit < item.orbit) i++;
    this.stellarObjects.splice(i, 0, item);

    item.period = period;
  }
}

module.exports = OrbitHost;
