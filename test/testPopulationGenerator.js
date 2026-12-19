'use strict';

const chai = require('chai');
const { clearCache, ROLL_CACHE } = require('../dice');
const PopulationGenerator = require('../population/PopulationGenerator');
const SolarSystem = require('../solarSystems/solarSystem');
const Populated = require('../solarSystems/populated');
const TerrestrialPlanet = require('../terrestrialPlanet/terrestrialPlanet');

chai.should();

const SAMPLES = 300;
const native = { nativeSophont: true };
const settlers = { nativeSophont: false };

describe('PopulationGenerator', function () {
  beforeEach(clearCache);
  afterEach(clearCache);

  it('rolls 2D-2 for settlers', function () {
    ROLL_CACHE.push(1, 1, 6, 6);
    PopulationGenerator.rollCode(settlers).should.equal(0);
    PopulationGenerator.rollCode(settlers).should.equal(10);
  });

  it('rolls 2D3+4 for natives (WBH 147)', function () {
    const codes = new Set();
    for (let i = 0; i < SAMPLES; i++) codes.add(PopulationGenerator.rollCode(native));
    [...codes].sort((a, b) => a - b).should.deep.equal([6, 7, 8, 9, 10]);
  });

  it('holds both to the limits after the DM', function () {
    PopulationGenerator.rollCode(native, { max: 4 }).should.equal(4);
    PopulationGenerator.rollCode(native, { min: 12 }).should.equal(12);
    PopulationGenerator.rollCode(native, { dm: 20, max: 15 }).should.equal(15);
    PopulationGenerator.rollCode(settlers, { dm: -20 }).should.equal(0);
  });

  it('keeps a native main world at 6+ in a populated subsector', function () {
    const zone = new Populated(true).getAllegiance(1, 1);
    for (let i = 0; i < SAMPLES; i++) {
      const system = new SolarSystem();
      const planet = new TerrestrialPlanet(6, 3);
      planet.nativeSophont = true;
      Object.defineProperty(system, 'mainWorld', { value: planet });
      system.assignMainWorldSocialCharacteristics(zone);
      system.mainWorld.population.code.should.be.within(6, 10);
    }
  });
});
