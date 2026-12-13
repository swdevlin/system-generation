'use strict';

// WBH 82: Taint Subtype table.
//
// 2D+DM | Taint Subtype       | Code
// 2-    | Low Oxygen          | L
// 3     | Radioactivity       | R
// 4     | Biologic            | B
// 5     | Gas Mix             | G
// 6     | Particulates        | P
// 7     | Gas Mix             | G
// 8     | Sulphur Compounds   | S
// 9     | Biologic            | B
// 10    | Particulates        | P
// 11    | Radioactivity       | R
// 12+   | High Oxygen         | H
//
// Atmosphere 4 rolls at DM-2, atmosphere 9 at DM+2.

const chai = require('chai');

const { clearCache, ROLL_CACHE } = require('../dice');
const { determineTaint } = require('../atmosphere/taint');

chai.should();

// d6() drains ROLL_CACHE, so a 0 followed by n makes the next twoD6() roll n.
const queueRoll = (total) => {
  ROLL_CACHE.push(0);
  ROLL_CACHE.push(total);
};

// determineTaint rolls three times: subtype, then severity, then persistence.
// Only the first is under test here; the other two are pinned so they drain
// cleanly.
const taintFor = (subtypeRoll, atmosphereCode = 7) => {
  clearCache();
  queueRoll(subtypeRoll);
  queueRoll(7);
  queueRoll(7);
  return determineTaint({ code: atmosphereCode });
};

describe('Taint subtype (WBH 82)', function () {
  afterEach(() => {
    clearCache();
  });

  const TABLE = [
    [2, 'Low Oxygen', 'L'],
    [3, 'Radioactivity', 'R'],
    [4, 'Biological', 'B'],
    [5, 'Gas Mix', 'G'],
    [6, 'Particulates', 'P'],
    [7, 'Gas Mix', 'G'],
    [8, 'Sulphur Compounds', 'S'],
    [9, 'Biological', 'B'],
    [10, 'Particulates', 'P'],
    [11, 'Radioactivity', 'R'],
    [12, 'High Oxygen', 'H'],
  ];

  for (const [roll, subtype, code] of TABLE) {
    it(`rolls ${roll} to ${subtype} (${code})`, function () {
      const taint = taintFor(roll);
      taint.subtype.should.equal(subtype);
      taint.code.should.equal(code);
    });
  }

  // The bug this test exists for: a roll of 6 fell through the table and left
  // the world with an empty taint, i.e. a tainted atmosphere code with no
  // taint. 5 of 36 rolls -- about 14% of every tainted world.
  it('never leaves a taint without a subtype', function () {
    for (const atmosphereCode of [2, 4, 7, 9]) {
      for (let i = 0; i < 2000; i++) {
        clearCache();
        const taint = determineTaint({ code: atmosphereCode });
        taint.code.should.not.equal('');
        taint.subtype.should.not.equal('');
      }
    }
  });

  describe('atmosphere DMs', function () {
    // WBH 82: Atmosphere 4 rolls at DM-2.
    it('applies DM-2 for atmosphere 4', function () {
      taintFor(8, 4).code.should.equal('P'); // 8 - 2 = 6, Particulates
      taintFor(4, 4).code.should.equal('L'); // 4 - 2 = 2, Low Oxygen
    });

    // WBH 82: Atmosphere 9 rolls at DM+2.
    it('applies DM+2 for atmosphere 9', function () {
      taintFor(4, 9).code.should.equal('P'); // 4 + 2 = 6, Particulates
      taintFor(10, 9).code.should.equal('H'); // 10 + 2 = 12, High Oxygen
    });

    it('applies no DM for atmospheres 2 and 7', function () {
      taintFor(6, 2).code.should.equal('P');
      taintFor(6, 7).code.should.equal('P');
    });
  });

  // WBH 82: rolls below 2 and above 12 clamp to the end rows.
  describe('clamping past the ends of the table', function () {
    it('treats anything below 2 as Low Oxygen', function () {
      taintFor(2, 4).code.should.equal('L'); // 2 - 2 = 0
    });

    it('treats anything above 12 as High Oxygen', function () {
      taintFor(12, 9).code.should.equal('H'); // 12 + 2 = 14
    });
  });
});
