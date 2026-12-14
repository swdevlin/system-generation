'use strict';

const chai = require('chai');
const moonQuantityDM = require('../moons/moonQuantityDM');

chai.should();

// A star stand-in whose two unavailability checks can be switched on independently.
const starWith = ({ adjacent = false, outermost = false } = {}) => ({
  orbitAdjacentToUnavailabilityZone: () => adjacent,
  orbitAdjacentToOuterMostUnavailability: () => outermost,
});

// WBH 55, Significant Moon Quantity. Four conditions each give a DM-1 per dice, but the
// book is explicit: "Only one DM can apply regardless of the number of conditions applying
// to a planet."
describe('moonQuantityDM', function () {
  it('is 0 when no condition applies', function () {
    moonQuantityDM(starWith(), { orbit: 4 }).should.equal(0);
  });

  it('is 1 for an Orbit# below 1.0', function () {
    moonQuantityDM(starWith(), { orbit: 0.5 }).should.equal(1);
  });

  it('is 0 at an Orbit# of exactly 1.0', function () {
    moonQuantityDM(starWith(), { orbit: 1.0 }).should.equal(0);
  });

  it('is 1 next to an unavailability zone', function () {
    moonQuantityDM(starWith({ adjacent: true }), { orbit: 4 }).should.equal(1);
  });

  it('is 1 next to the outermost unavailability range', function () {
    moonQuantityDM(starWith({ outermost: true }), { orbit: 4 }).should.equal(1);
  });

  it('stays at 1 when two conditions apply', function () {
    moonQuantityDM(starWith({ adjacent: true }), { orbit: 0.5 }).should.equal(1);
  });

  it('stays at 1 when every condition applies', function () {
    moonQuantityDM(starWith({ adjacent: true, outermost: true }), { orbit: 0.5 }).should.equal(1);
  });
});
