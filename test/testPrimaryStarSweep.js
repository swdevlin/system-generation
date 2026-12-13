'use strict';

// WBH 14-22: a broad sweep over primary star generation, guarding the
// invariants that the mis-transcribed age formulas used to violate.

const chai = require('chai');

const { primaryStarClassification } = require('../stars/determineStarClassification');
const Star = require('../stars/star');
const { ORBIT_TYPES } = require('../utils');

chai.should();

const ITERATIONS = 20000;

const sweep = () => {
  const stars = [];
  for (let i = 0; i < ITERATIONS; i++) {
    // A non-zero unusualChance exercises the Unusual column as well as the
    // Special column (WBH 15).
    const classification = primaryStarClassification({ unusualChance: 5 });
    stars.push(new Star(classification, ORBIT_TYPES.PRIMARY));
  }
  return stars;
};

describe('Primary star generation sweep', function () {
  this.timeout(30000);

  let stars;

  before(function () {
    stars = sweep();
  });

  // WBH 17-19: every type/class combination the generator can reach must have
  // a value in the mass, temperature and diameter tables. Anomalies (nebulae,
  // star clusters and the like) legitimately have none.
  it('always resolves mass, temperature and diameter for a real star', function () {
    const broken = stars.filter(
      (star) =>
        !star.isAnomaly &&
        (!Number.isFinite(star.mass) ||
          !Number.isFinite(star.diameter) ||
          !Number.isFinite(star.temperature))
    );

    broken
      .slice(0, 5)
      .map((s) => `${s.stellarType}${s.subtype} ${s.stellarClass}`)
      .should.deep.equal([]);
    broken.length.should.equal(0);
  });

  // WBH 21: ages are lifespans multiplied by a variance between 0 and 1, so a
  // negative result is impossible. The old large-star formula produced one
  // roughly 28% of the time it was used.
  it('never produces a negative or non-finite age', function () {
    const broken = stars.filter((star) => !Number.isFinite(star.age) || star.age < 0);
    broken.length.should.equal(0);
  });

  // WBH 21: "For all stars, a result of less than 0.1 Gyr results in a
  // primordial system." Landing there should be rare. Before the age fixes
  // about 5.7% of primaries were pinned to the 0.01 Gyr floor.
  it('rarely pins a star to the 0.01 Gyr age floor', function () {
    const floored = stars.filter((star) => !star.isProtostar && star.age === 0.01);
    const share = floored.length / stars.length;
    share.should.be.below(0.005);
  });

  // WBH 16: "Change any result of O-type stars to B-type to avoid large
  // protostars."
  it('never generates an O-type protostar', function () {
    stars.filter((star) => star.isProtostar && star.stellarType === 'O').length.should.equal(0);
  });

  // WBH 16: Class IV is limited to types B0 to K4, Class VI excludes A and F.
  it('respects the Class IV and Class VI type restrictions', function () {
    for (const star of stars) {
      if (star.stellarClass === 'IV') {
        ['O', 'M'].should.not.include(star.stellarType);
        if (star.stellarType === 'K') star.subtype.should.be.at.most(4);
      }
      if (star.stellarClass === 'VI') ['A', 'F'].should.not.include(star.stellarType);
    }
  });
});
