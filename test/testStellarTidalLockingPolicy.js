'use strict';

const chai = require('chai');
const StellarTidalLockingPolicy = require('../tidalLock/StellarTidalLockingPolicy');
const { ORBIT_TYPES } = require('../utils');

chai.should();

const { UNRESTRICTED, EXCLUDE_MAIN_WORLD, EXCLUDE_MAIN_WORLD_AND_OUTER_WORLDS, DISABLED } =
  StellarTidalLockingPolicy;

const makePlanet = (orbit, overrides = {}) =>
  Object.assign({ orbitType: ORBIT_TYPES.TERRESTRIAL, orbit, moons: [] }, overrides);

const makeBelt = (orbit, overrides = {}) =>
  Object.assign({ orbitType: ORBIT_TYPES.PLANETOID_BELT, orbit, moons: [] }, overrides);

const makeGasGiant = (orbit, moons = []) => ({
  orbitType: ORBIT_TYPES.GAS_GIANT,
  orbit,
  moons,
});

const makeStar = (stellarObjects, overrides = {}) =>
  Object.assign({ mass: 1, age: 4, stellarObjects }, overrides);

const makeSystem = (stars, mainWorld) => ({ stars, mainWorld });

const policyFor = (mode, system) => {
  const policy = new StellarTidalLockingPolicy(mode);
  policy.resolveBoundary(system);
  return policy;
};

describe('StellarTidalLockingPolicy modes', function () {
  it('exposes the four documented modes', function () {
    StellarTidalLockingPolicy.MODES.should.deep.equal([
      'unrestricted',
      'excludeMainWorld',
      'excludeMainWorldAndOuterWorlds',
      'disabled',
    ]);
  });

  it('accepts only those exact camelCase spellings', function () {
    for (const mode of StellarTidalLockingPolicy.MODES)
      StellarTidalLockingPolicy.isValidMode(mode).should.equal(true);

    for (const bad of ['Unrestricted', 'EXCLUDEMAINWORLD', 'exclude_main_world', '', 'off'])
      StellarTidalLockingPolicy.isValidMode(bad).should.equal(false);
  });

  it('rejects non-string values, including null and booleans', function () {
    for (const bad of [null, undefined, true, false, 0, 1, {}, []])
      StellarTidalLockingPolicy.isValidMode(bad).should.equal(false);
  });

  it('refuses to construct from an unknown mode', function () {
    (() => new StellarTidalLockingPolicy('nonsense')).should.throw(RangeError);
  });
});

describe('StellarTidalLockingPolicy.resolveMode precedence', function () {
  it('defaults to unrestricted when neither definition nor subsector says anything', function () {
    StellarTidalLockingPolicy.resolveMode(undefined, undefined).should.equal(UNRESTRICTED);
    StellarTidalLockingPolicy.resolveMode(null, null).should.equal(UNRESTRICTED);
    StellarTidalLockingPolicy.resolveMode({}, {}).should.equal(UNRESTRICTED);
  });

  it('inherits the subsector value when the definition omits the property', function () {
    StellarTidalLockingPolicy.resolveMode({}, { stellarTidalLocking: DISABLED }).should.equal(
      DISABLED
    );
    StellarTidalLockingPolicy.resolveMode(undefined, {
      stellarTidalLocking: EXCLUDE_MAIN_WORLD,
    }).should.equal(EXCLUDE_MAIN_WORLD);
  });

  it('prefers the individual system value over the subsector value', function () {
    StellarTidalLockingPolicy.resolveMode(
      { stellarTidalLocking: EXCLUDE_MAIN_WORLD },
      { stellarTidalLocking: DISABLED }
    ).should.equal(EXCLUDE_MAIN_WORLD);
  });

  it('lets an explicit unrestricted override a restrictive subsector default', function () {
    StellarTidalLockingPolicy.resolveMode(
      { stellarTidalLocking: UNRESTRICTED },
      { stellarTidalLocking: EXCLUDE_MAIN_WORLD_AND_OUTER_WORLDS }
    ).should.equal(UNRESTRICTED);
  });
});

