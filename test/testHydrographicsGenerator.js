'use strict';

const chai = require('chai');
const HydrographicsGenerator = require('../hydrographics/HydrographicsGenerator');
const SurfaceDistribution = require('../hydrographics/SurfaceDistribution');
const { ROLL_CACHE, clearCache } = require('../dice');

chai.should();

// WBH 99 - Hydrographics Ranges
const WBH_RANGES = {
  0: [0, 5],
  1: [6, 15],
  2: [16, 25],
  3: [26, 35],
  4: [36, 45],
  5: [46, 55],
  6: [56, 65],
  7: [66, 75],
  8: [76, 85],
  9: [86, 95],
  10: [96, 100],
};

function makePlanet(overrides = {}) {
  return {
    size: 7,
    meanTemperature: 288,
    atmosphere: { code: 6, bar: 1, subtype: null },
    hydrographics: { code: null, distribution: null },
    ...overrides,
  };
}

// atmosphere code 6 means the rolled code is (2D - 7) + 6, so queue the two d6 that give it
function queueCode(code) {
  const sum = code + 1;
  ROLL_CACHE.push(sum - 6, 6);
}

describe('HydrographicsGenerator', function () {
  afterEach(function () {
    clearCache();
  });

  describe('size (WBH 99)', function () {
    it('gives Size 0 and 1 worlds a Hydrographics code of 0', function () {
      for (const size of [0, 1]) {
        const h = new HydrographicsGenerator().generate(null, makePlanet({ size }));
        h.code.should.equal(0);
        h.percentage.should.equal(0);
      }
    });

    it('gives bodies smaller than Size 0 a Hydrographics code of 0', function () {
      for (const size of ['S', 'R']) {
        for (let i = 0; i < 200; i++) {
          const h = new HydrographicsGenerator().generate(null, makePlanet({ size }));
          h.code.should.equal(0);
          h.percentage.should.equal(0);
        }
      }
    });

    it('still rolls for Size 2 and above', function () {
      let nonZero = 0;
      for (let i = 0; i < 200; i++)
        if (new HydrographicsGenerator().generate(null, makePlanet({ size: 2 })).code > 0)
          nonZero++;
      nonZero.should.be.above(0);
    });
  });

  describe('percentage (WBH 99)', function () {
    it('matches the Hydrographics Ranges table', function () {
      for (let code = 0; code <= 10; code++) {
        const [low, high] = WBH_RANGES[code];
        let min = Infinity;
        let max = -Infinity;
        for (let i = 0; i < 5000; i++) {
          const p = HydrographicsGenerator.percentage(code, 7);
          p.should.be.within(low, high);
          if (p < min) min = p;
          if (p > max) max = p;
        }
        min.should.equal(low);
        max.should.equal(high);
      }
    });

    it('weights Hydrographics 0 towards no liquid at all', function () {
      let dry = 0;
      for (let i = 0; i < 5000; i++) if (HydrographicsGenerator.percentage(0, 7) === 0) dry++;
      (dry / 5000).should.be.within(0.4, 0.6);
    });

    it('weights Hydrographics A towards a wholly covered world', function () {
      let full = 0;
      for (let i = 0; i < 5000; i++) if (HydrographicsGenerator.percentage(10, 7) === 100) full++;
      (full / 5000).should.be.within(0.5, 0.7);
    });

    it('always covers a world above Size 9 with Hydrographics A completely', function () {
      for (let i = 0; i < 500; i++) HydrographicsGenerator.percentage(10, 10).should.equal(100);
    });
  });

  describe('temperature DMs (WBH 99)', function () {
    const generator = new HydrographicsGenerator();

    it('applies no DM to a temperate world', function () {
      generator.temperatureDM(makePlanet({ meanTemperature: 288 })).should.equal(0);
    });

    it('applies DM-2 to a hot world', function () {
      generator.temperatureDM(makePlanet({ meanTemperature: 320 })).should.equal(-2);
      generator.temperatureDM(makePlanet({ meanTemperature: 304 })).should.equal(-2);
      generator.temperatureDM(makePlanet({ meanTemperature: 353 })).should.equal(-2);
    });

    it('applies DM-6 to a boiling world', function () {
      generator.temperatureDM(makePlanet({ meanTemperature: 354 })).should.equal(-6);
      generator.temperatureDM(makePlanet({ meanTemperature: 500 })).should.equal(-6);
    });

    it('applies no DM when the temperature is not yet known', function () {
      generator.temperatureDM(makePlanet({ meanTemperature: undefined })).should.equal(0);
    });

    it('ignores the DMs for a very dense (D) atmosphere', function () {
      const planet = makePlanet({
        meanTemperature: 500,
        atmosphere: { code: 13, bar: 5, subtype: null },
      });
      generator.temperatureDM(planet).should.equal(0);
    });

    it('ignores the DMs for the panthalassic subtype of an unusual (F) atmosphere', function () {
      const planet = makePlanet({
        meanTemperature: 500,
        atmosphere: { code: 15, bar: 5, subtype: '7' },
      });
      generator.temperatureDM(planet).should.equal(0);
      planet.atmosphere.subtype = '7+2';
      generator.temperatureDM(planet).should.equal(0);
    });

    it('does not exempt other unusual subtypes', function () {
      const planet = makePlanet({
        meanTemperature: 500,
        atmosphere: { code: 15, bar: 5, subtype: '8' },
      });
      generator.temperatureDM(planet).should.equal(-6);
    });

    it('treats a runaway greenhouse world as boiling (WBH 81)', function () {
      const planet = makePlanet({ meanTemperature: 288, runawayGreenhouse: true });
      generator.temperatureDM(planet).should.equal(-6);
    });

    it('reduces the rolled code by the temperature DM', function () {
      queueCode(10);
      const hot = new HydrographicsGenerator().generate(null, makePlanet({ meanTemperature: 320 }));
      hot.code.should.equal(8);

      clearCache();
      queueCode(10);
      const boiling = new HydrographicsGenerator().generate(
        null,
        makePlanet({ meanTemperature: 400 })
      );
      boiling.code.should.equal(4);
    });
  });

  describe('surface distribution (WBH 100)', function () {
    it('rolls 2D-2 and reports the row', function () {
      for (let i = 0; i < 500; i++) {
        const h = new HydrographicsGenerator().generate(null, makePlanet());
        if (h.code === 0) continue;
        h.distribution.roll.should.be.within(0, 10);
        h.distribution.description.should.equal(
          SurfaceDistribution.forRoll(h.distribution.roll).description
        );
      }
    });

    it('leaves the distribution unrolled on a dry world', function () {
      const h = new HydrographicsGenerator().generate(null, makePlanet({ size: 1 }));
      chai.expect(h.distribution).to.be.null;
    });

    it('names no surface liquid on a world the roll leaves dry', function () {
      const h = new HydrographicsGenerator().generate(
        null,
        makePlanet({ hydrographics: { code: 0, distribution: null } })
      );
      h.code.should.equal(0);
      h.liquid.should.equal('');
    });

    it('keeps a distribution supplied by the caller', function () {
      const supplied = { roll: 3, description: 'Scattered', effect: 'supplied' };
      const h = new HydrographicsGenerator().generate(
        null,
        makePlanet({ hydrographics: { code: 7, distribution: supplied } })
      );
      h.distribution.roll.should.equal(3);
      h.distribution.description.should.equal('Scattered');
      h.distribution.effect.should.equal('supplied');
    });
  });

  describe('fundamental geography (WBH 100)', function () {
    const generator = new HydrographicsGenerator();

    it('makes a world ocean of Hydrographics 6 and above', function () {
      for (let code = 6; code <= 10; code++)
        for (let i = 0; i < 100; i++)
          generator.rollGeography(code, code * 10).should.equal('ocean');
    });

    it('makes a world continent of Hydrographics 4 and below', function () {
      for (let code = 1; code <= 4; code++)
        for (let i = 0; i < 100; i++) generator.rollGeography(code, code * 10).should.equal('land');
    });

    it('rolls 1D for Hydrographics 5', function () {
      const seen = new Set();
      for (let i = 0; i < 500; i++) seen.add(generator.rollGeography(5, 48));
      seen.should.have.property('size', 2);
    });

    it('rolls 1D when the percentage is exactly 50', function () {
      const seen = new Set();
      for (let i = 0; i < 500; i++) seen.add(generator.rollGeography(9, 50));
      seen.should.have.property('size', 2);
    });

    it('records the geography on a generated world', function () {
      queueCode(7);
      const h = new HydrographicsGenerator().generate(null, makePlanet());
      h.geography.should.equal('ocean');
    });

    it('leaves the geography unset on a dry world', function () {
      const h = new HydrographicsGenerator().generate(null, makePlanet({ size: 1 }));
      chai.expect(h.geography).to.be.null;
    });
  });
});
