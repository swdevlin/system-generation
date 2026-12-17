'use strict';

const chai = require('chai');
const assignTidalLock = require('../tidalLock/assignTidalLock');
const { ORBIT_TYPES } = require('../utils');
const StellarTidalLockingPolicy = require('../tidalLock/StellarTidalLockingPolicy');
const { clearCache, ROLL_CACHE } = require('../dice');

chai.should();

describe('assignTidalLock planet-to-moon eligibility', function () {
  beforeEach(() => {
    clearCache();
  });

  it('does not let an unlocked moon make the planet lock to it', function () {
    const moon = {
      size: 1,
      eccentricity: 0,
      axialTilt: 90, // pushes moon's own common DMs very negative, forcing a real roll
      orbit: 2,
      period: 50,
      tidalLock: null,
      tidalLockTarget: null,
      buildLog: [],
    };

    const planet = {
      orbitType: ORBIT_TYPES.TERRESTRIAL,
      orbit: 10,
      eccentricity: 0,
      axialTilt: 0,
      size: 0,
      atmosphere: { code: 7 },
      mass: 0.5,
      moons: [moon],
      tidalLock: null,
      tidalLockTarget: null,
      buildLog: [],
    };

    const star = { mass: 1, age: 3, stellarObjects: [planet] };

    // Moon's moonToPlanetCase total DM is -3 here; raw roll of 12 (two 6s) lands on total 9 -> 'retrograde',
    // a partial tidal effect, not a 3:2/1:1 lock. The d6() roll inside that branch consumes one more value.
    ROLL_CACHE.push(6, 6, 4);

    assignTidalLock([star]);

    moon.tidalLock.should.equal('retrograde');
    // The planet's own planet-to-star case auto-fails (DM well below -10); since the moon
    // never resolved to a 3:2/1:1 lock, the planet must not be swayed by a planet-to-moon case.
    (planet.tidalLock === null).should.equal(true);
  });

  it('lets the planet lock to a moon once that moon is confirmed locked to it', function () {
    const moon = {
      size: 1,
      eccentricity: 0,
      axialTilt: 0,
      orbit: 2,
      period: 50,
      tidalLock: null,
      tidalLockTarget: null,
      buildLog: [],
    };

    const planet = {
      orbitType: ORBIT_TYPES.TERRESTRIAL,
      orbit: 10,
      eccentricity: 0,
      axialTilt: 0,
      size: 0,
      atmosphere: { code: 7 },
      mass: 1500, // parent mass >= 1000 -> DM+8, auto-succeeding the moon's lock to this planet
      moons: [moon],
      tidalLock: null,
      tidalLockTarget: null,
      buildLog: [],
    };

    const star = { mass: 1, age: 3, stellarObjects: [planet] };

    // Moon: auto-succeed (DM 15) -> confirmation roll of 5 (not natural 12) -> 1:1 lock to planet.
    // Planet: auto-succeed planet-to-moon case (DM 11, beats the planet-to-star case's DM of -26)
    // -> confirmation roll of 5 (not natural 12) -> 1:1 lock to the moon.
    ROLL_CACHE.push(2, 3, 1, 4);

    assignTidalLock([star]);

    moon.tidalLock.should.equal('1:1');
    moon.tidalLockTarget.should.equal(planet);
    planet.tidalLock.should.equal('1:1');
    planet.tidalLockTarget.should.equal(moon);
    planet.rotation.should.equal(50 * 24);
  });
});

