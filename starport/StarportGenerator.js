'use strict';

const { twoD6 } = require('../dice');

// WBH 193-194, Starports: the class of the port and the bases it hosts. What the port can
// hold and build is StarportCapacityGenerator's.
class StarportGenerator {
  // WBH 193, Starport Class: the highest 2D+DM that gives each class. 11+ is class A.
  static CLASSES = [
    [2, 'X'],
    [4, 'E'],
    [6, 'D'],
    [8, 'C'],
    [10, 'B'],
  ];

  // WBH 194, Starport Facilities: the 2D roll that gives each base. The corsair column is
  // left to the Referee, because it turns on how well the region is patrolled.
  static BASE_TARGETS = {
    A: { N: 8, S: 10, M: 8 },
    B: { N: 8, S: 9, M: 8 },
    C: { S: 9, M: 10 },
    D: { S: 8 },
  };

  // Below this a native population has not built a starport.
  static NATIVE_STARPORT_TECH_LEVEL = 9;

  // WBH 194
  static classDMs(planet) {
    const pop = planet.population.code;
    if (pop <= 2) return -2;
    if (pop <= 4) return -1;
    if (pop >= 10) return 2;
    if (pop >= 8) return 1;
    return 0;
  }

  static rollClass(planet) {
    const roll = twoD6() + this.classDMs(planet);
    const row = this.CLASSES.find(([highest]) => roll <= highest);
    const starPort = row ? row[1] : 'A';

    // WBH 194 - "if the Population code is 0, a starport is usually no better than Class E"
    if (planet.population.code === 0 && starPort !== 'X') return 'E';
    return starPort;
  }

  // A native population's tech level is worked out first and decides whether it has a port.
  static assignNative(planet) {
    planet.starPort =
      planet.techLevel.code < this.NATIVE_STARPORT_TECH_LEVEL ? 'X' : this.rollClass(planet);
  }

  static rollBases(starPort) {
    return Object.entries(this.BASE_TARGETS[starPort] ?? {})
      .filter(([, target]) => twoD6() >= target)
      .map(([base]) => base);
  }
}

module.exports = StarportGenerator;
