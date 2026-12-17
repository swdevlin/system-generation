'use strict';

const chai = require('chai');
const generateStarSystem = require('../solarSystems/generateStarSystem');
const StellarTidalLockingPolicy = require('../tidalLock/StellarTidalLockingPolicy');
const { ORBIT_TYPES, deconstructUWP } = require('../utils');

chai.should();

const TERRESTRIAL_UWP = 'B6766BE-9';

// Every body that orbits a star directly, paired with the star it orbits.
const stellarBodies = (system) => {
  const bodies = [];
  for (const star of system.stars)
    for (const body of star.stellarObjects) {
      if (body.orbitType <= ORBIT_TYPES.COMPANION) continue;
      bodies.push({ body, star });
    }
  return bodies;
};

// twilightZone is set by, and only by, a 1:1 lock to a star, so it survives
// resolveTidalLockTargets as the marker of a committed stellar lock.
const stellarLocked = (system) => stellarBodies(system).filter(({ body }) => body.twilightZone);

const mainWorldAnchor = (system) => {
  const mainWorld = system.mainWorld;
  if (!mainWorld) return null;
  for (const { body, star } of stellarBodies(system)) {
    if (body === mainWorld) return { body, star, orbit: body.orbit };
    for (const moon of body.moons ?? [])
      if (moon === mainWorld) return { body, star, orbit: body.orbit };
  }
  return null;
};

const sweep = (count, definition, subsector, check) => {
  for (let i = 0; i < count; i++) check(generateStarSystem(definition, subsector), i);
};

