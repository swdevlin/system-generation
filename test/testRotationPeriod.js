'use strict';

const chai = require('chai');
const generateStarSystem = require('../solarSystems/generateStarSystem');
const SolarDayGenerator = require('../solarDay/SolarDayGenerator');
const { ORBIT_TYPES } = require('../utils');

chai.should();
const expect = chai.expect;

// WBH 103, Rotation Period (Day Length). The Basic Rotation Rate table names the case
// explicitly - "for gas giant or small body (Size 0 or S) rotation, multiply by 2
// instead" - so a significant planetoid in a belt gets a rotation period like any other
// world. Only the belt itself, which is a region rather than a body, has none.
const bodiesByType = (count, type) => {
  const found = [];
  for (let i = 0; i < count; i++) {
    const system = generateStarSystem(null, { defaultSI: 3 });
    for (const star of system.stars)
      for (const body of star.stellarObjects) if (body.orbitType === type) found.push(body);
  }
  return found;
};

describe('rotation period assignment', function () {
  this.timeout(30000);

  it('gives every significant body of a planetoid belt a rotation', function () {
    const objects = bodiesByType(12, ORBIT_TYPES.PLANETOID_BELT_OBJECT);
    objects.length.should.be.greaterThan(0);

    for (const object of objects) {
      object.rotation.should.be.a('number');
      object.rotation.should.be.greaterThan(0);
      Number.isFinite(object.rotation).should.equal(true);
    }
  });

  it('gives a planetoid belt itself no rotation, as it is a region not a body', function () {
    const belts = bodiesByType(12, ORBIT_TYPES.PLANETOID_BELT);
    belts.length.should.be.greaterThan(0);

    for (const belt of belts) {
      expect(belt.rotation).to.equal(undefined);
      expect(belt.solarDay).to.equal(null);
      belt.solarDayType.should.equal(SolarDayGenerator.NO_ROTATION);
    }
  });

  it('gives belt objects a solar day now that they have a rotation', function () {
    const objects = bodiesByType(12, ORBIT_TYPES.PLANETOID_BELT_OBJECT);
    objects.length.should.be.greaterThan(0);

    for (const object of objects) {
      object.solarDayType.should.equal(SolarDayGenerator.NORMAL);
      object.solarDay.should.be.a('number');
      object.solarDay.should.be.greaterThan(0);
      Number.isFinite(object.solarDay).should.equal(true);
    }
  });

  it('still gives terrestrial planets and gas giants a rotation', function () {
    for (const type of [ORBIT_TYPES.TERRESTRIAL, ORBIT_TYPES.GAS_GIANT]) {
      const bodies = bodiesByType(12, type);
      bodies.length.should.be.greaterThan(0);
      for (const body of bodies) body.rotation.should.be.a('number');
    }
  });

  it('leaves the tidal lock rules skipping belts and their objects', function () {
    // WBH 105-107 checks planets, moons and the planet-to-moon case only.
    const objects = bodiesByType(12, ORBIT_TYPES.PLANETOID_BELT_OBJECT);
    for (const object of objects) expect(object.tidalLock).to.equal(null);
  });
});
