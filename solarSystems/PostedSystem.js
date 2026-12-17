'use strict';

// The system context a caller posts alongside a single body, for routes that expand one
// world against a system the client already holds rather than one this service rolled
// (see service/uwp.js). WBH 186 counts the system's gas giants and planetoid belts toward
// a TL8+ world's resource factor and two or more bases toward its importance, and none of
// that can be derived from the one body being expanded.
class PostedSystem {
  static DEFAULT_GAS_GIANTS = 0;
  static DEFAULT_PLANETOID_BELTS = 0;

  constructor(system) {
    this.gasGiants = system?.gasGiants ?? PostedSystem.DEFAULT_GAS_GIANTS;
    this.planetoidBelts = system?.planetoidBelts ?? PostedSystem.DEFAULT_PLANETOID_BELTS;
    this.bases = system?.bases ?? [];
  }
}

module.exports = PostedSystem;