describe('StellarTidalLockingPolicy boundary resolution', function () {
  it('anchors on a stellar-orbiting main world itself', function () {
    const inner = makePlanet(1);
    const main = makePlanet(3);
    const star = makeStar([inner, main]);
    const policy = policyFor(EXCLUDE_MAIN_WORLD_AND_OUTER_WORLDS, makeSystem([star], main));

    policy.boundary.mainWorld.should.equal(main);
    policy.boundary.anchorBody.should.equal(main);
    policy.boundary.hostStar.should.equal(star);
    policy.boundary.anchorOrbit.should.equal(3);
  });

  it('anchors a moon main world on its parent planet stellar orbit', function () {
    const moon = { size: 4, orbit: 12, satelliteOrbit: { orbit: 12 } };
    const host = makeGasGiant(4, [moon]);
    const star = makeStar([host]);
    const policy = policyFor(EXCLUDE_MAIN_WORLD_AND_OUTER_WORLDS, makeSystem([star], moon));

    policy.boundary.mainWorld.should.equal(moon);
    policy.boundary.anchorBody.should.equal(host);
    policy.boundary.anchorOrbit.should.equal(4);
  });

  it('anchors a belt main world on the belt stellar orbit', function () {
    const belt = makeBelt(2.5);
    const star = makeStar([belt]);
    const policy = policyFor(EXCLUDE_MAIN_WORLD_AND_OUTER_WORLDS, makeSystem([star], belt));

    policy.boundary.anchorBody.should.equal(belt);
    policy.boundary.anchorOrbit.should.equal(2.5);
  });

  it('skips companion and secondary stars when looking for the main world', function () {
    const secondary = makeStar([], { orbitType: ORBIT_TYPES.FAR, orbit: 40 });
    const main = makePlanet(3);
    const primary = makeStar([secondary, main]);
    const policy = policyFor(
      EXCLUDE_MAIN_WORLD_AND_OUTER_WORLDS,
      makeSystem([primary, secondary], main)
    );

    policy.boundary.hostStar.should.equal(primary);
    policy.boundary.anchorBody.should.equal(main);
  });

  it('leaves the boundary null when the system has no main world', function () {
    const star = makeStar([makePlanet(1)]);
    const policy = policyFor(EXCLUDE_MAIN_WORLD, makeSystem([star], null));

    (policy.boundary === null).should.equal(true);
  });

  it('leaves the boundary null when the main world is not reachable from the stars', function () {
    const orphan = makePlanet(3);
    const star = makeStar([makePlanet(1)]);
    const policy = policyFor(EXCLUDE_MAIN_WORLD, makeSystem([star], orphan));

    (policy.boundary === null).should.equal(true);
  });

  it('does not treat an undefined anchor orbit as zero', function () {
    const main = makePlanet(undefined);
    const outer = makePlanet(9);
    const star = makeStar([main, outer]);
    const policy = policyFor(EXCLUDE_MAIN_WORLD_AND_OUTER_WORLDS, makeSystem([star], main));

    (policy.boundary.anchorOrbit === null).should.equal(true);
    // No usable orbital reference, so the outward boundary has no applicable body.
    policy.allowsStellarLock(outer, star).should.equal(true);
    policy.allowsStellarLock(main, star).should.equal(true);
  });

  it('still suppresses the main world by identity when its orbit is unusable', function () {
    const main = makePlanet(undefined);
    const star = makeStar([main]);
    const policy = policyFor(EXCLUDE_MAIN_WORLD, makeSystem([star], main));

    policy.allowsStellarLock(main, star).should.equal(false);
  });

  it('needs no main world for unrestricted or disabled', function () {
    for (const mode of [UNRESTRICTED, DISABLED]) {
      const policy = new StellarTidalLockingPolicy(mode);
      policy.needsMainWorld.should.equal(false);
      policy.resolved.should.equal(true);
    }
  });

  it('is unresolved until the boundary is looked up for the exclude modes', function () {
    for (const mode of [EXCLUDE_MAIN_WORLD, EXCLUDE_MAIN_WORLD_AND_OUTER_WORLDS]) {
      const policy = new StellarTidalLockingPolicy(mode);
      policy.needsMainWorld.should.equal(true);
      policy.resolved.should.equal(false);

      const main = makePlanet(3);
      policy.resolveBoundary(makeSystem([makeStar([main])], main));
      policy.resolved.should.equal(true);
    }
  });
});