describe('stellarTidalLocking through the generation pipeline', function () {
  this.timeout(30000);

  describe('default behaviour', function () {
    it('records unrestricted when the property is absent', function () {
      const system = generateStarSystem({ uwp: TERRESTRIAL_UWP });
      system.stellarTidalLocking.should.equal('unrestricted');
    });

    it('still allows stellar 1:1 locks somewhere across a sweep', function () {
      let locked = 0;
      sweep(60, null, { defaultSI: 3 }, (system) => {
        locked += stellarLocked(system).length;
      });
      locked.should.be.greaterThan(0);
    });
  });

  describe('disabled', function () {
    it('leaves no stellar 1:1 lock anywhere in the system', function () {
      sweep(60, null, { defaultSI: 3, stellarTidalLocking: 'disabled' }, (system) => {
        stellarLocked(system).should.deep.equal([]);
      });
    });

    it('needs no main world to take effect', function () {
      sweep(20, { uwp: TERRESTRIAL_UWP, stellarTidalLocking: 'disabled' }, null, (system) => {
        stellarLocked(system).should.deep.equal([]);
      });
    });

    it('still lets moons lock to their planets', function () {
      let moonLocks = 0;
      sweep(60, null, { defaultSI: 3, stellarTidalLocking: 'disabled' }, (system) => {
        for (const { body } of stellarBodies(system))
          for (const moon of body.moons ?? []) if (moon.tidalLock === '1:1') moonLocks += 1;
      });
      moonLocks.should.be.greaterThan(0);
    });
  });

  describe('excludeMainWorld', function () {
    it('never leaves the main world in a stellar 1:1 lock', function () {
      sweep(80, null, { defaultSI: 3, stellarTidalLocking: 'excludeMainWorld' }, (system) => {
        const mainWorld = system.mainWorld;
        if (!mainWorld) return;
        (mainWorld.twilightZone === true).should.equal(false);
      });
    });

    it('leaves other worlds free to lock', function () {
      let locked = 0;
      sweep(80, null, { defaultSI: 3, stellarTidalLocking: 'excludeMainWorld' }, (system) => {
        locked += stellarLocked(system).length;
      });
      locked.should.be.greaterThan(0);
    });
  });

  describe('excludeMainWorldAndOuterWorlds', function () {
    const subsector = { defaultSI: 3, stellarTidalLocking: 'excludeMainWorldAndOuterWorlds' };

    it('leaves no stellar 1:1 lock at or beyond the main world orbit in its own family', function () {
      sweep(80, null, subsector, (system) => {
        const anchor = mainWorldAnchor(system);
        if (!anchor || !Number.isFinite(anchor.orbit)) return;
        for (const { body, star } of stellarLocked(system)) {
          if (star !== anchor.star) continue;
          body.orbit.should.be.lessThan(anchor.orbit);
        }
      });
    });

    it('still allows locks inward of the boundary', function () {
      let inwardLocks = 0;
      sweep(80, null, subsector, (system) => {
        const anchor = mainWorldAnchor(system);
        if (!anchor) return;
        inwardLocks += stellarLocked(system).filter(
          ({ body, star }) => star !== anchor.star || body.orbit < anchor.orbit
        ).length;
      });
      inwardLocks.should.be.greaterThan(0);
    });
  });

  describe('an explicitly supplied main world', function () {
    const definition = {
      name: 'Mekashish',
      primary: { type: 'M2', class: 'V' },
      counts: { mainWorld: { uwp: TERRESTRIAL_UWP, orbit: 'hzco' } },
      stellarTidalLocking: 'excludeMainWorldAndOuterWorlds',
    };

    // An M2 V primary occasionally has no orbit to spare, and then the pinned world is
    // never placed. Those runs carry nothing to assert, so each sweep counts the ones
    // that did produce a main world.
    it('never becomes a twilight zone world', function () {
      let checked = 0;
      sweep(40, definition, null, (system) => {
        const mainWorld = system.mainWorld;
        if (!mainWorld) return;
        checked += 1;
        (mainWorld.twilightZone === true).should.equal(false);
        (mainWorld.tidalLock === '1:1' && mainWorld.tidalLockTarget === null).should.equal(false);
      });
      checked.should.be.greaterThan(0);
    });

    it('keeps the UWP characteristics the caller supplied', function () {
      const expected = deconstructUWP(TERRESTRIAL_UWP);
      let checked = 0;
      sweep(20, definition, null, (system) => {
        const mainWorld = system.mainWorld;
        if (!mainWorld) return;
        checked += 1;
        mainWorld.size.should.equal(expected.size);
        mainWorld.atmosphere.code.should.equal(expected.atmosphere);
        mainWorld.hydrographics.code.should.equal(expected.hydrographics);
      });
      checked.should.be.greaterThan(0);
    });

    it('leaves coherent rotation and climate fields behind', function () {
      let checked = 0;
      sweep(40, definition, null, (system) => {
        const mainWorld = system.mainWorld;
        if (!mainWorld) return;
        checked += 1;
        mainWorld.rotation.should.be.a('number').and.be.greaterThan(0);
        Number.isFinite(mainWorld.axialTilt).should.equal(true);
        mainWorld.meanTemperature.should.be.a('number');
        mainWorld.latitudeTemperatures.should.be.an('array').with.length.greaterThan(0);
        mainWorld.iceCaps.should.be.an('object');
        mainWorld.habitabilityRating.should.be.a('number');
      });
      checked.should.be.greaterThan(0);
    });
  });

  describe('consistency of a committed lock that was held back', function () {
    it('matches rotation to the orbital period and refreshes the latitude table', function () {
      let checked = 0;
      sweep(80, null, { defaultSI: 3, stellarTidalLocking: 'excludeMainWorld' }, (system) => {
        for (const { body } of stellarLocked(system)) {
          if (body.orbitType !== ORBIT_TYPES.TERRESTRIAL) continue;
          body.rotation.should.be.closeTo(body.period * 24, 1e-6);
          body.siderealDay.should.equal(body.rotation);
          body.tidalLock.should.equal('1:1');
          // A committed 1:1 reduces the axial tilt, and the latitude table and ice caps
          // must describe the tilt the body actually ended up with.
          body.latitudeTemperatures.should.be.an('array').with.length.greaterThan(0);
          checked += 1;
        }
      });
      checked.should.be.greaterThan(0);
    });
  });

  describe('precedence and isolation', function () {
    it('lets an individual system override a restrictive subsector default', function () {
      const system = generateStarSystem(
        { uwp: TERRESTRIAL_UWP, stellarTidalLocking: 'unrestricted' },
        { stellarTidalLocking: 'disabled' }
      );
      system.stellarTidalLocking.should.equal('unrestricted');
    });

    it('inherits the subsector value when the system says nothing', function () {
      const system = generateStarSystem(
        { uwp: TERRESTRIAL_UWP },
        { stellarTidalLocking: 'disabled' }
      );
      system.stellarTidalLocking.should.equal('disabled');
    });

    it('does not leak a policy from one generated system to the next', function () {
      const subsector = { defaultSI: 3, stellarTidalLocking: 'disabled' };
      let unrestrictedLocks = 0;

      for (let i = 0; i < 40; i++) {
        const restricted = generateStarSystem(null, subsector);
        stellarLocked(restricted).should.deep.equal([]);

        const free = generateStarSystem(null, { defaultSI: 3 });
        free.stellarTidalLocking.should.equal('unrestricted');
        unrestrictedLocks += stellarLocked(free).length;
      }

      unrestrictedLocks.should.be.greaterThan(0);
    });

    it('keeps the shared unrestricted policy free of any resolved boundary', function () {
      generateStarSystem(null, { defaultSI: 3, stellarTidalLocking: 'excludeMainWorld' });
      const shared = StellarTidalLockingPolicy.unrestricted();
      (shared.boundary === null).should.equal(true);
      shared.resolved.should.equal(true);
    });
  });
});
