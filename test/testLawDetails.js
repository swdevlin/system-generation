'use strict';

const chai = require('chai');
const { ROLL_CACHE, clearCache } = require('../dice');
const { assignLawDetails } = require('../lawLevel/assignLawDetails');

chai.should();

const SUBCATEGORIES = [
  'weaponsAndArmour',
  'economicLaw',
  'criminalLaw',
  'privateLaw',
  'personalRights',
];

// Government 4, law level 5, TL8 and PCR 5 take no DM on any of these rolls.
const lawFor = ({ gov = 4, law = 5, tl = 8, pcr = 5, centralisation = 'U', authority = 'L' } = {}, rolls = []) => {
  clearCache();
  ROLL_CACHE.push(...rolls);
  const planet = {
    government: { code: gov, centralisation, authority },
    lawLevel: { code: law },
    techLevel: { code: tl },
    population: { concentrationRating: pcr },
  };
  assignLawDetails(planet);
  clearCache();
  return planet.lawLevel;
};

// The subcategories roll D3s, which have no cache, so their DMs are read off the range reached.
const rangeOf = (subcategory, options) => {
  const values = Array.from({ length: 1000 }, () => lawFor(options)[subcategory]);
  return [Math.min(...values), Math.max(...values)];
};

describe('assignLawDetails', function () {
  describe('judicial system (WBH 164)', function () {
    const systemFor = (options, rolls) => lawFor(options, rolls).judicialSystem;

    it('is inquisitorial on 5-, adversarial on 6-8 and traditional on 9+', function () {
      systemFor({}, [2, 3]).should.equal('I');
      systemFor({}, [3, 3]).should.equal('A');
      systemFor({}, [4, 4]).should.equal('A');
      systemFor({}, [4, 5]).should.equal('T');
    });

    for (const gov of [1, 8, 9, 10, 11, 12, 15])
      it(`government ${gov} is DM-2`, function () {
        systemFor({ gov }, [3, 4]).should.equal('I');
        systemFor({ gov }, [5, 5]).should.equal('A');
      });

    for (const gov of [13, 14])
      it(`government ${gov} is DM+4 and ignores the law level DM`, function () {
        systemFor({ gov, law: 12 }, [2, 3]).should.equal('T');
        systemFor({ gov, law: 12 }, [2, 2]).should.equal('A');
      });

    it('law level A+ is DM-4', function () {
      systemFor({ law: 10 }, [4, 5]).should.equal('I');
      systemFor({ law: 9 }, [4, 5]).should.equal('T');
    });

    it('a judicial authority is DM-2', function () {
      systemFor({ authority: 'J' }, [3, 4]).should.equal('I');
      systemFor({ authority: 'J' }, [5, 5]).should.equal('A');
    });
  });

  describe('uniformity of law (WBH 164)', function () {
    // Rolls: 2D for an inquisitorial system, which skips the secondary system roll, then 1D.
    const uniformityFor = (options, roll) => lawFor(options, [1, 1, roll]).uniformity;

    it('is always territorial in a confederal government', function () {
      for (let roll = 1; roll <= 6; roll++)
        uniformityFor({ centralisation: 'C' }, roll).should.equal('T');
    });

    it('is territorial on 1-5 and personal on 6 in a federal government', function () {
      for (let roll = 1; roll <= 5; roll++)
        uniformityFor({ centralisation: 'F' }, roll).should.equal('T');
      uniformityFor({ centralisation: 'F' }, 6).should.equal('P');
    });

    it('uses the Law Uniformity table in a unitary government', function () {
      uniformityFor({}, 2).should.equal('P');
      uniformityFor({}, 3).should.equal('T');
      uniformityFor({}, 4).should.equal('U');
      uniformityFor({ gov: 3 }, 4).should.equal('T');
      uniformityFor({ gov: 2 }, 3).should.equal('U');
    });
  });

  describe('presumption of innocence (WBH 165)', function () {
    it('is DM+2 in an adversarial system', function () {
      // Rolls: adversarial, no secondary system, uniformity, then the 2D being tested.
      lawFor({ law: 6 }, [3, 3, 1, 1, 4, 2, 2]).presumedInnocence.should.equal(true);
      lawFor({ law: 6 }, [3, 3, 1, 1, 4, 1, 2]).presumedInnocence.should.equal(false);
    });

    it('takes only the law level in an inquisitorial system', function () {
      lawFor({ law: 6 }, [1, 1, 4, 3, 3]).presumedInnocence.should.equal(true);
      lawFor({ law: 6 }, [1, 1, 4, 2, 3]).presumedInnocence.should.equal(false);
    });
  });

  describe('death penalty (WBH 165)', function () {
    const penaltyFor = (options, ...rolls) => lawFor(options, [1, 1, 4, 3, 3, ...rolls]).deathPenalty;

    it('exists on 8+', function () {
      penaltyFor({}, 4, 4).should.equal(true);
      penaltyFor({}, 3, 4).should.equal(false);
    });

    it('is DM+4 at law level 9+, whatever the government', function () {
      penaltyFor({ law: 9 }, 2, 2).should.equal(true);
      penaltyFor({ law: 8 }, 2, 2).should.equal(false);
      penaltyFor({ gov: 11, law: 5 }, 2, 2).should.equal(false);
    });

    it('applies the government 0 and law level DMs together', function () {
      penaltyFor({ gov: 0 }, 5, 6).should.equal(false);
      penaltyFor({ gov: 0, law: 9 }, 4, 4).should.equal(true);
      penaltyFor({ gov: 0, law: 9 }, 3, 4).should.equal(false);
    });
  });

  describe('subcategories (WBH 165-167)', function () {
    it('are never below 0', function () {
      for (const subcategory of SUBCATEGORIES)
        rangeOf(subcategory, { gov: 0, law: 0 })[0].should.equal(0, subcategory);
    });

    it('weapons and armour is DM-1 at PCR 0-3 and DM+1 at PCR 8+', function () {
      rangeOf('weaponsAndArmour', { pcr: 3 }).should.deep.equal([2, 6]);
      rangeOf('weaponsAndArmour', { pcr: 4 }).should.deep.equal([3, 7]);
      rangeOf('weaponsAndArmour', { pcr: 7 }).should.deep.equal([3, 7]);
      rangeOf('weaponsAndArmour', { pcr: 8 }).should.deep.equal([4, 8]);
    });
  });
});
