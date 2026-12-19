'use strict';

const chai = require('chai');

const { clearCache, ROLL_CACHE } = require('../dice');
const TechLevelGenerator = require('../techLevel/TechLevelGenerator');
const {
  concentrationRatingDMs,
  assignConcentrationRating,
} = require('../population/assignConcentrationRating');

chai.should();

// This environment needs no technology to survive, and nothing else here carries a DM.
// Hydrographics 9 keeps it clear of the agricultural trade code.
const makePlanet = ({
  size = 8,
  atmosphere = 6,
  hydrographics = 9,
  population = 7,
  government = 3,
  techLevel = 10,
  nativeSophont = false,
  twilightZone = false,
} = {}) => ({
  size,
  atmosphere: { code: atmosphere },
  hydrographics: { code: hydrographics },
  meanTemperature: 288,
  gravity: 1,
  population: { code: population },
  government: { code: government },
  techLevel: { code: techLevel },
  nativeSophont,
  twilightZone,
});

// Atmospheres chosen by the minimal sustainable TL they need (WBH 175).
const MINIMAL_TL_3 = { atmosphere: 9 };
const MINIMAL_TL_5 = { atmosphere: 13 };
const MINIMAL_TL_8 = { atmosphere: 10 };
const MINIMAL_TL_14 = { atmosphere: 16 };

describe('population concentration rating (WBH 150-151)', function () {
  beforeEach(clearCache);
  afterEach(clearCache);

  describe('DMs', function () {
    for (const [name, overrides, dm] of [
      ['a world outside every band', {}, 0],
      ['Size 1', { size: 1 }, 2],
      ['Size 2', { size: 2 }, 1],
      ['Size 3', { size: 3 }, 1],
      ['Size 4', { size: 4 }, 0],
      ['a twilight zone', { twilightZone: true }, 2],
      ['population 8', { population: 8 }, -1],
      ['population 9', { population: 9 }, -2],
      ['government 7', { government: 7, atmosphere: 5 }, -2],
      ['TL 1', { techLevel: 1 }, -2],
      ['TL 3', { techLevel: 3 }, -1],
      ['TL 4', { techLevel: 4 }, 1],
      ['TL 9', { techLevel: 9 }, 1],
    ])
      it(`is ${dm} for ${name}`, function () {
        concentrationRatingDMs(makePlanet(overrides)).should.equal(dm);
      });

    for (const [minimalTL, environment, dm] of [
      [3, MINIMAL_TL_3, 1],
      [5, MINIMAL_TL_5, 1],
      [8, MINIMAL_TL_8, 3],
      [14, MINIMAL_TL_14, 3],
    ])
      it(`is ${dm} where the minimal sustainable TL is ${minimalTL}`, function () {
        const planet = makePlanet(environment);
        TechLevelGenerator.environmentMinTechLevel(planet).should.equal(minimalTL);
        concentrationRatingDMs(planet).should.equal(dm);
      });

    it('takes nothing from the environment for a native sophont, which is adapted to it', function () {
      for (const environment of [MINIMAL_TL_3, MINIMAL_TL_5, MINIMAL_TL_8, MINIMAL_TL_14])
        concentrationRatingDMs(makePlanet({ ...environment, nativeSophont: true })).should.equal(0);
    });
  });

  describe('assignment', function () {
    const assign = (overrides, ...dice) => {
      ROLL_CACHE.push(...dice);
      const planet = makePlanet(overrides);
      assignConcentrationRating(null, planet);
      return planet.population.concentrationRating;
    };

    it('is 9 when 1D exceeds the population code', function () {
      assign({ population: 5 }, 6).should.equal(9);
    });

    it('is 1D + DMs otherwise', function () {
      assign({}, 1, 4).should.equal(4);
      assign(MINIMAL_TL_8, 1, 4).should.equal(7);
    });

    it('runs from 0 to 9', function () {
      assign({ techLevel: 1 }, 1, 1).should.equal(0);
      assign({ ...MINIMAL_TL_8, size: 1 }, 1, 6).should.equal(9);
    });

    it('is at least 1 at population 9 or more', function () {
      assign({ population: 9, techLevel: 1 }, 1, 1).should.equal(1);
      assign({ population: 10, techLevel: 1 }, 1, 1).should.equal(1);
      assign({ population: 8, techLevel: 1 }, 1, 1).should.equal(0);
    });
  });
});
