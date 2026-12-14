'use strict';

const chai = require('chai');
const SolarSystem = require('../solarSystems/solarSystem');
const Star = require('../stars/star');
const { clearCache } = require('../dice');

chai.should();

const { ORBIT_TYPES } = require('../utils');

// A real Star with its slots pinned. An empty availableOrbits makes assignOrbits return
// before it recomputes them, so the fixture survives buildListOfAvailableOrbits.
const makeStarStub = (occupiedOrbits, emptyOrbits, hzco) => {
  const star = new Star({ stellarClass: 'V', stellarType: 'G', subtype: 2 }, ORBIT_TYPES.PRIMARY);
  star.occupiedOrbits = occupiedOrbits;
  star.emptyOrbits = emptyOrbits;
  star.availableOrbits = [];
  star.totalObjects = occupiedOrbits.length - emptyOrbits;
  Object.defineProperty(star, 'hzco', { value: hzco });
  return star;
};

describe('Star.habitableZoneOrbitIndex', function () {
  it('picks the slot closest to the HZCO', function () {
    const star = makeStarStub([0.05, 0.12, 0.3, 0.55], 0, 0.1);
    star.habitableZoneOrbitIndex.should.equal(1);
  });

  it('picks the outermost slot when every slot is inside the HZCO', function () {
    const star = makeStarStub([0.05, 0.12, 0.3], 0, 4.0);
    star.habitableZoneOrbitIndex.should.equal(2);
  });

  it('is null when the star has no slots', function () {
    const star = makeStarStub([], 0, 1.0);
    (star.habitableZoneOrbitIndex === null).should.equal(true);
  });
});

describe('buildListOfAvailableOrbits keeps the habitable zone slot filled', function () {
  beforeEach(() => {
    clearCache();
  });

  it('never empties the slot nearest the HZCO (WBH 45)', function () {
    for (let attempt = 0; attempt < 200; attempt++) {
      const system = new SolarSystem('test');
      // four slots, one empty orbit; slot 1 (0.12) is the one nearest the HZCO of 0.1
      system.stars = [makeStarStub([0.05, 0.12, 0.3, 0.55], 1, 0.1)];

      const orbits = system.buildListOfAvailableOrbits();

      orbits.length.should.equal(3);
      orbits.map((o) => o[1]).should.include(1);
    }
  });

  it('still empties a slot when more than one is spare', function () {
    const system = new SolarSystem('test');
    system.stars = [makeStarStub([0.05, 0.12, 0.3, 0.55], 2, 0.1)];

    const orbits = system.buildListOfAvailableOrbits();

    orbits.length.should.equal(2);
    orbits.map((o) => o[1]).should.include(1);
  });

  it('leaves nothing protected when every slot is an empty orbit', function () {
    const system = new SolarSystem('test');
    system.stars = [makeStarStub([0.05, 0.12], 2, 0.1)];

    system.buildListOfAvailableOrbits().length.should.equal(0);
  });
});
