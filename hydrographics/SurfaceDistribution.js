// WBH 100 - one row of the Surface Distribution table, rolled as 2D-2, describing how far the
// dominant surface feature is spread across major, minor and small bodies.
class SurfaceDistribution {
  static TABLE = [
    ['Extremely Dispersed', 'Many minor and small bodies: no major bodies'],
    ['Very Dispersed', 'Mostly minor bodies: 5-10% of the surface coverage is in major bodies'],
    ['Dispersed', 'Mostly minor bodies: 10-20% of the surface coverage is in major bodies'],
    ['Scattered', 'Roughly 20-30% or less of the surface coverage is in major bodies'],
    ['Slightly Scattered', 'Roughly 30-40% or less of the surface coverage is in major bodies'],
    ['Mixed', 'Mix of major and minor bodies: roughly 40-60% of body coverage is major'],
    ['Slightly Skewed', 'Roughly 60-70% of surface coverage is in major bodies'],
    ['Skewed', 'Roughly 70-80% of surface coverage is in major bodies'],
    ['Concentrated', 'Mostly major bodies: 80-90% of the surface coverage is in major bodies'],
    ['Very Concentrated', 'Single very large major body: 90-95% of body coverage is in one body'],
    [
      'Extremely Concentrated',
      'Single very large major body: 95% or more of body coverage is in one body',
    ],
  ];

  constructor(roll, description, effect) {
    this.roll = roll;
    this.description = description;
    this.effect = effect;
  }

  // The row for a 2D-2 roll, or null for anything off the table.
  static forRoll(roll) {
    const row = SurfaceDistribution.TABLE[roll];
    if (!row) return null;
    return new SurfaceDistribution(roll, row[0], row[1]);
  }

  // Adopt a distribution a caller supplied as a plain object.
  static from(value) {
    if (value === null || value === undefined) return null;
    if (value instanceof SurfaceDistribution) return value;
    return new SurfaceDistribution(value.roll, value.description, value.effect);
  }
}

module.exports = SurfaceDistribution;
