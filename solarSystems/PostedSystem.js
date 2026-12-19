'use strict';

// The system context a caller posts alongside a single body, for routes that expand one
// world against a system the client already holds rather than one this service rolled
// (see service/uwp.js and service/socialCharacteristics.js). WBH 186-187 counts the system's gas giants and planetoid belts toward
// a TL8+ world's resource factor and two or more bases toward its importance, and none of
// that can be derived from the one body being expanded.
class PostedSystem {
  static DEFAULT_GAS_GIANTS = 0;
  static DEFAULT_PLANETOID_BELTS = 0;

  // The reason a posted system cannot be used, or null when it can. Absent fields are fine.
  static validationError(system) {
    for (const field of ['gasGiants', 'planetoidBelts']) {
      const value = system[field];
      if (value === undefined || value === null) continue;
      if (!Number.isInteger(value) || value < 0)
        return `system.${field} must be a non-negative integer`;
    }
    if (system.bases !== undefined && system.bases !== null && !Array.isArray(system.bases))
      return 'system.bases must be an array';
    return null;
  }

  constructor(system) {
    this.gasGiants = system?.gasGiants ?? PostedSystem.DEFAULT_GAS_GIANTS;
    this.planetoidBelts = system?.planetoidBelts ?? PostedSystem.DEFAULT_PLANETOID_BELTS;
    this.bases = system?.bases ?? [];
  }
}

module.exports = PostedSystem;
