'use strict';

const chai = require('chai');
const PostedStar = require('../stars/PostedStar');
const { ORBIT_TYPES, orbitToAU } = require('../utils');

chai.should();

// WBH 30 - Period (years) = sqrt(AU^3 / (M + m)), M being every star the body circles.
// A planet or belt carries its mass in Earth masses, so only the stars contribute (WBH 53).
const expectedPeriod = (orbit, masses) =>
  Math.sqrt(orbitToAU(orbit) ** 3 / masses.reduce((t, m) => t + m, 0)) * 365.25;

const POSTED = { hzco: 1.5, age: 4.5, mass: 0.93, spread: 0.3 };
const body = (orbit, orbitType = ORBIT_TYPES.TERRESTRIAL) => ({ orbit, orbitType, mass: 1 });

describe('PostedStar', function () {
  describe('orbital period', function () {
    it('divides by the star mass alone when no companion is posted', function () {
      const star = new PostedStar({ ...POSTED });
      const planet = body(1.5);

      star.addStellarObject(planet);

      planet.period.should.be.closeTo(expectedPeriod(1.5, [POSTED.mass]), 1e-9);
    });

    // WBH 30 - "the mass of both the primary and companion is considered as M".
    it('adds a posted companion to M', function () {
      const star = new PostedStar({ ...POSTED, companion: { mass: 0.49, orbit: 0.09 } });
      const planet = body(1.5);

      star.addStellarObject(planet);

      planet.period.should.be.closeTo(expectedPeriod(1.5, [POSTED.mass, 0.49]), 1e-9);
    });

    it('adds a posted companion to M for a planetoid belt', function () {
      const star = new PostedStar({ ...POSTED, companion: { mass: 0.49, orbit: 0.09 } });
      const belt = body(1.5, ORBIT_TYPES.PLANETOID_BELT);

      star.addStellarObject(belt);

      belt.period.should.be.closeTo(expectedPeriod(1.5, [POSTED.mass, 0.49]), 1e-9);
    });

    it('leaves the orbiting body out of M, its mass being in Earth masses', function () {
      const star = new PostedStar({ ...POSTED });
      const light = body(1.5);
      const heavy = { orbit: 1.5, orbitType: ORBIT_TYPES.TERRESTRIAL, mass: 300 };

      star.addStellarObject(light);
      new PostedStar({ ...POSTED }).addStellarObject(heavy);

      heavy.period.should.equal(light.period);
    });
  });

  describe('posted fields', function () {
    it('defaults availableOrbits and hasFarCompanion when absent', function () {
      const star = new PostedStar({ ...POSTED });

      star.availableOrbits.should.deep.equal([[0, 20]]);
      star.hasFarCompanion.should.equal(false);
      chai.expect(star.companion).to.equal(null);
    });

    it('keeps bodies ordered by orbit', function () {
      const star = new PostedStar({ ...POSTED });
      const outer = body(5);
      const inner = body(1);

      star.addStellarObject(outer);
      star.addStellarObject(inner);

      star.stellarObjects.should.deep.equal([inner, outer]);
    });
  });
});
