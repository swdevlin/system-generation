'use strict';

const chai = require('chai');
const { clearCache, ROLL_CACHE, queueRandomInt } = require('../dice');
const { ORBIT_TYPES, orbitToAU } = require('../utils');
const Star = require('../stars/star');
const SolarSystem = require('../solarSystems/solarSystem');
const assignStars = require('../solarSystems/assignStars');
const generateCloseSecondary = require('../stars/generateCloseSecondary');
const generateNearSecondary = require('../stars/generateNearSecondary');
const generateFarSecondary = require('../stars/generateFarSecondary');
const CompanionStarGenerator = require('../stars/CompanionStarGenerator');
const fractionalOrbitVariance = require('../stars/fractionalOrbitVariance');
const { starEccentricity } = require('../stars/starEccentricity');

chai.should();

const primaryStar = (stellarClass = 'V', stellarType = 'G', subtype = 7) =>
  new Star({ stellarClass, stellarType, subtype }, ORBIT_TYPES.PRIMARY);

// Secondaries are typed off the primary; a predefined classification keeps the dice cache
// free for the Orbit# rolls under test.
const SECONDARY_CLASSIFICATION = { stellarClass: 'V', stellarType: 'K', subtype: 8 };

describe('secondary star generation', function () {
  beforeEach(function () {
    clearCache();
  });

  // WBH 26, Fractional Orbit#s: "Orbit#2 with fractional variance would become
  // Orbit#1.5 + d10 / 10", with 0 reading as 10. The offset therefore spans -0.4 to +0.5.
  describe('fractionalOrbitVariance', function () {
    it('reaches +0.5 on a d10 of 10', function () {
      queueRandomInt(1, 10, 10);
      fractionalOrbitVariance().should.be.closeTo(0.5, 1e-9);
    });

    it('bottoms out at -0.4 on a d10 of 1, never -0.5', function () {
      queueRandomInt(1, 10, 1);
      fractionalOrbitVariance().should.be.closeTo(-0.4, 1e-9);
    });

    it('stays within -0.4 and +0.5', function () {
      for (let i = 0; i < 500; i++) {
        clearCache();
        fractionalOrbitVariance().should.be.within(-0.4, 0.5);
      }
    });
  });

  // WBH 27, Stellar Orbit# Ranges.
  //
  // The 1D itself cannot be pinned through the roll cache here, because the secondary's own
  // Star constructor draws from it first to age the star. The fractional variance comes
  // from randomInt, which has its own cache, so each case queues a known variance and
  // checks that what is left is a whole Orbit# from the right band.
  describe('Orbit# determination', function () {
    const generated = (generate, variance) => {
      clearCache();
      queueRandomInt(1, 10, variance);
      const star = primaryStar();
      clearCache();
      queueRandomInt(1, 10, variance);
      return generate({ star, unusualChance: 0, classification: SECONDARY_CLASSIFICATION });
    };

    const wholeOrbits = (low, high) => {
      const orbits = [];
      for (let orbit = low; orbit <= high; orbit++) orbits.push(orbit);
      return orbits;
    };

    it('places a Close secondary at 1D-1 plus the variance', function () {
      for (let i = 0; i < 100; i++) {
        const orbit = generated(generateCloseSecondary, 7).orbit; // d10 of 7 is +0.2
        if (orbit === 0.5) continue;
        wholeOrbits(1, 5).should.include(Number((orbit - 0.2).toFixed(10)));
      }
    });

    // WBH 27: "A result of 0 = Orbit# 0.5 or 0.2AU", and WBH 26 keeps Orbit# 0 out of the
    // fractional variance rule, so the special case must not pick up the queued +0.5.
    it('maps a Close roll of 0 straight to Orbit# 0.5, taking no variance', function () {
      let specialCases = 0;

      for (let i = 0; i < 200; i++) {
        const orbit = generated(generateCloseSecondary, 10).orbit; // d10 of 10 is +0.5
        if (orbit >= 1) continue;
        specialCases++;
        orbit.should.equal(0.5);
      }

      specialCases.should.be.greaterThan(0, 'never rolled the Orbit# 0 special case');
    });

    it('places a Near secondary at 1D+5 plus the variance', function () {
      for (let i = 0; i < 100; i++) {
        const orbit = generated(generateNearSecondary, 7).orbit;
        wholeOrbits(6, 11).should.include(Number((orbit - 0.2).toFixed(10)));
      }
    });

    it('places a Far secondary at 1D+11 plus the variance', function () {
      for (let i = 0; i < 100; i++) {
        const orbit = generated(generateFarSecondary, 7).orbit;
        wholeOrbits(12, 17).should.include(Number((orbit - 0.2).toFixed(10)));
      }
    });

    it('reaches the top of each band on a d10 of 10', function () {
      generated(generateNearSecondary, 10).orbit.should.be.within(5.5, 11.5);
      generated(generateFarSecondary, 10).orbit.should.be.within(11.5, 17.5);
    });

    it('keeps each orbit class inside its band', function () {
      for (let i = 0; i < 200; i++) {
        clearCache();
        const star = primaryStar();
        const options = { star, unusualChance: 0, classification: SECONDARY_CLASSIFICATION };

        // Close: Orbit# 0.5, or 1 to 5 carrying the variance.
        const close = generateCloseSecondary(options).orbit;
        if (close !== 0.5) close.should.be.within(0.6, 5.5);

        generateNearSecondary(options).orbit.should.be.within(5.6, 11.5);
        generateFarSecondary(options).orbit.should.be.within(11.6, 17.5);
      }
    });
  });

  // WBH 23, Multiple Stars Presence: "Stars of class Ia, Ib, II and III cannot have Close
  // secondary stars."
  describe('giant primaries and Close secondaries', function () {
    it('refuses a Close secondary to class Ia, Ib, II and III', function () {
      for (const stellarClass of ['Ia', 'Ib', 'II', 'III'])
        primaryStar(stellarClass, 'A', 5).allowsCloseSecondary.should.equal(false);
    });

    // The handbook names Ia, Ib, II and III only, so a subgiant is still eligible.
    it('allows a Close secondary to class IV, V and VI', function () {
      for (const stellarClass of ['IV', 'V', 'VI'])
        primaryStar(stellarClass, 'G', 2).allowsCloseSecondary.should.equal(true);
    });

    it('never gives a generated giant primary a Close secondary', function () {
      let giants = 0;

      for (let i = 0; i < 3000; i++) {
        const solarSystem = new SolarSystem('test');
        assignStars({ solarSystem, unusualChance: 0 });

        if (!solarSystem.primaryStar.isGiant) continue;
        giants++;
        solarSystem.stars
          .some((star) => star.orbitType === ORBIT_TYPES.CLOSE)
          .should.equal(false, `giant ${solarSystem.primaryStar.stellarClass} got a Close star`);
      }

      giants.should.be.greaterThan(0, 'no giant primaries were rolled, so nothing was proved');
    });
  });

  // WBH 30: Period (years) = sqrt(AU^3 / (M + m)), M being every star inside the orbit.
  describe('orbital period', function () {
    const expectedPeriod = (orbit, masses) =>
      Math.sqrt(orbitToAU(orbit) ** 3 / masses.reduce((t, m) => t + m, 0)) * 365.25;

    it('counts the primary, its companion and the orbiting star itself', function () {
      const solarSystem = new SolarSystem('test');
      const primary = primaryStar();
      solarSystem.addPrimary(primary);
      const companion = new CompanionStarGenerator({ unusualChance: 0 }).generate(primary);

      const near = generateNearSecondary({
        star: primary,
        unusualChance: 0,
        classification: SECONDARY_CLASSIFICATION,
      });
      solarSystem.addStar(near);

      near.period.should.be.closeTo(
        expectedPeriod(near.orbit, [primary.mass, companion.mass, near.mass]),
        1e-9
      );
    });

    it('counts an interior secondary and its companion for an outer star', function () {
      const solarSystem = new SolarSystem('test');
      const primary = primaryStar();
      solarSystem.addPrimary(primary);

      const near = generateNearSecondary({
        star: primary,
        unusualChance: 0,
        classification: SECONDARY_CLASSIFICATION,
      });
      const nearCompanion = new CompanionStarGenerator({ unusualChance: 0 }).generate(near);
      solarSystem.addStar(near);

      const far = generateFarSecondary({
        star: primary,
        unusualChance: 0,
        classification: SECONDARY_CLASSIFICATION,
      });
      solarSystem.addStar(far);

      far.period.should.be.closeTo(
        expectedPeriod(far.orbit, [primary.mass, near.mass, nearCompanion.mass, far.mass]),
        1e-9
      );
    });
  });

  // WBH 27, Eccentricity Values
  describe('eccentricity DMs', function () {
    // A 2D of 7 sits on a band edge, so each +1 moves the result into the next band.
    const rollOf7 = () => {
      clearCache();
      ROLL_CACHE.push(3, 4);
    };

    it('applies the DM+2 every star gets', function () {
      rollOf7();
      starEccentricity({ starsOrbited: 1, orbit: 6, systemAge: 0.5 }).should.be.within(0.04, 0.09);
    });

    it('adds DM+1 for each star orbited beyond the first', function () {
      rollOf7();
      starEccentricity({ starsOrbited: 2, orbit: 6, systemAge: 0.5 }).should.be.within(0.1, 0.35);
    });

    // WBH 27 - this DM is a minus. A 2D of 4 puts the DM+2 baseline on the bottom edge of
    // the 0.005-0.03 band, so the -1 shows as a drop into the band below.
    it('subtracts 1 below Orbit# 1.0 when the system is older than 1 Gyr', function () {
      clearCache();
      ROLL_CACHE.push(2, 2);
      starEccentricity({ starsOrbited: 1, orbit: 0.5, systemAge: 2 }).should.be.within(0.0, 0.005);
    });

    it('leaves a young system alone below Orbit# 1.0', function () {
      rollOf7();
      starEccentricity({ starsOrbited: 1, orbit: 0.5, systemAge: 0.5 }).should.be.within(
        0.04,
        0.09
      );
    });

    it('gives a secondary an eccentricity once it has an orbit', function () {
      const close = generateCloseSecondary({
        star: primaryStar(),
        unusualChance: 0,
        classification: SECONDARY_CLASSIFICATION,
      });

      close.eccentricity.should.be.within(0, 0.999);
    });

    it('leaves a primary at zero', function () {
      primaryStar().eccentricity.should.equal(0);
    });
  });
});
