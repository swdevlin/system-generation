'use strict';

// WBH 20-22: system age, main sequence lifespan, subgiant lifespan, giant
// lifespan and the age floor.

const chai = require('chai');

const { StarAgeGenerator } = require('../stars/StarAgeGenerator');

chai.should();

const ITERATIONS = 20000;

const stub = (mass, stellarClass, isProtostar = false) => ({
  mass,
  stellarClass,
  isProtostar,
});

const ages = (star) => {
  const generator = new StarAgeGenerator();
  const results = [];
  for (let i = 0; i < ITERATIONS; i++) results.push(generator.generate(star));
  return results;
};

describe('StarAgeGenerator', function () {
  describe('lifespan formulas', function () {
    // WBH 21: Main Sequence Lifespan = 10 / Mass^2.5 Gyr.
    it('computes main sequence lifespan as 10 / mass^2.5', function () {
      StarAgeGenerator.mainSequenceLifespan(1).should.equal(10);
      // WBH 21 worked example: "Zed's computed lifespan is 10 / 0.929^2.5 or
      // 12.022 billion years."
      StarAgeGenerator.mainSequenceLifespan(0.929).should.be.approximately(12.022, 0.001);
    });

    // WBH 21: Subgiant Lifespan = Main Sequence Lifespan / (4 + Mass).
    it('computes subgiant lifespan as main sequence lifespan / (4 + mass)', function () {
      for (const mass of [0.8, 1, 1.5, 2.5, 5, 20]) {
        const expected = StarAgeGenerator.mainSequenceLifespan(mass) / (4 + mass);
        StarAgeGenerator.subgiantLifespan(mass).should.be.approximately(expected, 1e-12);
      }
      StarAgeGenerator.subgiantLifespan(1).should.be.approximately(2, 1e-12);
      StarAgeGenerator.subgiantLifespan(2.5).should.be.approximately(0.1556, 0.0001);
    });

    // WBH 22: Giant Lifespan = Main Sequence Lifespan / (10 x Mass^3).
    it('computes giant lifespan as main sequence lifespan / (10 x mass^3)', function () {
      for (const mass of [0.8, 1, 1.5, 2.5]) {
        const expected = StarAgeGenerator.mainSequenceLifespan(mass) / (10 * mass ** 3);
        StarAgeGenerator.giantLifespan(mass).should.be.approximately(expected, 1e-12);
      }
      StarAgeGenerator.giantLifespan(1).should.be.approximately(1, 1e-12);
    });

    // WBH 22 states the same three terms a second time, consolidated:
    // Star Final Age = 10 / Mass^2.5 x (1 + 1/(4 + Mass) + 1/(10 x Mass^3)).
    // The three helpers must sum to it.
    it('agrees with the consolidated Star Final Age formula', function () {
      for (const mass of [0.8, 1, 1.5, 2.5, 5]) {
        const consolidated =
          (10 / mass ** 2.5) * (1 + 1 / (4 + mass) + 1 / (10 * mass ** 3));
        const summed =
          StarAgeGenerator.mainSequenceLifespan(mass) +
          StarAgeGenerator.subgiantLifespan(mass) +
          StarAgeGenerator.giantLifespan(mass);
        summed.should.be.approximately(consolidated, 1e-9);
      }
    });
  });

  // WBH 21: Small Star Age = 1D x 2 + D3 - 2 + d10/10 Gyr.
  // Range 1.1 (1x2 + 1 - 2 + 0.1) to 14.0 (6x2 + 3 - 2 + 1.0).
  describe('small stars (mass 0.9 or less)', function () {
    it('stays within the 1.1 to 14.0 Gyr range of the formula', function () {
      const results = ages(stub(0.8, 'V'));
      Math.min(...results).should.be.at.least(1.1);
      Math.max(...results).should.be.at.most(14);
    });

    it('reaches both ends of that range', function () {
      const results = ages(stub(0.8, 'V'));
      Math.min(...results).should.be.at.most(2);
      Math.max(...results).should.be.at.least(13);
    });

    // The old formula divided where the book adds, giving a mean near 3.15 Gyr
    // instead of 7.56. Guard the distribution, not just the bounds.
    it('averages around 7.5 Gyr', function () {
      const results = ages(stub(0.8, 'V'));
      const mean = results.reduce((sum, v) => sum + v, 0) / results.length;
      mean.should.be.approximately(7.56, 0.25);
    });

    it('uses this branch at exactly mass 0.9', function () {
      // WBH 21: the other formula is for "those of mass above 0.9".
      Math.max(...ages(stub(0.9, 'V'))).should.be.at.most(14);
    });
  });

  // WBH 21: Large Star Age = Main Sequence Lifespan x ((1D - 1 + 1D/6) / 6),
  // a linear variance strictly between 0 and 1.
  describe('large stars (mass above 0.9)', function () {
    it('never produces a negative age', function () {
      for (const mass of [1, 2.5, 5, 18, 90]) {
        Math.min(...ages(stub(mass, 'V'))).should.be.at.least(0);
      }
    });

    it('never exceeds the main sequence lifespan', function () {
      const mass = 1;
      const msl = StarAgeGenerator.mainSequenceLifespan(mass);
      Math.max(...ages(stub(mass, 'V'))).should.be.at.most(msl);
    });

    it('spreads the variance across most of the 0 to 1 range', function () {
      const mass = 1;
      const msl = StarAgeGenerator.mainSequenceLifespan(mass);
      const results = ages(stub(mass, 'V'));
      const mean = results.reduce((sum, v) => sum + v, 0) / results.length / msl;

      mean.should.be.approximately(0.5, 0.05);
      (Math.min(...results) / msl).should.be.at.most(0.1);
      (Math.max(...results) / msl).should.be.at.least(0.9);
    });
  });

  // WBH 22: Total Class IV Star Age =
  // Main Sequence Lifespan + Subgiant Lifespan x Variance between 0 and 1.
  describe('subgiants (Class IV)', function () {
    it('is at least the main sequence lifespan and at most that plus the subgiant phase', function () {
      const mass = 1.5;
      const msl = StarAgeGenerator.mainSequenceLifespan(mass);
      const subgiant = StarAgeGenerator.subgiantLifespan(mass);
      const results = ages(stub(mass, 'IV'));

      Math.min(...results).should.be.at.least(Math.round(msl * 100) / 100 - 0.01);
      Math.max(...results).should.be.at.most(msl + subgiant + 0.01);
    });
  });

  // WBH 22: Total Class III Star Age =
  // Main Sequence Lifespan + Subgiant Lifespan + Giant Lifespan x Variance.
  describe('giants (Class III)', function () {
    it('includes the whole subgiant phase plus part of the giant phase', function () {
      const mass = 1.5;
      const msl = StarAgeGenerator.mainSequenceLifespan(mass);
      const subgiant = StarAgeGenerator.subgiantLifespan(mass);
      const giant = StarAgeGenerator.giantLifespan(mass);
      const results = ages(stub(mass, 'III'));

      Math.min(...results).should.be.at.least(Math.round((msl + subgiant) * 100) / 100 - 0.01);
      Math.max(...results).should.be.at.most(msl + subgiant + giant + 0.01);
    });
  });

  // WBH 21: "Any star with a mass of less than 4.7 should use 0.01 Gyr as a
  // minimum age value; anything younger would be a protostar."
  describe('the 0.01 Gyr floor', function () {
    it('never returns an age below 0.01 Gyr for a star under 4.7 solar masses', function () {
      for (const mass of [1, 2.5, 4.6]) {
        Math.min(...ages(stub(mass, 'V'))).should.be.at.least(0.01);
      }
    });
  });

  // WBH 22, Special and Unusual Object Age by Type: Protostar = 10 million
  // years / 2d10, i.e. 0.0005 to 0.005 Gyr. The 0.01 Gyr floor must not apply,
  // since the floor exists precisely to keep ordinary stars out of this band.
  describe('protostars', function () {
    it('ages between 0.0005 and 0.005 Gyr, below the ordinary floor', function () {
      const results = ages(stub(1, 'V', true));
      Math.min(...results).should.be.at.least(0.0005);
      Math.max(...results).should.be.at.most(0.005);
    });

    it('keeps enough precision to be non-zero', function () {
      ages(stub(1, 'V', true)).every((age) => age > 0).should.equal(true);
    });
  });
});
