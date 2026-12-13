'use strict';

// WBH 16: "Roll again on the column of the Star Type Determination table with
// DM+1 to determine protostar type. Change any result of O-type stars to
// B-type to avoid large protostars - these rare and massive stars pass into
// the main sequence too quickly to pass through a protostar phase."

const chai = require('chai');

const { clearCache, ROLL_CACHE } = require('../dice');
const unusualStarLookup = require('../lookups/unusualStarLookup');
const hotStarLookup = require('../lookups/hotStarLookup');

chai.should();

// d6() drains ROLL_CACHE, so a 0 followed by n makes the next twoD6() roll n.
const queueRoll = (total) => {
  ROLL_CACHE.push(0);
  ROLL_CACHE.push(total);
};

describe('Protostar type (WBH 16)', function () {
  beforeEach(() => {
    clearCache();
  });

  afterEach(() => {
    clearCache();
  });

  it('downgrades an O-type protostar to B-type', function () {
    queueRoll(2); // WBH 15 Unusual column: 2 or less -> Peculiar
    queueRoll(7); // WBH 15 Peculiar column: 7 -> Protostar
    queueRoll(11); // WBH 15 Type column with DM+1: 12 -> Hot
    queueRoll(12); // WBH 15 Hot column: 12 -> O, which must become B

    const classification = unusualStarLookup();

    classification.isProtostar.should.equal(true);
    classification.stellarType.should.equal('B');
    classification.stellarClass.should.equal('V');
  });

  it('leaves a non-O protostar type alone', function () {
    queueRoll(2); // Peculiar
    queueRoll(7); // Protostar
    queueRoll(11); // Hot
    queueRoll(10); // WBH 15 Hot column: 10 -> B already

    const classification = unusualStarLookup();

    classification.isProtostar.should.equal(true);
    classification.stellarType.should.equal('B');
  });

  it('leaves a non-protostar G-type protostar roll alone', function () {
    queueRoll(2); // Peculiar
    queueRoll(8); // Protostar
    queueRoll(8); // Type column with DM+1: 9 -> G

    const classification = unusualStarLookup();

    classification.isProtostar.should.equal(true);
    classification.stellarType.should.equal('G');
  });

  // The clamp is specific to protostars: ordinary stars may still be O-type.
  it('still allows O-type for a star that is not a protostar', function () {
    queueRoll(12); // WBH 15 Hot column: 12 -> O
    hotStarLookup({ stellarClass: 'V' }).should.equal('O');
  });
});
