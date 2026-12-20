'use strict';

const chai = require('chai');

const TerrestrialPlanet = require('../terrestrialPlanet/terrestrialPlanet');
const { clearCache, ROLL_CACHE } = require('../dice');
const TechLevelGenerator = require('../techLevel/TechLevelGenerator');

chai.should();

describe('TechLevelGenerator subcategory DMs', function () {
  let planet;

  beforeEach(() => {
    clearCache();
    planet = new TerrestrialPlanet(6);
    planet.atmosphere.code = 6;
    planet.hydrographics.code = 6;
    planet.population.code = 7;
    planet.population.concentrationRating = 5;
    planet.government.code = 4;
    planet.lawLevel.code = 5;
    // Bounds wide enough that none of them decides the result.
    Object.assign(planet.techLevel, {
      code: 8,
      highCommonTechLevel: 8,
      energy: 12,
      electronics: 10,
      manufacturing: 8,
    });
    ROLL_CACHE.push(3, 4); // techLevelModifiers() = 0
  });

  afterEach(() => clearCache());

  // WBH 177
  for (const [population, expected] of [[6, 8], [7, 8], [8, 9], [10, 9]])
    it(`manufacturing at population ${population} is ${expected}`, function () {
      planet.population.code = population;
      planet.techLevel.highCommonTechLevel = population === 6 ? 9 : 8;
      TechLevelGenerator.manufacturing(planet);
      planet.techLevel.manufacturing.should.equal(expected);
    });

  // WBH 178 - law level 0 or D+ is DM+2, 1-4 or 9-C is DM+1
  for (const [law, dm] of [[0, 2], [1, 1], [4, 1], [5, 0], [7, 0], [8, 0], [9, 1], [12, 1], [13, 2]])
    it(`personal military at law level ${law} is DM+${dm}`, function () {
      planet.lawLevel.code = law;
      TechLevelGenerator.personalMilitary(planet);
      planet.techLevel.personalMilitary.should.equal(8 + dm);
    });

  // WBH 175 - "All bounds are rounded down"
  it('rounds the low common tech level bound of an odd tech level down', function () {
    clearCache();
    ROLL_CACHE.push(1, 1); // techLevelModifiers() = -3
    planet.techLevel.code = 9;
    planet.government.code = 7; // -2, so the roll is 4
    TechLevelGenerator.lowCommonTechLevel(planet).should.equal(4);
  });
});
