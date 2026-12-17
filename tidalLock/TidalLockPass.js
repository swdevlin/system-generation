'use strict';

// The result of one run of assignTidalLock over a system's stars.
//
// A stellarTidalLocking policy that keys off the main world cannot judge a stellar 1:1
// result while the main world is still being chosen. Those determinations are held here
// with their rolls intact; finalize completes them once the main world is known, so the
// table is never rolled twice and the build log carries one entry per case.
class TidalLockPass {
  constructor(deferred = []) {
    this.deferred = deferred;
  }

  get hasDeferred() {
    return this.deferred.length > 0;
  }

  // Commits or refuses every held result. Returns the entries whose body actually changed,
  // so the caller can recompute what the new rotation and axial tilt feed.
  finalize(policy) {
    const changed = [];
    for (const entry of this.deferred) if (entry.det.resolveDeferred(policy)) changed.push(entry);
    this.deferred = [];
    return changed;
  }
}

module.exports = TidalLockPass;
