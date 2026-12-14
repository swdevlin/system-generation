'use strict';

const chai = require('chai');
const SolarSystem = require('../solarSystems/solarSystem');

chai.should();

const star = (companion) => (companion ? { companion } : {});

// starCount feeds the WBH 37 "four or more stars" gas giant DM and the matching planetoid
// belt DM, so companions have to be counted.
describe('SolarSystem.starCount', function () {
  const countOf = (stars) => {
    const solarSystem = new SolarSystem();
    solarSystem.stars = stars;
    return solarSystem.starCount;
  };

  it('counts a lone primary', function () {
    countOf([star()]).should.equal(1);
  });

  it('counts a primary and its companion', function () {
    countOf([star(star())]).should.equal(2);
  });

  it('counts secondaries', function () {
    countOf([star(), star(), star()]).should.equal(3);
  });

  it('counts companions of secondaries', function () {
    countOf([star(star()), star(star())]).should.equal(4);
  });

  it('counts a mix of companioned and bare stars', function () {
    countOf([star(star()), star(), star(star())]).should.equal(5);
  });

  it('is 0 for a system with no stars', function () {
    countOf([]).should.equal(0);
  });
});
