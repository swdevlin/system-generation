'use strict';

const chai = require('chai');
const { gasGiantQuantity } = require('../gasGiants/gasGiant');
const { clearCache, ROLL_CACHE } = require('../dice');

chai.should();

// gasGiantQuantity reads only stars, primaryStar and starCount, so a light stand-in keeps
// these tests on the DM arithmetic rather than on system assembly.
const system = (stars) => ({
  stars,
  primaryStar: stars[0],
  get starCount() {
    let count = 0;
    for (const star of stars) {
      count++;
      if (star.companion) count++;
    }
    return count;
  },
});

const classV = (stellarType = 'G') => ({ stellarType, stellarClass: 'V' });

describe('gasGiantQuantity', function () {
  beforeEach(() => {
    clearCache();
  });

  // WBH 37 - roll 1D and indicate existence on a 2+.
  describe('existence', function () {
    it('has no gas giants on a 1', function () {
      ROLL_CACHE.push(1);
      gasGiantQuantity(system([classV()])).should.equal(0);
    });

    it('rolls for quantity on a 2', function () {
      ROLL_CACHE.push(2);
      ROLL_CACHE.push(3, 3); // 2D = 6, +1 single Class V = 7 -> 3
      gasGiantQuantity(system([classV()])).should.equal(3);
    });
  });

  // WBH 37, Gas Giant Quantity: 4- is 1, 5-6 is 2, 7-8 is 3, 9-11 is 4, 12 is 5, 13+ is 6.
  describe('the quantity table', function () {
    const rows = [
      [2, 1],
      [4, 1],
      [5, 2],
      [6, 2],
      [7, 3],
      [8, 3],
      [9, 4],
      [11, 4],
      [12, 5],
    ];

    for (const [roll, quantity] of rows) {
      it(`a 2D of ${roll} gives ${quantity}`, function () {
        ROLL_CACHE.push(6); // exists
        // Two stars, so no DM applies at all.
        ROLL_CACHE.push(roll - 1, 1);
        gasGiantQuantity(system([classV(), classV()])).should.equal(quantity);
      });
    }

    it('gives 6 on a modified 13+', function () {
      ROLL_CACHE.push(6);
      ROLL_CACHE.push(6, 6); // 12, +1 single Class V = 13
      gasGiantQuantity(system([classV()])).should.equal(6);
    });
  });

  describe('the quantity DMs', function () {
    // WBH 37 - "System consists of a single Class V star: DM+1".
    it('adds DM+1 for a lone Class V star', function () {
      ROLL_CACHE.push(6);
      ROLL_CACHE.push(3, 3); // 6 + 1 = 7 -> 3
      gasGiantQuantity(system([classV()])).should.equal(3);
    });

    it('does not add it when the lone star has a companion', function () {
      ROLL_CACHE.push(6);
      ROLL_CACHE.push(3, 3); // 6 + 0 = 6 -> 2
      const primary = classV();
      primary.companion = classV();
      gasGiantQuantity(system([primary])).should.equal(2);
    });

    it('does not add it when the lone star is not Class V', function () {
      ROLL_CACHE.push(6);
      ROLL_CACHE.push(3, 3); // 6 -> 2
      gasGiantQuantity(system([{ stellarType: 'M', stellarClass: 'III' }])).should.equal(2);
    });

    // WBH 37 - "Primary star is a brown dwarf: DM-2".
    it('subtracts 2 for a brown dwarf primary', function () {
      ROLL_CACHE.push(6);
      ROLL_CACHE.push(3, 3); // 6 - 2 = 4 -> 1
      gasGiantQuantity(system([{ stellarType: 'BD' }])).should.equal(1);
    });

    it('subtracts 2 for an L-type primary', function () {
      ROLL_CACHE.push(6);
      ROLL_CACHE.push(3, 3);
      gasGiantQuantity(system([{ stellarType: 'L' }])).should.equal(1);
    });

    // WBH 37 - "Primary star is a post-stellar object: DM-2" plus "Total number of
    // post-stellar object(s): DM-1 per post-stellar object (including primary star)".
    it('subtracts 3 for a lone white dwarf primary', function () {
      ROLL_CACHE.push(6);
      ROLL_CACHE.push(5, 5); // 10 - 2 - 1 = 7 -> 3
      gasGiantQuantity(system([{ stellarType: 'D' }])).should.equal(3);
    });

    it('subtracts a further 1 for a second post-stellar object', function () {
      ROLL_CACHE.push(6);
      ROLL_CACHE.push(5, 5); // 10 - 2 - 2 = 6 -> 2
      gasGiantQuantity(system([{ stellarType: 'D' }, { stellarType: 'NS' }])).should.equal(2);
    });

    it('counts a post-stellar companion', function () {
      ROLL_CACHE.push(6);
      ROLL_CACHE.push(5, 5); // 10 - 2 - 2 = 6 -> 2
      const primary = { stellarType: 'D', companion: { stellarType: 'PSR' } };
      gasGiantQuantity(system([primary])).should.equal(2);
    });

    it('counts post-stellar objects when the primary is an ordinary star', function () {
      ROLL_CACHE.push(6);
      ROLL_CACHE.push(5, 5); // 10 - 1 = 9 -> 4
      gasGiantQuantity(system([classV(), { stellarType: 'BH' }])).should.equal(4);
    });

    // WBH 37 - "System consists of four or more stars: DM-1".
    it('subtracts 1 for four stars', function () {
      ROLL_CACHE.push(6);
      ROLL_CACHE.push(3, 3); // 6 - 1 = 5 -> 2
      gasGiantQuantity(system([classV(), classV(), classV(), classV()])).should.equal(2);
    });

    it('counts companions towards the four-star DM', function () {
      ROLL_CACHE.push(6);
      ROLL_CACHE.push(3, 3); // 6 - 1 = 5 -> 2
      const a = classV();
      a.companion = classV();
      const b = classV();
      b.companion = classV();
      gasGiantQuantity(system([a, b])).should.equal(2);
    });

    it('does not subtract for three stars', function () {
      ROLL_CACHE.push(6);
      ROLL_CACHE.push(3, 3); // 6 -> 2
      gasGiantQuantity(system([classV(), classV(), classV()])).should.equal(2);
    });

    // The book lists these DMs as a table, so they accumulate.
    it('accumulates the brown dwarf and four-star DMs', function () {
      ROLL_CACHE.push(6);
      ROLL_CACHE.push(5, 5); // 10 - 2 - 1 = 7 -> 3
      const stars = [{ stellarType: 'BD' }, classV(), classV(), classV()];
      gasGiantQuantity(system(stars)).should.equal(3);
    });

    it('accumulates the post-stellar primary, object count and four-star DMs', function () {
      ROLL_CACHE.push(6);
      ROLL_CACHE.push(6, 6); // 12 - 2 - 2 - 1 = 7 -> 3
      const stars = [{ stellarType: 'D' }, { stellarType: 'D' }, classV(), classV()];
      gasGiantQuantity(system(stars)).should.equal(3);
    });

    it('never returns fewer than 1 gas giant once one is present', function () {
      ROLL_CACHE.push(6);
      ROLL_CACHE.push(1, 1); // 2 - 2 - 1 = -1, still the 4- row
      gasGiantQuantity(system([{ stellarType: 'D' }])).should.equal(1);
    });
  });
});