describe('StellarTidalLockingPolicy.allowsStellarLock', function () {
  it('permits every stellar lock when unrestricted', function () {
    const main = makePlanet(3);
    const outer = makePlanet(7);
    const star = makeStar([main, outer]);
    const policy = policyFor(UNRESTRICTED, makeSystem([star], main));

    policy.allowsStellarLock(main, star).should.equal(true);
    policy.allowsStellarLock(outer, star).should.equal(true);
  });

  it('suppresses every stellar lock when disabled, even with no main world', function () {
    const inner = makePlanet(0.5);
    const outer = makePlanet(9);
    const star = makeStar([inner, outer]);
    const policy = policyFor(DISABLED, makeSystem([star], null));

    policy.allowsStellarLock(inner, star).should.equal(false);
    policy.allowsStellarLock(outer, star).should.equal(false);
  });

  describe('excludeMainWorld', function () {
    it('suppresses only the main world itself', function () {
      const inner = makePlanet(1);
      const main = makePlanet(3);
      const outer = makePlanet(5);
      const star = makeStar([inner, main, outer]);
      const policy = policyFor(EXCLUDE_MAIN_WORLD, makeSystem([star], main));

      policy.allowsStellarLock(main, star).should.equal(false);
      policy.allowsStellarLock(inner, star).should.equal(true);
      policy.allowsStellarLock(outer, star).should.equal(true);
    });

    it('suppresses nothing when the main world is a moon', function () {
      const moon = { size: 4, orbit: 12, satelliteOrbit: { orbit: 12 } };
      const host = makeGasGiant(4, [moon]);
      const outer = makePlanet(6);
      const star = makeStar([host, outer]);
      const policy = policyFor(EXCLUDE_MAIN_WORLD, makeSystem([star], moon));

      policy.allowsStellarLock(host, star).should.equal(true);
      policy.allowsStellarLock(outer, star).should.equal(true);
    });

    it('does not suppress a different body that happens to share the orbit', function () {
      const main = makePlanet(3);
      const trojan = makePlanet(3, { trojanOffset: 60 });
      const star = makeStar([main, trojan]);
      const policy = policyFor(EXCLUDE_MAIN_WORLD, makeSystem([star], main));

      policy.allowsStellarLock(trojan, star).should.equal(true);
    });
  });

  describe('excludeMainWorldAndOuterWorlds', function () {
    it('permits inward bodies and suppresses the boundary orbit and beyond', function () {
      const inner = makePlanet(1);
      const justInside = makePlanet(2.9);
      const main = makePlanet(3);
      const outer = makePlanet(3.1);
      const far = makePlanet(20);
      const star = makeStar([inner, justInside, main, outer, far]);
      const policy = policyFor(EXCLUDE_MAIN_WORLD_AND_OUTER_WORLDS, makeSystem([star], main));

      policy.allowsStellarLock(inner, star).should.equal(true);
      policy.allowsStellarLock(justInside, star).should.equal(true);
      policy.allowsStellarLock(main, star).should.equal(false);
      policy.allowsStellarLock(outer, star).should.equal(false);
      policy.allowsStellarLock(far, star).should.equal(false);
    });

    it('includes a Trojan sharing the boundary orbit', function () {
      const main = makePlanet(3);
      const trojan = makePlanet(3, { trojanOffset: -60 });
      const star = makeStar([main, trojan]);
      const policy = policyFor(EXCLUDE_MAIN_WORLD_AND_OUTER_WORLDS, makeSystem([star], main));

      policy.allowsStellarLock(trojan, star).should.equal(false);
    });

    it('leaves a separate stellar orbital family alone whatever its orbit number', function () {
      const main = makePlanet(3);
      const primary = makeStar([main]);
      const companionWorld = makePlanet(9);
      const farSecondary = makeStar([companionWorld], { orbitType: ORBIT_TYPES.FAR, orbit: 400 });
      const policy = policyFor(
        EXCLUDE_MAIN_WORLD_AND_OUTER_WORLDS,
        makeSystem([primary, farSecondary], main)
      );

      policy.allowsStellarLock(companionWorld, farSecondary).should.equal(true);
    });

    it('treats a star and its close companion as one circumbinary family', function () {
      const main = makePlanet(3);
      const outer = makePlanet(8);
      const star = makeStar([main, outer], { companion: { mass: 0.4 } });
      const policy = policyFor(EXCLUDE_MAIN_WORLD_AND_OUTER_WORLDS, makeSystem([star], main));

      policy.allowsStellarLock(outer, star).should.equal(false);
    });

    it('uses the parent planet orbit when the main world is a moon', function () {
      const moon = { size: 4, orbit: 12, satelliteOrbit: { orbit: 12 } };
      const host = makeGasGiant(4, [moon]);
      const inner = makePlanet(2);
      const outer = makePlanet(6);
      const star = makeStar([inner, host, outer]);
      const policy = policyFor(EXCLUDE_MAIN_WORLD_AND_OUTER_WORLDS, makeSystem([star], moon));

      policy.allowsStellarLock(inner, star).should.equal(true);
      policy.allowsStellarLock(host, star).should.equal(false);
      policy.allowsStellarLock(outer, star).should.equal(false);
    });

    it('imposes no restriction when there is no usable main world reference', function () {
      const inner = makePlanet(1);
      const outer = makePlanet(9);
      const star = makeStar([inner, outer]);
      const policy = policyFor(EXCLUDE_MAIN_WORLD_AND_OUTER_WORLDS, makeSystem([star], null));

      policy.allowsStellarLock(inner, star).should.equal(true);
      policy.allowsStellarLock(outer, star).should.equal(true);
    });
  });
});