describe('assignTidalLock tie-break fallthrough', function () {
  beforeEach(() => {
    clearCache();
  });

  it('rolls the star case too when the moon case ties and does not lock (WBH 106)', function () {
    const moon = {
      size: 1,
      orbit: 8, // 8 PD -> planet-to-moon DM+4
      period: 10,
      eccentricity: 0,
      axialTilt: 0,
      atmosphere: { bar: 0 },
      rotation: 100,
      tidalLock: null,
      tidalLockTarget: null,
      buildLog: [],
    };

    const planet = {
      orbitType: ORBIT_TYPES.TERRESTRIAL,
      orbit: 2.5, // orbit# between 2 and 3 -> DM+1
      eccentricity: 0,
      axialTilt: 0,
      size: 0,
      atmosphere: { bar: 1 },
      mass: 1500, // parent mass >= 1000 -> the moon auto-locks to the planet
      period: 100,
      rotation: 50,
      moons: [moon],
      tidalLock: null,
      tidalLockTarget: null,
      buildLog: [],
    };

    const star = { mass: 1, age: 3, stellarObjects: [planet] };

    // Moon locks first on an auto-succeed (confirmation 5, not a natural 12).
    // Planet then has two cases tied at DM-5: planet-to-moon (-10 +1 size +4 orbit) and
    // planet-to-star (-4 base +1 orbit -1 star mass -1 moon size). The moon case rolls
    // first (raw 3 -> total -2, no effect), so the star case is rolled as well
    // (raw 10 -> total 5) and its higher result is the one applied.
    ROLL_CACHE.push(2, 3, 1, 2, 5, 5);

    assignTidalLock([star]);

    moon.tidalLock.should.equal('1:1');
    planet.tidalLock.should.equal('day-stretch');
    planet.rotation.should.equal(50 * 3);
    planet.tidalLockTarget.should.equal(star);
  });
});

describe('assignTidalLock stellar tidal locking policy', function () {
  const makeWorld = (orbit, overrides = {}) =>
    Object.assign(
      {
        orbitType: ORBIT_TYPES.TERRESTRIAL,
        orbit,
        eccentricity: 0,
        axialTilt: 0,
        size: 0,
        atmosphere: { bar: 0 },
        period: 100,
        rotation: 40,
        moons: [],
        tidalLock: null,
        tidalLockTarget: null,
        buildLog: [],
      },
      overrides
    );

  // Two worlds inside orbit 1, where the planet-to-star DM is large enough to reach a
  // rolled 1:1. inner: -4 base +9 orbit -1 star mass = +4. main: -4 +8 -1 = +3.
  const makeSystem = () => {
    const inner = makeWorld(0.5);
    const main = makeWorld(0.6);
    const star = { mass: 1, age: 3, stellarObjects: [inner, main] };
    return { inner, main, star, system: { stars: [star], mainWorld: main } };
  };

  // inner: raw 8 (+4 = 12) then confirmation 5; main: raw 9 (+3 = 12) then confirmation 5.
  const LOCK_BOTH = [4, 4, 2, 3, 4, 5, 2, 3];

  beforeEach(() => {
    clearCache();
  });

  it('locks both worlds when unrestricted', function () {
    const { inner, main, star } = makeSystem();
    ROLL_CACHE.push(...LOCK_BOTH);

    assignTidalLock([star]);

    inner.tidalLock.should.equal('1:1');
    main.tidalLock.should.equal('1:1');
    main.twilightZone.should.equal(true);
  });

  it('suppresses the main world and spares the inward world under excludeMainWorldAndOuterWorlds', function () {
    const { inner, main, star, system } = makeSystem();
    const policy = new StellarTidalLockingPolicy(
      StellarTidalLockingPolicy.EXCLUDE_MAIN_WORLD_AND_OUTER_WORLDS
    );
    policy.resolveBoundary(system);
    ROLL_CACHE.push(...LOCK_BOTH);

    assignTidalLock([star], policy);

    inner.tidalLock.should.equal('1:1');
    inner.twilightZone.should.equal(true);

    (main.tidalLock === null).should.equal(true);
    (main.tidalLockTarget === null).should.equal(true);
    (main.twilightZone === undefined).should.equal(true);
    (main.siderealDay === undefined).should.equal(true);
    main.rotation.should.equal(40);
  });

  it('suppresses both worlds when disabled', function () {
    const { inner, main, star } = makeSystem();
    const policy = new StellarTidalLockingPolicy(StellarTidalLockingPolicy.DISABLED);
    ROLL_CACHE.push(...LOCK_BOTH);

    assignTidalLock([star], policy);

    (inner.tidalLock === null).should.equal(true);
    (main.tidalLock === null).should.equal(true);
    inner.rotation.should.equal(40);
    main.rotation.should.equal(40);
  });

  it('skips planetoid belts, which are not eligible for tidal locking', function () {
    const belt = makeWorld(0.5, { orbitType: ORBIT_TYPES.PLANETOID_BELT });
    const star = { mass: 1, age: 3, stellarObjects: [belt] };
    const policy = new StellarTidalLockingPolicy(StellarTidalLockingPolicy.DISABLED);
    ROLL_CACHE.push(...LOCK_BOTH);

    assignTidalLock([star], policy);

    belt.buildLog.length.should.equal(0);
    ROLL_CACHE.length.should.equal(LOCK_BOTH.length);
  });
});

