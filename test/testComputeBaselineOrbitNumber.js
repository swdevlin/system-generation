'use strict';

const chai = require('chai');
const { ORBIT_TYPES, computeBaseline } = require('../utils');

const { ROLL_CACHE } = require('../dice');
const computeBaselineOrbitNumber = require('../stars/computeBaselineOrbitNumber');
const Star = require('../stars/star');

chai.should();

describe('compute baseline orbit number', function () {
  afterEach(function () {
    ROLL_CACHE.length = 0;
  });

  describe('The baseline number is between 1 and the system’s total worlds', function () {
    it('hzco >= 1', function () {
      ROLL_CACHE.push(3);
      ROLL_CACHE.push(4);
      const star = new Star(
        { stellarClass: 'V', stellarType: 'K', subtype: 5 },
        ORBIT_TYPES.PRIMARY
      );
      star.baseline = 3;
      star.totalObjects = 12;
      ROLL_CACHE.push(3);
      ROLL_CACHE.push(4);
      const blon = computeBaselineOrbitNumber(star);
      blon.should.equal(star.hzco);
    });

    it('hzco < 1', function () {
      const star = new Star(
        { stellarClass: '', stellarType: 'T', subtype: 5 },
        ORBIT_TYPES.PRIMARY
      );
      ROLL_CACHE.push(1);
      ROLL_CACHE.push(1);
      star.baseline = computeBaseline(star);
      star.totalObjects = 12;
      ROLL_CACHE.push(3);
      ROLL_CACHE.push(4);
      const blon = computeBaselineOrbitNumber(star);
      // The rolled baseline is negative, so this is the WBH 45 cold-system branch. A T5's
      // HZCO sits outside its MAO, so the HZCO is the minimum Orbit# the formula reads.
      const minimumOrbit = Math.max(star.minimumAllowableOrbit, star.hzco);
      const expected = minimumOrbit - star.baseline / 10 + (7 - 2) / 100;
      blon.should.be.approximately(expected, 1e-9);
    });
  });

  // WBH 45 - 'The first orbit is beyond a point either based on the primary star(s)
  // minimum Orbit#, its HZCO or MAO, whichever is greater.' The branch and the formula
  // both read that point, not the MAO on its own.
  describe('The baseline number is less than 1', function () {
    it('takes the minimum Orbit# >= 1 branch when the inner orbits are blocked', function () {
      const star = new Star(
        { stellarClass: 'V', stellarType: 'M', subtype: 5 },
        ORBIT_TYPES.PRIMARY
      );
      star.availableOrbits = [[4.1, 20]];
      star.baseline = -2;
      star.totalObjects = 12;

      ROLL_CACHE.push(3);
      ROLL_CACHE.push(4);
      const blon = computeBaselineOrbitNumber(star);

      const expected = star.hzco - star.baseline + star.totalObjects + (7 - 2) / 10;
      blon.should.be.approximately(expected, 1e-9);
    });

    it('uses the minimum Orbit# rather than the MAO when it is below 1', function () {
      const star = new Star(
        { stellarClass: 'V', stellarType: 'M', subtype: 5 },
        ORBIT_TYPES.PRIMARY
      );
      star.availableOrbits = [[0.5, 20]];
      star.baseline = -2;
      star.totalObjects = 12;

      ROLL_CACHE.push(3);
      ROLL_CACHE.push(4);
      const blon = computeBaselineOrbitNumber(star);

      const expected = 0.5 - star.baseline / 10 + (7 - 2) / 100;
      blon.should.be.approximately(expected, 1e-9);
    });
  });
});
