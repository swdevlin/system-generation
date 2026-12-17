'use strict';

const ClimateGenerator = require('../climate/ClimateGenerator');

// Runs the tidal lock determination together with the passes that read what it produces.
//
// The stellarTidalLocking modes that key off the main world need it chosen before they can
// judge a stellar 1:1 result, and the main world is only chosen once habitability and
// resource ratings exist - which is after the climate and biomass passes. Nothing those
// ratings are built from is touched by tidal locking (the mean temperature equation on
// WBH 111 does not read the axial tilt), so the main world a restricted system picks is
// the one an unrestricted run would pick, and the only thing that has to wait is the
// commit of the lock itself.
//
// A system whose main world is already known, and one whose policy needs no main world,
// resolves in a single pass with the book's own rolls in the book's own order.
class StellarTidalLockingStage {
  constructor(solarSystem, policy) {
    this.solarSystem = solarSystem;
    this.policy = policy;
  }

  run() {
    const solarSystem = this.solarSystem;
    const policy = this.policy;

    if (policy.needsMainWorld && solarSystem.hasExplicitMainWorld())
      policy.resolveBoundary(solarSystem);

    const pass = solarSystem.assignTidalLock(policy);

    solarSystem.assignClimate();
    solarSystem.assignBiomass();
    solarSystem.assignResourceRatings();
    solarSystem.assignHabitabilityRatings();

    if (!pass.hasDeferred) return;

    // Reading the main world selects and caches it, which freezes the choice: the
    // restriction applied below can never feed back into selection.
    policy.resolveBoundary(solarSystem);

    const generator = new ClimateGenerator();
    for (const { body, star } of pass.finalize(policy)) generator.refreshLatitudes(star, body);
  }
}

module.exports = StellarTidalLockingStage;