describe('assignTidalLock deferred stellar locks', function () {
  const makeWorld = (orbit) => ({
    orbitType: ORBIT_TYPES.TERRESTRIAL,
    orbit,
    eccentricity: 0,
    axialTilt: 0,
    size: 0,
    atmosphere: { bar: 0 },
    period: 100,
    rotation: 40,
    moons: [],
    tidalLock: null,
    tidalLockTarget: null,
    buildLog: [],
  });

  const makeSystem = () => {
    const inner = makeWorld(0.5);
    const main = makeWorld(0.6);
    const star = { mass: 1, age: 3, stellarObjects: [inner, main] };
    return { inner, main, star, system: { stars: [star], mainWorld: main } };
  };

  const LOCK_BOTH = [4, 4, 2, 3, 4, 5, 2, 3];

  beforeEach(() => {
    clearCache();
  });

  it('holds every stellar 1:1 result back while the main world is still unknown', function () {
    const { inner, main, star } = makeSystem();
    const policy = new StellarTidalLockingPolicy(StellarTidalLockingPolicy.EXCLUDE_MAIN_WORLD);
    ROLL_CACHE.push(...LOCK_BOTH);

    const pass = assignTidalLock([star], policy);

    pass.hasDeferred.should.equal(true);
    (inner.tidalLock === null).should.equal(true);
    (main.tidalLock === null).should.equal(true);
    inner.rotation.should.equal(40);
    main.rotation.should.equal(40);
    ROLL_CACHE.length.should.equal(0);
  });

  it('commits the permitted lock and refuses the protected one when the pass is finalized', function () {
    const { inner, main, star, system } = makeSystem();
    const policy = new StellarTidalLockingPolicy(StellarTidalLockingPolicy.EXCLUDE_MAIN_WORLD);
    ROLL_CACHE.push(...LOCK_BOTH);

    const pass = assignTidalLock([star], policy);
    policy.resolveBoundary(system);
    const changed = pass.finalize(policy);

    inner.tidalLock.should.equal('1:1');
    inner.rotation.should.equal(100 * 24);
    inner.twilightZone.should.equal(true);

    (main.tidalLock === null).should.equal(true);
    main.rotation.should.equal(40);

    changed.map((entry) => entry.body).should.deep.equal([inner]);
    pass.hasDeferred.should.equal(false);
    // Finalizing consumes no further dice: the rolls were already made.
    ROLL_CACHE.length.should.equal(0);
  });

  it('writes the final outcome into the log entry the roll created, not a second one', function () {
    const { main, star, system } = makeSystem();
    const policy = new StellarTidalLockingPolicy(StellarTidalLockingPolicy.EXCLUDE_MAIN_WORLD);
    ROLL_CACHE.push(...LOCK_BOTH);

    const pass = assignTidalLock([star], policy);
    policy.resolveBoundary(system);
    pass.finalize(policy);

    const entries = main.buildLog.filter((e) => e['Tidal Lock Determination']);
    entries.length.should.equal(1);
    entries[0]['Tidal Lock Determination'].result.suppressed.should.equal(true);
    entries[0]['Tidal Lock Determination'].result.policy.should.equal('excludeMainWorld');
  });

  it('defers nothing and reports no pending work for an unrestricted system', function () {
    const { star } = makeSystem();
    ROLL_CACHE.push(...LOCK_BOTH);

    const pass = assignTidalLock([star]);

    pass.hasDeferred.should.equal(false);
    pass.finalize(StellarTidalLockingPolicy.unrestricted()).should.deep.equal([]);
  });
});
