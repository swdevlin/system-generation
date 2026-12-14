'use strict';

const chai = require('chai');
const { computeBaseline } = require('../utils');
const { clearCache, ROLL_CACHE } = require('../dice');

chai.should();

const makeStar = (overrides = {}) =>
  Object.assign(
    {
      stellarType: 'G',
      stellarClass: 'V',
      companion: null,
      totalObjects: 17, // 16-17 takes no total worlds DM, so the table gap isolates each DM
      buildLog: [],
    },
    overrides
  );

describe('computeBaseline WBH 45 DMs', function () {
  beforeEach(() => {
    clearCache();
  });

  it('takes DM-2 when the star is a post-stellar object', function () {
    const star = makeStar({ stellarType: 'D' });
    ROLL_CACHE.push(4, 5); // 2D = 9

    computeBaseline(star).should.equal(7);
  });

  it('treats a pulsar, neutron star and black hole as post-stellar too', function () {
    for (const stellarType of ['PSR', 'NS', 'BH']) {
      clearCache();
      ROLL_CACHE.push(4, 5);
      computeBaseline(makeStar({ stellarType })).should.equal(7);
    }
  });

  it('does not take the post-stellar DM for a protostar or a brown dwarf', function () {
    for (const stellarType of ['PS', 'BD', 'L', 'T', 'Y']) {
      clearCache();
      ROLL_CACHE.push(4, 5);
      computeBaseline(makeStar({ stellarType })).should.equal(9);
    }
  });

  it('takes DM-1 for each secondary star', function () {
    const star = makeStar();
    ROLL_CACHE.push(4, 5); // 2D = 9

    computeBaseline(star, 2).should.equal(7);
  });

  it('defaults to no secondary star DM when the count is omitted', function () {
    const star = makeStar();
    ROLL_CACHE.push(4, 5);

    computeBaseline(star).should.equal(9);
  });

  it('accumulates the companion, post-stellar, secondary and total world DMs', function () {
    const star = makeStar({ stellarType: 'D', companion: { mass: 0.2 }, totalObjects: 8 });
    ROLL_CACHE.push(6, 6); // 2D = 12

    // 12 -2 companion -2 post-stellar -3 (6-9 worlds) -1 secondary = 4
    computeBaseline(star, 1).should.equal(4);
  });
});

const Star = require('../stars/star');
const { ORBIT_TYPES } = require('../utils');

describe('the secondary star DM reaches the definition-driven path', function () {
  beforeEach(() => {
    clearCache();
  });

  it('forwards the secondary count through resetNonStarBodies', function () {
    const star = new Star({ stellarClass: 'V', stellarType: 'G', subtype: 2 }, ORBIT_TYPES.PRIMARY);
    star.availableOrbits = []; // assignOrbits returns straight after computing the baseline
    ROLL_CACHE.push(4, 5); // 2D = 9

    star.resetNonStarBodies(17, null, 2);

    star.baseline.should.equal(7); // 9 - 2 secondary stars, no total worlds DM at 17
  });
});
