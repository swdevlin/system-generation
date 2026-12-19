'use strict';

const chai = require('chai');
const { clearCache } = require('../dice');
const TerrestrialPlanet = require('../terrestrialPlanet/terrestrialPlanet');
const TechLevelGenerator = require('../techLevel/TechLevelGenerator');
const { concentrationRatingDMs } = require('../population/assignConcentrationRating');

chai.should();

// A vacuum world, which people need TL8 to live on. Size 1, atmosphere 0 and hydrographics 0
// are DM+2, +1 and +1 to the tech level.
const HOSTILE_UWP = 'D100777-8';

const makeHostile = ({ uwp, nativeSophont }) => {
  const planet = new TerrestrialPlanet(1, 3, uwp);
  planet.atmosphere.code = 0;
  planet.hydrographics.code = 0;
  planet.population.code = 7; // no DM
  planet.government.code = 7; // DM+2
  planet.techLevel.code = 8;
  planet.starPort = 'D'; // no DM
  planet.nativeSophont = nativeSophont;
  return planet;
};

// WBH 148 - "Native sophonts are assumed to be adapted to their homeworld. They do not
// receive any Tech Level DMs for SAH characteristics of their native world, nor are they
// bound by any Tech Level minimums for their homeworld's environment."
describe('native and settler populations', function () {
  beforeEach(clearCache);

  for (const [name, options, isNative] of [
    ['a generated population on a world with a native sophont', { nativeSophont: true }, true],
    ['a generated population on a world without one', { nativeSophont: false }, false],
    ['a UWP', { uwp: HOSTILE_UWP, nativeSophont: false }, false],
    [
      'a UWP on a world where a native sophont also arose',
      { uwp: HOSTILE_UWP, nativeSophont: true },
      false,
    ],
  ])
    describe(`${name} is ${isNative ? 'native' : 'settlers'}`, function () {
      let planet;

      beforeEach(function () {
        planet = makeHostile(options);
      });

      it(`is ${isNative ? 'not ' : ''}held to the environment minimum`, function () {
        TechLevelGenerator.environmentMinTechLevel(planet).should.equal(isNative ? 0 : 8);
      });

      it(`takes ${isNative ? 'no' : 'the'} size, atmosphere and hydrographics DMs`, function () {
        TechLevelGenerator.techLevelDMs(planet).should.equal(isNative ? 2 : 6);
      });

      it(`takes ${isNative ? 'no' : 'the'} environment DM to the concentration rating`, function () {
        // Size 1 +2, government 7 -2, TL8 +1, non-agricultural -1; then +3 for a minimum of 8.
        concentrationRatingDMs(planet).should.equal(isNative ? 0 : 3);
      });
    });
});
