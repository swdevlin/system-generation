'use strict';

const chai = require('chai');
const { clearCache, ROLL_CACHE } = require('../dice');
const { ORBIT_TYPES, STELLAR_TYPES, orbitToAU } = require('../utils');
const CompanionStarGenerator = require('../stars/CompanionStarGenerator');
const { multiStarClassification } = require('../stars/determineStarClassification');
const Star = require('../stars/star');

chai.should();

describe('CompanionStarGenerator', function () {
  beforeEach(function () {
    clearCache();
  });

  // WBH 23, Multiple Stars Presence DMs
  describe('presenceDM', function () {
    it('gives DM+1 to giants and subgiants', function () {
      for (const stellarClass of ['Ia', 'Ib', 'II', 'III', 'IV'])
        CompanionStarGenerator.presenceDM({ stellarClass, stellarType: 'G' }).should.equal(1);
    });

    it('gives DM+1 to class V and VI of type O, B, A or F', function () {
      for (const stellarClass of ['V', 'VI'])
        for (const stellarType of ['O', 'B', 'A', 'F'])
          CompanionStarGenerator.presenceDM({ stellarClass, stellarType }).should.equal(1);
    });

    it('gives DM-1 to class V and VI of type M', function () {
      for (const stellarClass of ['V', 'VI'])
        CompanionStarGenerator.presenceDM({ stellarClass, stellarType: 'M' }).should.equal(-1);
    });

    it('gives no DM to class V and VI of type G or K', function () {
      for (const stellarClass of ['V', 'VI'])
        for (const stellarType of ['G', 'K'])
          CompanionStarGenerator.presenceDM({ stellarClass, stellarType }).should.equal(0);
    });

    it('gives DM-1 to a white dwarf', function () {
      CompanionStarGenerator.presenceDM({
        stellarType: STELLAR_TYPES.WhiteDwarf,
        stellarClass: '',
      }).should.equal(-1);
    });

    // A Star rewrites a 'BD' classification to L, T or Y by mass, so the DM has to
    // recognise those rather than only STELLAR_TYPES.BrownDwarf.
    it('gives DM-1 to a brown dwarf, however it is typed', function () {
      for (const stellarType of [STELLAR_TYPES.BrownDwarf, 'L', 'T', 'Y'])
        CompanionStarGenerator.presenceDM({ stellarType, stellarClass: '' }).should.equal(-1);
    });

    it('gives DM-1 to a pulsar, neutron star or black hole', function () {
      for (const stellarType of [
        STELLAR_TYPES.Pulsar,
        STELLAR_TYPES.NeutronStar,
        STELLAR_TYPES.BlackHole,
      ])
        CompanionStarGenerator.presenceDM({ stellarType, stellarClass: '' }).should.equal(-1);
    });

    // A white dwarf carries no stellar class, but a post-stellar object that somehow does
    // must still take its own DM-1 rather than the giant DM+1.
    it('prefers the post-stellar DM over the stellar class DM', function () {
      CompanionStarGenerator.presenceDM({
        stellarType: STELLAR_TYPES.NeutronStar,
        stellarClass: 'III',
      }).should.equal(-1);
    });
  });

  // WBH 23 - a companion is present on 10+
  describe('isPresent', function () {
    const roll = (total) => {
      ROLL_CACHE.push(0);
      ROLL_CACHE.push(total);
    };

    it('is present on an unmodified 10', function () {
      roll(10);
      CompanionStarGenerator.isPresent({ stellarClass: 'V', stellarType: 'G' }).should.equal(true);
    });

    it('is absent on an unmodified 9', function () {
      roll(9);
      CompanionStarGenerator.isPresent({ stellarClass: 'V', stellarType: 'G' }).should.equal(false);
    });

    it('applies the DM, so a giant is present on a 9', function () {
      roll(9);
      CompanionStarGenerator.isPresent({ stellarClass: 'III', stellarType: 'G' }).should.equal(
        true
      );
    });

    it('applies the DM, so an M dwarf is absent on a 10', function () {
      roll(10);
      CompanionStarGenerator.isPresent({ stellarClass: 'V', stellarType: 'M' }).should.equal(false);
    });
  });

  // WBH 27, Stellar Orbit# Ranges
  describe('orbit', function () {
    it('gives companions of giants 1D x the MAO of the star they orbit', function () {
      const star = new Star(
        { stellarClass: 'Ib', stellarType: 'A', subtype: 5 },
        ORBIT_TYPES.PRIMARY
      );
      star.tableMinimumAllowableOrbit.should.equal(2.17);

      clearCache();
      ROLL_CACHE.push(4);
      CompanionStarGenerator.orbit(star).should.be.closeTo(8.68, 1e-9);
    });

    // The handbook lists Ia, Ib, II and III only, so a subgiant takes the normal form.
    it('does not apply the giant rule to class IV', function () {
      const star = new Star(
        { stellarClass: 'IV', stellarType: 'B', subtype: 0 },
        ORBIT_TYPES.PRIMARY
      );

      clearCache();
      ROLL_CACHE.push(3, 0, 7);
      CompanionStarGenerator.orbit(star).should.be.closeTo(0.3, 1e-9);
    });

    it('gives other companions 1D/10 + (2D-7)/100', function () {
      const star = new Star(
        { stellarClass: 'V', stellarType: 'G', subtype: 0 },
        ORBIT_TYPES.PRIMARY
      );

      clearCache();
      ROLL_CACHE.push(3, 0, 7);
      CompanionStarGenerator.orbit(star).should.be.closeTo(0.3, 1e-9);
    });

    it('keeps a non-giant companion within 0.05 and 0.65', function () {
      const star = new Star(
        { stellarClass: 'V', stellarType: 'G', subtype: 0 },
        ORBIT_TYPES.PRIMARY
      );

      for (let i = 0; i < 200; i++) {
        clearCache();
        CompanionStarGenerator.orbit(star).should.be.within(0.05, 0.65);
      }
    });
  });

  describe('generate', function () {
    it('attaches the companion to its parent with an orbit and a period', function () {
      const star = new Star(
        { stellarClass: 'V', stellarType: 'G', subtype: 0 },
        ORBIT_TYPES.PRIMARY
      );
      const companion = new CompanionStarGenerator({ unusualChance: 0 }).generate(star);

      star.companion.should.equal(companion);
      companion.isCompanion.should.equal(true);
      companion.orbit.should.be.within(0.05, 0.65);
      companion.period.should.be.greaterThan(0);
    });

    // WBH 30 - a companion's 'orbits around' column is its parent alone, so M is the
    // parent's mass and m the companion's. The book's Zed Cb (0.084 AU, 8.892d) works back
    // to M + m = 1.000, which is Ca's 0.510 plus Cb's 0.49 and nothing else.
    it('gives the companion the period of its parent plus itself', function () {
      const star = new Star(
        { stellarClass: 'V', stellarType: 'G', subtype: 0 },
        ORBIT_TYPES.PRIMARY
      );
      const companion = new CompanionStarGenerator({ unusualChance: 0 }).generate(star);

      const expected =
        Math.sqrt(orbitToAU(companion.orbit) ** 3 / (star.mass + companion.mass)) * 365.25;

      companion.period.should.be.closeTo(expected, 1e-9);
    });

    // The giant rule reads the parent's MAO, which minimumAllowableOrbit would itself have
    // adjusted once a companion were attached.
    it('sizes a giant companion off the bare table MAO, not the adjusted one', function () {
      const star = new Star(
        { stellarClass: 'Ib', stellarType: 'A', subtype: 5 },
        ORBIT_TYPES.PRIMARY
      );
      const companion = new CompanionStarGenerator({ unusualChance: 0 }).generate(star);

      companion.orbit.should.be.within(2.17, 6 * 2.17);
    });
  });

  // WBH 29 - Sibling
  describe('sibling typing', function () {
    const siblingOf = (primary, subtypeRoll) => {
      clearCache();
      ROLL_CACHE.push(0, 8, subtypeRoll); // 2D of 8 is Sibling on the companion column
      return multiStarClassification({
        unusualChance: 0,
        primary,
        orbitType: ORBIT_TYPES.COMPANION,
      });
    };

    it('shifts the subtype one 1D cooler', function () {
      const sibling = siblingOf({ stellarClass: 'V', stellarType: 'G', subtype: 7 }, 1);
      sibling.stellarType.should.equal('G');
      sibling.stellarClass.should.equal('V');
      sibling.subtype.should.equal(8);
    });

    // The handbook's own example: a sibling of a G8 V rolling a 3 is a K1 V.
    it('carries into the next cooler type past subtype 9', function () {
      const sibling = siblingOf({ stellarClass: 'V', stellarType: 'G', subtype: 8 }, 3);
      sibling.stellarType.should.equal('K');
      sibling.subtype.should.equal(1);
    });

    it('clamps an M sibling at M9 rather than carrying into a white dwarf', function () {
      const sibling = siblingOf({ stellarClass: 'V', stellarType: 'M', subtype: 6 }, 5);
      sibling.stellarType.should.equal('M');
      sibling.stellarClass.should.equal('V');
      sibling.subtype.should.equal(9);
    });

    it('never types an M sibling as a white dwarf', function () {
      for (let subtype = 0; subtype <= 9; subtype++)
        for (let subtypeRoll = 1; subtypeRoll <= 6; subtypeRoll++) {
          const sibling = siblingOf({ stellarClass: 'V', stellarType: 'M', subtype }, subtypeRoll);
          sibling.stellarType.should.equal('M');
          sibling.subtype.should.be.within(0, 9);
        }
    });

    it('rolls the subtype exactly once', function () {
      clearCache();
      ROLL_CACHE.push(0, 8, 5, 6); // one spare roll beyond the single subtype 1D
      multiStarClassification({
        unusualChance: 0,
        primary: { stellarClass: 'V', stellarType: 'M', subtype: 6 },
        orbitType: ORBIT_TYPES.COMPANION,
      });
      ROLL_CACHE.should.have.lengthOf(1);
    });
  });
});
