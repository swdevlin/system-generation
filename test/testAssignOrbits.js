'use strict';

const chai = require('chai');

const Star = require('../stars/star');
const StellarClassification = require('../stars/StellarClassification');
const { ORBIT_TYPES } = require('../utils');

const { clearCache, ROLL_CACHE } = require('../dice');

chai.should();

describe('Orbits', function () {
  beforeEach(() => {
    clearCache();
  });
  // const planetSize = 7;
  // it("assignedOrbits", function() {
  //   const classification = new StellarClassification();
  //   classification.stellarClass = 'V';
  //   classification.stellarType = 'M';
  //   classification.subtype = 5;
  //   const star = new Star(classification, ORBIT_TYPES.PRIMARY);
  //   star.spread = 0.02876757534761693;
  //   star.totalObjects = 7;
  //   star.emptyOrbits = 0;
  //   star.availableOrbits = [
  //     [0.01, 0.10000000000000009],
  //     [4.1, 11.1],
  //     [15.1, 20]
  //   ];
  //   star.markOccupiedOrbits();
  //   star.occupiedOrbits.should.equal([1,2]);
  // });

  it('nextOrbit', function () {
    ROLL_CACHE.push(3);
    ROLL_CACHE.push(4);
    const classification = new StellarClassification();
    classification.stellarClass = 'V';
    classification.stellarType = 'M';
    classification.subtype = 5;
    const star = new Star(classification, ORBIT_TYPES.PRIMARY);
    star.spread = 0.02876757534761693;
    star.totalObjects = 7;
    star.emptyOrbits = 0;
    star.availableOrbits = [
      [0.01, 0.10000000000000009],
      [4.1, 11.1],
      [15.1, 20],
    ];
    let nextOrbit = star.nextAvailableOrbit(0);
    nextOrbit.should.be.approximately(0.038, 0.01);

    ROLL_CACHE.push(3);
    ROLL_CACHE.push(4);
    nextOrbit = star.nextAvailableOrbit(4);
    nextOrbit.should.be.approximately(4.1 + star.spread, 0.01);

    ROLL_CACHE.push(3);
    ROLL_CACHE.push(4);
    nextOrbit = star.nextAvailableOrbit(11.09);
    nextOrbit.should.be.approximately(11.09 + star.spread, 0.01);

    ROLL_CACHE.push(3);
    ROLL_CACHE.push(4);
    nextOrbit = star.nextAvailableOrbit(22);
    nextOrbit.should.be.approximately(22 + star.spread, 0.01);
  });

  // WBH 48 - Maximum Spread = (Primary star(s) Available Orbits) / (Primary's Allocated
  // Orbits + Total Stars), and for a secondary, (its orbit range) / (its Allocated
  // Orbits + 1). Allocated orbits count the empty orbits the star was given.
  describe('maximum spread', function () {
    const makeStar = (orbitType) => {
      const classification = new StellarClassification();
      classification.stellarClass = 'V';
      classification.stellarType = 'G';
      classification.subtype = 0;
      return new Star(classification, orbitType);
    };

    // computeBaseline: 2D of 2, +1 for 18-20 worlds, -1 per secondary star.
    // computeBaselineOrbitNumber: 2D of 7 leaves the baseline orbit on the HZCO.
    // empty orbits: 2D of 2 gives none.
    const rollAssignOrbits = (star, secondaryStars) => {
      ROLL_CACHE.push(1, 1, 3, 4, 1, 1);
      star.assignOrbits(null, null, secondaryStars);
    };

    it('divides the primary by allocated orbits plus the total star count', function () {
      const star = makeStar(ORBIT_TYPES.PRIMARY);
      star.totalObjects = 20;
      star.availableOrbits = [[star.minimumAllowableOrbit, 20]];

      rollAssignOrbits(star, 2);

      star.emptyOrbits.should.equal(0);
      const availableOrbits = 20 - star.minimumAllowableOrbit;
      star.spread.should.be.approximately(availableOrbits / (20 + 3), 1e-9);
    });

    it('divides a secondary by its allocated orbits plus one', function () {
      const star = makeStar(ORBIT_TYPES.NEAR);
      star.orbit = 11;
      star.totalObjects = 20;
      star.availableOrbits = [[star.minimumAllowableOrbit, 20]];

      rollAssignOrbits(star, 2);

      const availableOrbits = 20 - star.minimumAllowableOrbit;
      star.spread.should.be.approximately(availableOrbits / (20 + 1), 1e-9);
    });
  });
});
