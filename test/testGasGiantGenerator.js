'use strict';

const chai = require('chai');
const { GasGiantGenerator } = require('../gasGiants/GasGiantGenerator');
const { clearCache, ROLL_CACHE, queueRandomInt } = require('../dice');
const { EARTH_DIAMETER } = require('../utils');

chai.should();

// A primary that attracts none of the sizing DMs.
const plainPrimary = { stellarType: 'G', stellarClass: 'V' };

describe('GasGiantGenerator', function () {
  beforeEach(() => {
    clearCache();
  });

  // WBH 55, Gas Giant Sizing: 2- small, 3-4 medium, 5+ large.
  describe('size category thresholds', function () {
    const expected = {
      1: 'GS',
      2: 'GS',
      3: 'GM',
      4: 'GM',
      5: 'GL',
      6: 'GL',
    };

    for (const [roll, size] of Object.entries(expected)) {
      it(`a 1D roll of ${roll} is ${size}`, function () {
        ROLL_CACHE.push(Number(roll));
        GasGiantGenerator.rollSize({ primaryStar: plainPrimary, spread: 1 }).should.equal(size);
      });
    }
  });

  // WBH 55 - "Primary star is a Brown Dwarf, M-type Class V star, or any Class VI star: DM-1".
  describe('the primary star sizing DM', function () {
    const penalised = [
      ['a BD brown dwarf', { stellarType: 'BD' }],
      ['an L brown dwarf', { stellarType: 'L' }],
      ['a T brown dwarf', { stellarType: 'T' }],
      ['a Y brown dwarf', { stellarType: 'Y' }],
      ['an M-type Class V star', { stellarType: 'M', stellarClass: 'V' }],
      ['a Class VI star', { stellarType: 'K', stellarClass: 'VI' }],
    ];

    for (const [label, primaryStar] of penalised) {
      it(`takes DM-1 for ${label}`, function () {
        ROLL_CACHE.push(5); // 5 would be GL; the DM drops it to 4, a GM
        GasGiantGenerator.rollSize({ primaryStar, spread: 1 }).should.equal('GM');
      });
    }

    it('does not penalise an M-type star that is not Class V', function () {
      ROLL_CACHE.push(5);
      GasGiantGenerator.rollSize({
        primaryStar: { stellarType: 'M', stellarClass: 'III' },
        spread: 1,
      }).should.equal('GL');
    });

    it('applies only one DM when the primary matches more than one condition', function () {
      // The book lists brown dwarf / M V / Class VI as a single DM-1, not one each.
      ROLL_CACHE.push(5);
      GasGiantGenerator.rollSize({
        primaryStar: { stellarType: 'M', stellarClass: 'VI' },
        spread: 1,
      }).should.equal('GM');
    });
  });

  // WBH 55 - "System Spread is less than 0.1: DM-1".
  describe('the spread sizing DM', function () {
    it('takes DM-1 when the spread is below 0.1', function () {
      ROLL_CACHE.push(5);
      GasGiantGenerator.rollSize({ primaryStar: plainPrimary, spread: 0.05 }).should.equal('GM');
    });

    it('takes no DM at a spread of exactly 0.1', function () {
      ROLL_CACHE.push(5);
      GasGiantGenerator.rollSize({ primaryStar: plainPrimary, spread: 0.1 }).should.equal('GL');
    });

    it('stacks with the primary star DM', function () {
      ROLL_CACHE.push(6); // 6 - 1 - 1 = 4, a GM
      GasGiantGenerator.rollSize({
        primaryStar: { stellarType: 'M', stellarClass: 'V' },
        spread: 0.05,
      }).should.equal('GM');
    });
  });

  // WBH 55, second roll (diameter), as a factor of Terra's diameter.
  describe('diameter', function () {
    it('rolls D3+D3 for a small gas giant', function () {
      queueRandomInt(1, 3, 1, 3);
      GasGiantGenerator.rollDiameter('GS').should.equal(4);
    });

    it('rolls 1D+6 for a medium gas giant', function () {
      ROLL_CACHE.push(5);
      GasGiantGenerator.rollDiameter('GM').should.equal(11);
    });

    it('rolls 2D+6 for a large gas giant', function () {
      ROLL_CACHE.push(4, 4);
      GasGiantGenerator.rollDiameter('GL').should.equal(14);
    });

    it('stays inside the book ranges', function () {
      for (let i = 0; i < 500; i++) {
        GasGiantGenerator.rollDiameter('GS').should.be.within(2, 6);
        GasGiantGenerator.rollDiameter('GM').should.be.within(7, 12);
        GasGiantGenerator.rollDiameter('GL').should.be.within(8, 18);
      }
    });
  });

  // WBH 55, third roll (mass), as a multiple of Terra's mass.
  describe('mass', function () {
    it('rolls 5 x (1D+1) for a small gas giant', function () {
      ROLL_CACHE.push(3);
      GasGiantGenerator.rollMass('GS').should.equal(20);
    });

    it('rolls 20 x (3D-1) for a medium gas giant', function () {
      ROLL_CACHE.push(3, 3, 3);
      GasGiantGenerator.rollMass('GM').should.equal(160);
    });

    it('rolls D3 x 50 x (3D+4) for a large gas giant', function () {
      queueRandomInt(1, 3, 2);
      ROLL_CACHE.push(2, 3, 3); // 3D = 8
      GasGiantGenerator.rollMass('GL').should.equal(1200);
    });

    it('stays inside the book ranges', function () {
      for (let i = 0; i < 500; i++) {
        GasGiantGenerator.rollMass('GS').should.be.within(10, 35);
        GasGiantGenerator.rollMass('GM').should.be.within(40, 340);
        GasGiantGenerator.rollMass('GL').should.be.within(350, 4000);
      }
    });

    // WBH 55 - an initial mass of 3,000+ is rerolled as 4,000 - (2D-2) x 200.
    it('caps an initial mass of 3,000 or more', function () {
      queueRandomInt(1, 3, 3);
      ROLL_CACHE.push(6, 6, 4); // 3D = 16 -> 3 x 50 x 20 = 3,000
      ROLL_CACHE.push(6, 6); // 2D = 12 -> 4,000 - 2,000
      GasGiantGenerator.rollMass('GL').should.equal(2000);
    });

    it('leaves the cap at 4,000 on the lowest reroll', function () {
      queueRandomInt(1, 3, 3);
      ROLL_CACHE.push(6, 6, 4); // 3D = 16 -> 3,000
      ROLL_CACHE.push(1, 1); // 2D = 2 -> 4,000 - 0
      GasGiantGenerator.rollMass('GL').should.equal(4000);
    });

    it('does not cap an initial mass below 3,000', function () {
      queueRandomInt(1, 3, 2);
      ROLL_CACHE.push(6, 6, 6); // 2 x 50 x 22 = 2,200
      GasGiantGenerator.rollMass('GL').should.equal(2200);
    });
  });

  describe('generate', function () {
    it('builds a gas giant with the diameter in km and the mass in Terran masses', function () {
      ROLL_CACHE.push(5); // 1D+6 = 11 diameters
      ROLL_CACHE.push(3, 3, 3); // 20 x (9-1) = 160 masses
      const gg = new GasGiantGenerator().generate({ size: 'GM' });

      gg.code.should.equal('GM');
      gg.diameter.should.equal(EARTH_DIAMETER * 11);
      gg.mass.should.equal(160);
    });

    it('honours a size handed to it rather than rolling one', function () {
      const gg = new GasGiantGenerator().generate({ size: 'GS' });
      gg.code.should.equal('GS');
    });

    it('rolls a size when none is given', function () {
      ROLL_CACHE.push(6); // the size roll
      const gg = new GasGiantGenerator().generate({ primaryStar: plainPrimary, spread: 1 });
      gg.code.should.equal('GL');
    });
  });

  // WBH 55/56 - gas giants are recorded as GS#, GM# or GL#, where # is the diameter in
  // Terran units written in hex: the book's worked example prints GLE, GLC, GMB and GS4.
  describe('sizeCode', function () {
    it('writes a single digit diameter plainly', function () {
      queueRandomInt(1, 3, 1, 3);
      const gg = new GasGiantGenerator().generate({ size: 'GS' });
      gg.sizeCode.should.equal('GS4');
    });

    it('writes a diameter of 14 in hex', function () {
      ROLL_CACHE.push(4, 4); // 2D+6 = 14
      const gg = new GasGiantGenerator().generate({ size: 'GL' });
      gg.sizeCode.should.equal('GLE');
    });

    it('writes a diameter of 11 in hex', function () {
      ROLL_CACHE.push(5); // 1D+6 = 11
      const gg = new GasGiantGenerator().generate({ size: 'GM' });
      gg.sizeCode.should.equal('GMB');
    });
  });
});
