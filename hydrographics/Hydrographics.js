const SurfaceDistribution = require('./SurfaceDistribution');

// WBH 99-100 - the surface liquid of a world: how much of it there is, how it is laid out and
// what it is made of.
class Hydrographics {
  // WBH 100 - the fundamental geography a world's bodies sit in.
  static OCEAN = 'ocean';
  static LAND = 'land';

  constructor(code = null) {
    this.code = code;
    this.percentage = null;
    // Null until rolled, which a world with no surface liquid stays.
    this.distribution = null;
    this.geography = null;
    this.liquid = '';
    this.previousLiquid = null;
  }

  // A world with no surface liquid at all.
  static dry() {
    const hydrographics = new Hydrographics(0);
    hydrographics.percentage = 0;
    return hydrographics;
  }

  // Adopt hydrographics a caller supplied as a plain object, e.g. from a request body.
  static from(value) {
    if (value === null || value === undefined) return new Hydrographics();
    if (value instanceof Hydrographics) return value;
    const hydrographics = new Hydrographics(value.code ?? null);
    hydrographics.percentage = value.percentage ?? null;
    hydrographics.distribution = SurfaceDistribution.from(value.distribution);
    hydrographics.geography = value.geography ?? null;
    hydrographics.liquid = value.liquid ?? '';
    hydrographics.previousLiquid = value.previousLiquid ?? null;
    return hydrographics;
  }

  // The liquid is gone: no coverage, so no bodies to lay out either, and nothing left to
  // name. `previousLiquid` is left alone - it is the record of what used to be here.
  dryOut() {
    this.code = 0;
    this.percentage = 0;
    this.distribution = null;
    this.geography = null;
    this.liquid = '';
    return this;
  }
}

module.exports = Hydrographics;
