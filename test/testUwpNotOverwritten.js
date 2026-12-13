'use strict';

// A body whose profile came from a definition UWP is authored data. The native
// sophont branch of assignBiomass must not regenerate it, the way
// assignMainWorldSocialCharacteristics already declines to.

const chai = require('chai');

const generateStarSystem = require('../solarSystems/generateStarSystem');
const assignSocialCharacteristics = require('../terrestrialPlanet/assignSocialCharacteristics');
const assignMoonSocialCharacteristics = require('../moons/assignMoonSocialCharacteristics');
const TerrestrialPlanet = require('../terrestrialPlanet/terrestrialPlanet');
const Moon = require('../moons/moon');
const Star = require('../stars/star');
const StellarClassification = require('../stars/StellarClassification');
const { ORBIT_TYPES } = require('../utils');

chai.should();

const TERRESTRIAL_UWP = 'B874409-A';

const sunlikeStar = () => {
  const classification = new StellarClassification();
  classification.stellarType = 'G';
  classification.stellarClass = 'V';
  classification.subtype = 2;
  return new Star(classification, ORBIT_TYPES.PRIMARY);
};

describe('UWP-defined bodies survive the native sophont roll', function () {
  this.timeout(20000);

  describe('assignSocialCharacteristics', function () {
    it('leaves a planet built from a UWP untouched', function () {
      const planet = new TerrestrialPlanet(8, 3, TERRESTRIAL_UWP);
      planet.fromUWP.should.equal(true);
      const before = planet.uwp;

      assignSocialCharacteristics(sunlikeStar(), planet);

      planet.uwp.should.equal(before);
      planet.uwp.should.equal(TERRESTRIAL_UWP);
    });

    // The guard must not simply disable the feature: a world the generator
    // rolled up itself still gets its social characteristics.
    it('still assigns characteristics to a planet not built from a UWP', function () {
      const planet = new TerrestrialPlanet(8, 3);
      planet.fromUWP.should.equal(false);

      // A sentinel the real rules cannot reproduce: law level is
      // max(2D - 7 + government, 0), and government is itself
      // max(2D - 7 + population, 0), so 99 is far out of reach.
      planet.lawLevel.code = 99;
      assignSocialCharacteristics(sunlikeStar(), planet);

      planet.lawLevel.code.should.not.equal(99);
    });
  });

  describe('assignMoonSocialCharacteristics', function () {
    it('leaves a moon built from a UWP untouched', function () {
      const moon = new Moon(8, TERRESTRIAL_UWP);
      moon.fromUWP.should.equal(true);
      const before = moon.uwp;

      assignMoonSocialCharacteristics(sunlikeStar(), moon);

      moon.uwp.should.equal(before);
    });

    it('still assigns characteristics to a moon not built from a UWP', function () {
      const moon = new Moon(8);
      moon.fromUWP.should.equal(false);

      moon.lawLevel.code = 99;
      assignMoonSocialCharacteristics(sunlikeStar(), moon);

      moon.lawLevel.code.should.not.equal(99);
    });
  });

  // A second, separate overwrite path. When the world's final mean temperature
  // leaves no viable surface liquid, SurfaceLiquidGenerator.reconcile boils the
  // oceans off and zeroes the hydrographics digit. ClimateGenerator already
  // keeps a UWP-defined world's stated temperature, so its stated
  // hydrographics should survive too.
  describe('SurfaceLiquidGenerator.reconcile', function () {
    const SurfaceLiquidGenerator = require('../hydrographics/ExoticLiquidsGenerator');

    // Hot enough that no liquid in the table is viable.
    const scorched = (fromUWP) => ({
      fromUWP,
      meanTemperature: 5000,
      size: 8,
      atmosphere: { code: 7, bar: 1 },
      hydrographics: { code: 4, percentage: 40, distribution: 5, liquid: 'Water' },
    });

    it('keeps the stated hydrographics of a UWP-defined world', function () {
      const planet = scorched(true);
      new SurfaceLiquidGenerator().reconcile(planet);
      planet.hydrographics.code.should.equal(4);
      planet.hydrographics.percentage.should.equal(40);
    });

    it('still boils a generated world dry', function () {
      const planet = scorched(false);
      new SurfaceLiquidGenerator().reconcile(planet);
      planet.hydrographics.code.should.equal(0);
      planet.hydrographics.percentage.should.equal(0);
    });
  });

  // The symptom that surfaced this: roughly 2.5% of generated systems came
  // back with a main world whose starport, population, government, law level
  // and tech level no longer matched the UWP they were defined with.
  describe('end to end', function () {
    it('never rewrites a main world defined by a top-level UWP', function () {
      const mismatches = [];

      for (let i = 0; i < 400; i++) {
        const mainWorld = generateStarSystem({ uwp: TERRESTRIAL_UWP }).mainWorld;
        if (mainWorld.uwp !== TERRESTRIAL_UWP) mismatches.push(mainWorld.uwp);
      }

      mismatches.slice(0, 5).should.deep.equal([]);
      mismatches.length.should.equal(0);
    });
  });
});
