'use strict';

const { ORBIT_TYPES } = require('../utils');

// A referee option, not a World Builder's Handbook rule. WBH 105-107 lets any world fall
// into a 1:1 resonance with the star it orbits; this policy can forbid that one outcome so
// that imported world data predating the detailed tidal locking rules is not turned into a
// twilight-zone world. Nothing else the tidal rules produce is restricted: 3:2 resonance,
// day stretch, slow prograde and retrograde rotation, and every moon-related lock stand.
class StellarTidalLockingPolicy {
  static UNRESTRICTED = 'unrestricted';
  static EXCLUDE_MAIN_WORLD = 'excludeMainWorld';
  static EXCLUDE_MAIN_WORLD_AND_OUTER_WORLDS = 'excludeMainWorldAndOuterWorlds';
  static DISABLED = 'disabled';

  static MODES = Object.freeze([
    StellarTidalLockingPolicy.UNRESTRICTED,
    StellarTidalLockingPolicy.EXCLUDE_MAIN_WORLD,
    StellarTidalLockingPolicy.EXCLUDE_MAIN_WORLD_AND_OUTER_WORLDS,
    StellarTidalLockingPolicy.DISABLED,
  ]);

  // The modes that need the main world located before any stellar 1:1 lock can be judged.
  static MAIN_WORLD_MODES = Object.freeze([
    StellarTidalLockingPolicy.EXCLUDE_MAIN_WORLD,
    StellarTidalLockingPolicy.EXCLUDE_MAIN_WORLD_AND_OUTER_WORLDS,
  ]);

  static PROPERTY = 'stellarTidalLocking';

  static isValidMode(value) {
    return typeof value === 'string' && StellarTidalLockingPolicy.MODES.includes(value);
  }

  // Individual system value over subsector value over unrestricted. Omission inherits;
  // an explicit unrestricted overrides a restrictive parent.
  static resolveMode(definition, subsector) {
    return (
      definition?.[StellarTidalLockingPolicy.PROPERTY] ??
      subsector?.[StellarTidalLockingPolicy.PROPERTY] ??
      StellarTidalLockingPolicy.UNRESTRICTED
    );
  }

  static fromRequest(definition, subsector) {
    return new StellarTidalLockingPolicy(
      StellarTidalLockingPolicy.resolveMode(definition, subsector)
    );
  }

  // The default every old call site takes: no restriction, nothing to resolve.
  static unrestricted() {
    if (!StellarTidalLockingPolicy.UNRESTRICTED_POLICY)
      StellarTidalLockingPolicy.UNRESTRICTED_POLICY = Object.freeze(
        new StellarTidalLockingPolicy(StellarTidalLockingPolicy.UNRESTRICTED)
      );
    return StellarTidalLockingPolicy.UNRESTRICTED_POLICY;
  }

  constructor(mode = StellarTidalLockingPolicy.UNRESTRICTED) {
    if (!StellarTidalLockingPolicy.isValidMode(mode))
      throw new RangeError(`Unknown stellarTidalLocking mode: ${mode}`);
    this.mode = mode;
    this.boundary = null;
    this.boundaryResolved = false;
  }

  get needsMainWorld() {
    return StellarTidalLockingPolicy.MAIN_WORLD_MODES.includes(this.mode);
  }

  // False only while an exclude* policy is still waiting for the main world to be chosen.
  get resolved() {
    return !this.needsMainWorld || this.boundaryResolved;
  }

  get restrictsAnything() {
    return this.mode !== StellarTidalLockingPolicy.UNRESTRICTED;
  }

  // Reading solarSystem.mainWorld selects and caches it, which also freezes the choice:
  // the restriction can never feed back into selection afterwards.
  resolveBoundary(solarSystem) {
    if (!this.needsMainWorld) return null;
    this.boundary = StellarTidalLockingPolicy.findBoundary(solarSystem);
    this.boundaryResolved = true;
    return this.boundary;
  }

  // Locates the main world by object identity and reports the stellar orbit that owns it.
  // A moon anchors on its parent planet's stellar orbit; a belt anchors on its own.
  static findBoundary(solarSystem) {
    const mainWorld = solarSystem?.mainWorld;
    if (!mainWorld) return null;

    for (const star of solarSystem.stars ?? []) {
      for (const body of star.stellarObjects ?? []) {
        if (body.orbitType <= ORBIT_TYPES.COMPANION) continue;
        if (body === mainWorld) return StellarTidalLockingPolicy.boundary(mainWorld, body, star);
        for (const moon of body.moons ?? [])
          if (moon === mainWorld) return StellarTidalLockingPolicy.boundary(mainWorld, body, star);
      }
    }

    return null;
  }

  static boundary(mainWorld, anchorBody, hostStar) {
    // An orbit that is not a usable number is left null rather than read as zero, which
    // would make every body in the family outward of the main world.
    const orbit = anchorBody.orbit;
    return Object.freeze({
      mainWorld,
      anchorBody,
      hostStar,
      anchorOrbit: Number.isFinite(orbit) ? orbit : null,
    });
  }

  // Whether `body`, orbiting `hostStar`, may end in a 1:1 resonance with that star.
  allowsStellarLock(body, hostStar) {
    switch (this.mode) {
      case StellarTidalLockingPolicy.DISABLED:
        return false;

      case StellarTidalLockingPolicy.EXCLUDE_MAIN_WORLD:
        return !this.boundary || body !== this.boundary.mainWorld;

      case StellarTidalLockingPolicy.EXCLUDE_MAIN_WORLD_AND_OUTER_WORLDS: {
        const boundary = this.boundary;
        if (!boundary || boundary.anchorOrbit === null) return true;
        // Only the main world's own orbital family is bounded. Bodies of a separate
        // close, near or far star orbit independently and are never excluded by it.
        if (hostStar !== boundary.hostStar) return true;
        if (!Number.isFinite(body.orbit)) return true;
        // Equal distance is inside the boundary, which takes in a Trojan sharing the orbit.
        return body.orbit < boundary.anchorOrbit;
      }

      default:
        return true;
    }
  }
}

module.exports = StellarTidalLockingPolicy;
