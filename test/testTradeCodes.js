'use strict';

const chai = require('chai');
const { ORBIT_TYPES } = require('../utils');
const SolarSystem = require('../solarSystems/solarSystem');
const Star = require('../stars/star');
const TerrestrialPlanet = require('../terrestrialPlanet/terrestrialPlanet');
const { PlanetoidBelt } = require('../planetoidBelts');
const Moon = require('../moons/moon');
const { isFluidOceans } = require('../economics/assignTradeCodes');

chai.should();

describe('trade codes (WBH 186)', function () {
  for (const [atmosphere, expected] of [
    [9, false],
    [10, true],
    [12, true],
    [13, false],
    [14, false],
    [15, true],
    [17, true],
  ])
    it(`atmosphere ${atmosphere} ${expected ? 'can' : 'cannot'} be Fluid Oceans`, function () {
      isFluidOceans({ atmosphere: { code: atmosphere }, hydrographics: { code: 5 } }).should.equal(
        expected
      );
    });

  describe('SolarSystem.assignTradeCodes', function () {
    let solarSystem;
    let star;

    beforeEach(function () {
      solarSystem = new SolarSystem();
      star = new Star({ stellarClass: 'V', stellarType: 'G', subtype: 2 }, ORBIT_TYPES.PRIMARY);
      solarSystem.addPrimary(star);
    });

    it('covers a planetoid belt', function () {
      const belt = new PlanetoidBelt(3, 'C000644-8');
      star.stellarObjects.push(belt);
      solarSystem.assignTradeCodes();
      belt.tradeCodes.should.deep.equal(['As', 'Na', 'Ni', 'Va']);
    });

    it('covers moons but not rings', function () {
      const planet = new TerrestrialPlanet(8, 3);
      const moon = new Moon(5);
      moon.atmosphere.code = 6;
      moon.hydrographics.code = 6;
      moon.population.code = 7;
      moon.government.code = 7;
      moon.lawLevel.code = 6;
      moon.techLevel.code = 8;
      const ring = new Moon('R');
      planet.moons.push(moon, ring);
      star.stellarObjects.push(planet);

      solarSystem.assignTradeCodes();
      moon.tradeCodes.should.deep.equal(['Ag', 'Ri']);
      (ring.tradeCodes ?? []).should.deep.equal([]);
    });
  });
});
