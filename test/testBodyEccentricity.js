'use strict';

const chai = require('chai');
const bodyEccentricity = require('../utils/bodyEccentricity');
const { clearCache, ROLL_CACHE } = require('../dice');

chai.should();

// A 2D of 7 sits on the top edge of the 0.005-0.03 band, so a +1 moves into the next band up.
const rollOf7 = () => {
  clearCache();
  ROLL_CACHE.push(3, 4);
};

// A 2D of 6 sits on the bottom edge of that band, so a -1 moves into the next band down.
const rollOf6 = () => {
  clearCache();
  ROLL_CACHE.push(3, 3);
};

// WBH 27, Eccentricity Values. A planet, belt or gas giant takes none of the DM+2 that
// stars get; only the orbit-derived DMs apply.
describe('bodyEccentricity', function () {
  beforeEach(() => {
    clearCache();
  });

  it('takes no baseline DM', function () {
    rollOf7();
    bodyEccentricity({ starsOrbited: 1, orbit: 6, systemAge: 0.5 }).should.be.within(0.005, 0.03);
  });

  // WBH 27 - "For each star an object directly orbits beyond the first: DM+1".
  it('adds DM+1 for each star orbited beyond the first', function () {
    rollOf7();
    bodyEccentricity({ starsOrbited: 2, orbit: 6, systemAge: 0.5 }).should.be.within(0.04, 0.09);
  });

  it('adds DM+2 for a body orbiting three stars', function () {
    rollOf7();
    bodyEccentricity({ starsOrbited: 3, orbit: 6, systemAge: 0.5 }).should.be.within(0.04, 0.09);
  });

  // WBH 27 - "For all Orbit#s below 1.0 if System Age greater than 1 Gyr: DM-1".
  it('subtracts 1 below Orbit# 1.0 when the system is older than 1 Gyr', function () {
    rollOf6();
    bodyEccentricity({ starsOrbited: 1, orbit: 0.5, systemAge: 2 }).should.be.within(0.0, 0.005);
  });

  it('leaves a young system alone below Orbit# 1.0', function () {
    rollOf6();
    bodyEccentricity({ starsOrbited: 1, orbit: 0.5, systemAge: 0.5 }).should.be.within(0.005, 0.03);
  });

  it('leaves an old system alone at Orbit# 1.0 or above', function () {
    rollOf6();
    bodyEccentricity({ starsOrbited: 1, orbit: 1.0, systemAge: 2 }).should.be.within(0.005, 0.03);
  });

  it('nets the two DMs against each other', function () {
    rollOf7();
    bodyEccentricity({ starsOrbited: 2, orbit: 0.5, systemAge: 2 }).should.be.within(0.005, 0.03);
  });

  it('defaults to an unmodified roll', function () {
    rollOf7();
    bodyEccentricity().should.be.within(0.005, 0.03);
  });
});
