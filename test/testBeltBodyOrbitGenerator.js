'use strict';

const chai = require('chai');
const { clearCache, ROLL_CACHE } = require('../dice');
const { ORBIT_TYPES } = require('../utils');
const BeltBodyOrbitGenerator = require('../planetoidBelts/BeltBodyOrbitGenerator');

chai.should();

const makeStar = (overrides = {}) => ({
  spread: 2,
  minimumAllowableOrbit: 0.02,
  occupiedOrbits: [],
  ...overrides,
});

// WBH 74 - Belt Orbit# + (2D - 7) x Belt Span / 8, with up to 10% variance on the span.
describe('BeltBodyOrbitGenerator', function () {
  beforeEach(clearCache);
  afterEach(clearCache);

  const orbitFor = (star, belt, ...dice) => {
    ROLL_CACHE.push(...dice);
    return BeltBodyOrbitGenerator.rollOrbit(star, belt);
  };

  it('places a body an eighth of the span out per point over 7', function () {
    const orbit = orbitFor(makeStar(), { orbit: 5, span: 1.6 }, 6, 5); // 4 x 0.2
    orbit.should.be.within(5 + 0.8 * 0.95, 5 + 0.8 * 1.05);
  });

  it('places a body inward on a roll under 7', function () {
    const orbit = orbitFor(makeStar(), { orbit: 5, span: 1.6 }, 1, 2); // -4 x 0.2
    orbit.should.be.within(5 - 0.8 * 1.05, 5 - 0.8 * 0.95);
  });

  it('does not scale by the spread, which the span already includes', function () {
    const belt = { orbit: 5, span: 0.16 };
    const orbit = orbitFor(makeStar({ spread: 0.1 }), belt, 6, 5);
    orbit.should.be.within(5 + 0.08 * 0.95, 5 + 0.08 * 1.05);
  });

  it('rolls again rather than reach the star', function () {
    const star = makeStar({ minimumAllowableOrbit: 0.1 });
    // The first roll lands at about -0.3.
    orbitFor(star, { orbit: 0.2, span: 0.8 }, 1, 1, 3, 4).should.equal(0.2);
  });

  it('rolls again rather than pass a neighbouring orbit', function () {
    const star = makeStar({ occupiedOrbits: [4.5, 5, 5.5] });
    const belt = { orbit: 5, span: 1.6 };
    orbitFor(star, belt, 6, 6, 1, 1, 3, 4).should.equal(5);
  });

  it('rolls again rather than pass a star or planet already placed', function () {
    const star = makeStar({ stellarObjects: [{ orbit: 5.5 }, { orbit: 4.5 }] });
    orbitFor(star, { orbit: 5, span: 1.6 }, 6, 6, 1, 1, 3, 4).should.equal(5);
  });

  it('ignores the other bodies of belts', function () {
    const star = makeStar({
      stellarObjects: [{ orbit: 5.1, orbitType: ORBIT_TYPES.PLANETOID_BELT_OBJECT }],
    });
    orbitFor(star, { orbit: 5, span: 1.6 }, 6, 5).should.be.greaterThan(5.7);
  });

  it('still places a body when the belt itself is inside the minimum orbit', function () {
    const star = makeStar({ minimumAllowableOrbit: 1 });
    orbitFor(star, { orbit: 0.5, span: 0.1 }, 3, 4).should.equal(0.5);
  });

  it('works for a posted star, which has no occupied or minimum orbits', function () {
    orbitFor({ spread: 1 }, { orbit: 0.1, span: 0.8 }, 1, 1, 3, 4).should.equal(0.1);
  });
});
